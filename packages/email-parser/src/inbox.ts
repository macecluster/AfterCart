import { isDate, type Currency, type Dataset } from '../../domain/src/index.ts'
import { parse, project, type Message } from '../../domain/src/parser.ts'

type Parsed = Extract<Awaited<ReturnType<typeof parse>>, {event: unknown}>['event']
export type Envelope = Message & { recipient: string }
export interface ReviewExtractor {
  extract(text: string): Promise<unknown>
}
export type ReviewCandidate = { orderReference: string; date: string; minor: number; currency: Currency }
export type ReviewReason = 'sender-unverified' | 'unsupported-content' | 'unknown-template' | 'missing-evidence' | 'unmatched-event' | 'conflicting-event'
export type ReviewEntry = { id: string; reason: ReviewReason; dismissed: boolean; candidate?: ReviewCandidate; correctable?: boolean }
export type InboxSnapshot = { address: string | null; accepted: number; reviews: ReviewEntry[] }

type RecordEntry = { id: string; fingerprint: string; event?: Parsed; item?: string; review?: ReviewEntry; correctionSender?: string }
export type InboxState = { address: string | null; records: RecordEntry[] }
export interface InboxStorage {
  load(): Iterable<readonly [string, InboxState]>
  save(workspaceId: string, state: InboxState): void
}
type Workspace = {
  address: string | null
  received: Map<string, RecordEntry>
  fingerprints: Set<string>
  window: {start: number; attempts: number}
}
const maxRecords = 200
const extractItem = (body: string) => /^Item: ([^\r\n<>]{1,100})$/m.exec(body)?.[1]?.trim()
function candidate(value: unknown): ReviewCandidate | undefined {
  if (!value || typeof value !== 'object') return
  const {orderReference, date, minor, currency} = value as Record<string, unknown>
  if (typeof orderReference !== 'string' || !/^[A-Z0-9-]{3,48}$/.test(orderReference)
    || typeof date !== 'string' || !isDate(date) || typeof minor !== 'number' || !Number.isSafeInteger(minor)
    || minor < 0 || minor > 999_999_999_999 || (currency !== 'EUR' && currency !== 'USD' && currency !== 'GBP')) return
  return {orderReference,date,minor,currency}
}
async function fingerprint(message: Message) {
  const normalized = [message.authenticated,message.sender.toLowerCase(),message.subject,message.plainText.replace(/\r\n/g,'\n').trim()]
  const bytes = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(normalized)))
  return Array.from(new Uint8Array(bytes), byte=>byte.toString(16).padStart(2,'0')).join('')
}
function limits(message: Message) {
  return /^[\w.-]{1,100}$/.test(message.providerId)
    && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(message.sender) && message.sender.length <= 254
    && message.subject.length <= 250 && !/[\r\n]/.test(message.subject)
    && new TextEncoder().encode(message.plainText).length <= 16_000
}

