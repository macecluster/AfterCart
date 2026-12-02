import test from 'node:test'
import assert from 'node:assert/strict'
import { application } from '../apps/api/src/index.ts'
import { localForwarding } from '../apps/api/src/local-forwarding.ts'
import { demo } from '../fixtures/demo.ts'
import { forwardingSample } from '../fixtures/forwarding.ts'
import { reconcile } from '../packages/domain/src/index.ts'
import { localInbox } from '../packages/email-parser/src/inbox.ts'

test('forwarding alias is unique and revocation survives in-flight processing', async () => {
  const inbox = localInbox()
  const a = inbox.address('a','create')!
  assert.equal(inbox.address('a','create'),a)
  assert.notEqual(a,inbox.address('b','create'))
  const delivery = inbox.receive(forwardingSample('order',a))
  inbox.address('a','revoke')
  assert.equal(await delivery,'unknown-recipient')
  assert.notEqual(inbox.address('a','create'),a)
  assert.equal(await inbox.receive(forwardingSample('order',a)),'unknown-recipient')
  assert.equal(inbox.snapshot('a').accepted,0)
})
test('concurrent replay and cross-message deduplication preserve one tenant order', async () => {
  const inbox = localInbox()
  const a = inbox.address('a','create')!
  const b = inbox.address('b','create')!
  const message = forwardingSample('order',a)
  assert.deepEqual((await Promise.all([inbox.receive(message),inbox.receive({...message,providerId:'different'})])).sort(),['accepted','duplicate'])
  assert.equal(await inbox.receive({...message,recipient:b,authenticated:false}),'accepted')
  assert.equal(inbox.snapshot('b').reviews[0].reason,'sender-unverified')
  assert.equal(await inbox.receive({...message,recipient:b,providerId:'verified'}),'accepted')
  assert.equal(inbox.snapshot('b').accepted,1)
  assert.equal(inbox.snapshot('a').reviews.length,0)
  assert.equal(inbox.dataset('a',demo('empty')).orders.length,1)
})
test('out-of-order shipments and refunds reconcile after purchase evidence arrives', async () => {
  const inbox = localInbox()
  const address = inbox.address('a','create')!
  const base = demo('empty')
  await inbox.receive(forwardingSample('shipment',address))
  await inbox.receive(forwardingSample('refund',address))
  assert.deepEqual(inbox.snapshot('a').reviews.map(row=>row.reason),['unmatched-event','unmatched-event'])
  assert.equal(inbox.dataset('a',base).orders.length,0)
  await inbox.receive(forwardingSample('order',address))
  assert.equal(inbox.snapshot('a').accepted,3)
  assert.equal(inbox.snapshot('a').reviews.length,0)
  const data = inbox.dataset('a',base)
  assert.equal(data.orders.length,1)
  assert.equal(data.orders[0].shipments.length,1)
  assert.equal(data.refunds[0].issued,1990)
  assert.equal(reconcile(data.refunds,data.credits,data.allocations)[0].verified,0)
  const excess = forwardingSample('refund',address)
  await inbox.receive({...excess,providerId:'excess',plainText:excess.plainText.replace('REFUND-42','REFUND-43').replace('1990','99999')})
  assert.equal(inbox.snapshot('a').reviews[0].reason,'conflicting-event')
})
test('fallback validates strict fields and leaves suggestions in review', async () => {
  const invalid = localInbox({async extract() {return {orderReference:'SAMPLE-42',date:'2026-02-31',minor:150,currency:'EUR'}}})
  await invalid.receive(forwardingSample('unknown',invalid.address('a','create')!))
  assert.equal(invalid.snapshot('a').reviews[0].candidate,undefined)
  let calls = 0
  const inbox = localInbox({async extract() {calls++;return {orderReference:'SAMPLE-42',date:'2026-12-01',minor:150,currency:'EUR'}}})
  const address = inbox.address('a','create')!
  const sample = forwardingSample('unknown',address)
  await inbox.receive({...sample,providerId:'html',plainText:'<img src="https://invalid.example/tracker">'})
  await inbox.receive({...sample,providerId:'untrusted',authenticated:false})
  await inbox.receive(sample)
  assert.equal(calls,1)
  assert.equal(inbox.snapshot('a').accepted,0)
  assert.deepEqual(inbox.snapshot('a').reviews.map(row=>row.reason),['unsupported-content','sender-unverified','unknown-template'])
  assert.equal(inbox.snapshot('a').reviews[2].candidate?.minor,150)
  assert.equal(inbox.dismiss('b',sample.providerId),false)
  assert.equal(inbox.dismiss('a',sample.providerId),true)
  assert.equal(await inbox.receive(sample),'duplicate')
})
test('local forwarding API enforces verified sessions, tenant selection and loopback origin', async () => {
  const inbox = localInbox()
  const api = application({
    async authenticate(request) {
      const workspaceId = request.headers.get('x-test-actor')
      return workspaceId ? {userId:workspaceId,workspaceId,role:'member',verified:true} : null
    },
    async handle() {return new Response(null,{status:501})},
  },{async read(workspaceId) {return inbox.dataset(workspaceId,demo('empty'))}},localForwarding(inbox))
  const request = (path: string, actor?: string, action?: object, origin = 'http://localhost:5173') => api(new Request('http://127.0.0.1:8787'+path,{
    method:action?'POST':'GET',headers:{...(actor?{'x-test-actor':actor}:{}),origin,'content-type':'application/json'},body:action?JSON.stringify(action):undefined,
  }))
  assert.equal((await request('/v1/forwarding')).status,401)
  assert.equal((await request('/v1/forwarding?workspace=b','a')).status,403)
  assert.equal((await request('/v1/forwarding','a',{action:'create'},'https://cross-origin.test')).status,403)
  assert.equal((await request('/v1/forwarding','a',{action:'simulate',sample:'order'})).status,409)
  assert.equal((await request('/v1/forwarding','a',{action:'create'})).status,200)
  assert.equal((await request('/v1/forwarding','a',{action:'simulate',sample:'order'})).status,200)
  const orders = await (await request('/v1/orders','a')).json()
  assert.equal(orders.length,1)
  assert.equal((await request('/v1/orders/'+orders[0].id,'a')).status,200)
  assert.equal((await request('/v1/orders/'+orders[0].id,'b')).status,404)
  assert.deepEqual(await (await request('/v1/orders','b')).json(),[])
})
test('forwarding rate limit resets after one minute', async () => {
  let clock = 0
  const inbox = localInbox(undefined,()=>clock)
  const envelope = forwardingSample('order',inbox.address('a','create')!)
  for(let i=0;i<30;i++) await inbox.receive(envelope)
  assert.equal(await inbox.receive(envelope),'rate-limited')
  clock = 60_000
  assert.equal(await inbox.receive(envelope),'duplicate')
})

