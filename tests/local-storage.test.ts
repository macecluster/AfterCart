import { mkdtempSync, rmSync, chmodSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import assert from 'node:assert/strict'
import { localAuth } from '../apps/api/src/local-auth.ts'
import { localStorage } from '../apps/api/src/local-storage.ts'
import { localInbox } from '../packages/email-parser/src/inbox.ts'
import { forwardingSample } from '../fixtures/forwarding.ts'
import { demo } from '../fixtures/demo.ts'

test('SQLite restores the same account workspace, forwarding records and deduplication after restart', async () => {
  const directory = mkdtempSync(join(tmpdir(),'aftercart-storage-'))
  const path = join(directory,'development.sqlite')
  let db = localStorage(path)
  try {
    assert.throws(()=>localStorage(path),/locked/)
    const auth = localAuth(db.accounts)
    const email = 'restart@example.test'
    const password = 'synthetic-password'
    const post = (handler: typeof auth, action: string, value: object) => handler.handle(new Request('http://127.0.0.1:8787/v1/auth/'+action,{
      method:'POST',headers:{origin:'http://localhost:5173','Content-Type':'application/json'},body:JSON.stringify(value),
    }))
    const withCookie = (cookie: string) => new Request('http://127.0.0.1:8787/v1/overview',{headers:{cookie}})
    assert.equal((await post(auth,'sign-up',{email,password})).status,202)
    assert.equal((await post(auth,'verify',{code:auth.mailbox.get(email)![0].code})).status,200)
    const signIn = await post(auth,'sign-in',{email,password})
    const oldRequest = withCookie(signIn.headers.get('set-cookie')!)
    const workspaceId = (await auth.authenticate(oldRequest))!.workspaceId
    const inbox = localInbox(undefined,Date.now,db.inbox)
    const retired = inbox.address(workspaceId,'create')!
    inbox.address(workspaceId,'revoke')
    const address = inbox.address(workspaceId,'create')!
    const sample = forwardingSample('order',address)
    await inbox.receive(sample)
    const unknown = forwardingSample('unknown',address)
    await inbox.receive(unknown)
    db.close()
    db = localStorage(path)
    const restartedAuth = localAuth(db.accounts)
    assert.equal(await restartedAuth.authenticate(oldRequest),null)
    assert.equal(restartedAuth.mailbox.size,0)
    const newSession = await post(restartedAuth,'sign-in',{email,password})
    assert.equal((await restartedAuth.authenticate(withCookie(newSession.headers.get('set-cookie')!)))?.workspaceId,workspaceId)
    const restartedInbox = localInbox(undefined,Date.now,db.inbox)
    assert.equal(restartedInbox.snapshot(workspaceId).address,address)
    assert.equal(restartedInbox.snapshot(workspaceId).reviews[0].id,unknown.providerId)
    assert.equal(await restartedInbox.receive(sample),'duplicate')
    assert.equal(await restartedInbox.receive({...sample,recipient:retired}),'unknown-recipient')
    assert.equal(restartedInbox.dataset(workspaceId,demo('empty')).orders.length,1)
  } finally { db.close(); rmSync(directory,{recursive:true,force:true}) }
})
test('local database rejects files with group or public access', () => {
  const directory = mkdtempSync(join(tmpdir(),'aftercart-storage-'))
  const path = join(directory,'development.sqlite')
  try {
    localStorage(path).close()
    chmodSync(path,0o644)
    assert.throws(()=>localStorage(path),/private regular file/)
  } finally { rmSync(directory,{recursive:true,force:true}) }
})