export function localInbox(extractor?: ReviewExtractor, now = Date.now, storage?: InboxStorage) {
  const tenants = new Map<string,Workspace>()
  const recipients = new Map<string,string>()
  for (const [id,state] of storage?.load() ?? []) {
    tenants.set(id,{
      address:state.address, received:new Map(state.records.map(record=>[record.id,record])),
      fingerprints:new Set(state.records.map(record=>record.fingerprint)), window:{start:now(),attempts:0},
    })
    if (state.address) recipients.set(state.address,id)
  }
  const save = (workspaceId: string, address: string | null, records: Iterable<RecordEntry>) => {
    if (storage) storage.save(workspaceId,{address,records:[...records]})
  }
  const replace = (workspaceId: string,workspace: Workspace,entry: RecordEntry) => {
    const next = new Map(workspace.received)
    next.set(entry.id,entry)
    save(workspaceId,workspace.address,next.values())
    workspace.received = next
    workspace.fingerprints.add(entry.fingerprint)
  }
  const get = (workspaceId: string) => {
    let workspace = tenants.get(workspaceId)
    if (!workspace) {
      workspace = {address:null, received:new Map(), fingerprints:new Set(), window:{start:now(),attempts:0}}
      tenants.set(workspaceId,workspace)
    }
    return workspace
  }
  const projections = (workspace: Workspace) => {
    const records = [...workspace.received.values()]
    const events = records.flatMap(row=>row.event ? [row.event] : [])
    const {orders,review} = project(events)
    const resolved = new Map(records.flatMap(row=>row.event ? [[row.event.fingerprint,row] as const] : []))
    const issues = records.flatMap(row=>row.review ? [row.review] : [])
    for (const event of review) {
      const row = resolved.get(event.fingerprint)
      if (row) issues.push({id:row.id, reason:orders.has(event.order) ? 'conflicting-event' : 'unmatched-event', dismissed:row.review?.dismissed ?? false})
    }
    return {orders,issues,resolved}
  }
  return {
    address(workspaceId: string, action: 'create'|'revoke') {
      const workspace = get(workspaceId)
      if (action === 'revoke' && workspace.address) {
        save(workspaceId,null,workspace.received.values())
        recipients.delete(workspace.address)
        workspace.address = null
      } else if (action === 'create' && !workspace.address) {
        const address = `${crypto.randomUUID()}@forward.aftercart.invalid`
        save(workspaceId,address,workspace.received.values())
        workspace.address = address
        recipients.set(workspace.address,workspaceId)
      }
      return workspace.address
    },
    snapshot(workspaceId: string): InboxSnapshot {
      const workspace = get(workspaceId)
      const {orders,issues} = projections(workspace)
      return {address:workspace.address,accepted:[...orders.values()].reduce((sum,events)=>sum+events.length,0),reviews:issues.filter(issue=>!issue.dismissed)}
    },
    dismiss(workspaceId: string,id: string) {
      const workspace = get(workspaceId)
      const issue = projections(workspace).issues.find(issue=>issue.id===id && !issue.dismissed)
      const record = workspace.received.get(id)
      if (!issue || !record) return false
      replace(workspaceId,workspace,{...record,event:undefined,review:{...issue,dismissed:true}})
      return true
    },
    correct(workspaceId: string, id: string, input: unknown) {
      const workspace = get(workspaceId)
      const record = workspace.received.get(id)
      if (!record?.review?.correctable || record.review.dismissed || !record.correctionSender) return 'unavailable'
      const fields = candidate(input)
      const item = input && typeof input === 'object' && 'item' in input && typeof input.item === 'string' ? input.item.trim() : ''
      if (!fields || !item || item.length > 100 || /[<>\u0000-\u001f]/.test(item) || fields.date > new Date(now()).toISOString().slice(0,10)) return 'invalid'
      const order = record.correctionSender + '/' + fields.orderReference
      if (projections(workspace).orders.has(order)) return 'conflict'
      replace(workspaceId,workspace,{id,fingerprint:record.fingerprint,item,event:{
        fingerprint:record.fingerprint,order,kind:'order',date:fields.date,source:'manual:'+id,
        confidence:0,version:1,amount:{minor:fields.minor,currency:fields.currency},
      }})
      return 'corrected'
    },
    async receive(envelope: Envelope) {
      const recipient = envelope.recipient.toLowerCase()
      const workspaceId = recipients.get(recipient)
      if (!workspaceId) return 'unknown-recipient' as const
      if (!limits(envelope)) return 'invalid-message' as const
      const workspace = get(workspaceId)
      const timestamp = now()
      if (timestamp - workspace.window.start >= 60_000) workspace.window = {start:timestamp,attempts:0}
      if (++workspace.window.attempts > 30) return 'rate-limited' as const
      const hash = await fingerprint(envelope)
      if (workspace.address !== recipient) return 'unknown-recipient' as const
      if (workspace.received.has(envelope.providerId) || workspace.fingerprints.has(hash)) return 'duplicate' as const
      if (workspace.received.size >= maxRecords) return 'inbox-full' as const
      const result = await parse({...envelope,plainText:envelope.plainText.replace(/\r\n/g,'\n').trim()})
      const item = extractItem(envelope.plainText)
      const reason = 'review' in result ? result.review : result.event.kind === 'order' && !item ? 'missing-evidence' : undefined
      let proposed: ReviewCandidate | undefined
      if (extractor && reason === 'unknown-template') {
        try { proposed = candidate(await extractor.extract(envelope.plainText)) } catch { /* Leave the message in review. */ }
      }
      if (workspace.address !== recipient) return 'unknown-recipient' as const
      if (workspace.received.has(envelope.providerId) || workspace.fingerprints.has(hash)) return 'duplicate' as const
      if (workspace.received.size >= maxRecords) return 'inbox-full' as const
      const id = envelope.providerId
      const correctable = reason === 'unknown-template' || (reason === 'missing-evidence' && 'event' in result && result.event.kind === 'order')
      replace(workspaceId,workspace,reason || !('event' in result)
        ? {id,fingerprint:hash,correctionSender:correctable?envelope.sender.toLowerCase():undefined,
          review:{id,reason:reason ?? 'missing-evidence',dismissed:false,candidate:proposed,correctable}}
        : {id,fingerprint:hash,event:{...result.event,fingerprint:hash},item})
      return 'accepted' as const
    },
    dataset(workspaceId: string, base: Dataset): Dataset {
      const {orders, resolved} = projections(get(workspaceId))
      return {
        ...base,
        orders:[...orders.entries()].flatMap(([id,events])=>{
          const order = events[0]
          const name = resolved.get(order.fingerprint)?.item
          if (!order.amount || !name) return []
          return [{
            id:encodeURIComponent(id),retailer:id.startsWith('orders@')?'AfterCart Sample Shop':'AfterCart Beispielmarkt',
            date:order.date,amount:order.amount,items:[{id:encodeURIComponent(id)+'-1',name,quantity:1,unitMinor:order.amount.minor,category:'imported'}],
            evidence:{source:order.source,confidence:order.confidence},
            shipments:events.filter(event=>event.kind==='shipment').map(event=>({id:event.eventId ?? event.source,carrier:'Synthetic carrier',events:[{status:'transit',date:event.date,source:event.source}]})),
          }]
        }),
        refunds:[...orders.entries()].flatMap(([id,events])=>events.flatMap(event=>{
          if (event.kind!=='refund' || !event.amount || event.amount.currency!==events[0].amount?.currency) return []
          return [{id:event.fingerprint,orderId:encodeURIComponent(id),amount:event.amount,issued:event.amount.minor,method:'unknown' as const,evidence:{source:event.source,confidence:event.confidence}}]
        })),
      }
    },
  }
}