test('manual correction accepts only eligible reviews and leaves original replay evidence intact', async () => {
  const inbox = localInbox()
  const address = inbox.address('a','create')!
  const unknown = forwardingSample('unknown',address)
  await inbox.receive(unknown)
  const unverified = forwardingSample('unverified',address)
  await inbox.receive(unverified)
  const correction = {orderReference:'SAMPLE-42',item:'Desk lamp',date:unknown.plainText.match(/Date: (.*)/)![1],minor:2300,currency:'EUR'}
  assert.equal(inbox.correct('b',unknown.providerId,correction),'unavailable')
  assert.equal(inbox.correct('a',unverified.providerId,correction),'unavailable')
  assert.equal(inbox.correct('a',unknown.providerId,{...correction,item:'<img>'}),'invalid')
  assert.equal(inbox.correct('a',unknown.providerId,correction),'corrected')
  assert.equal(inbox.correct('a',unknown.providerId,correction),'unavailable')
  const order = inbox.dataset('a',demo('empty')).orders[0]
  assert.equal(order.items[0].name,'Desk lamp')
  assert.equal(order.evidence.source,'manual:'+unknown.providerId)
  assert.equal(await inbox.receive(unknown),'duplicate')
  await inbox.receive({...unknown,providerId:'other',subject:'Another unknown template'})
  assert.equal(inbox.correct('a','other',correction),'conflict')
})
