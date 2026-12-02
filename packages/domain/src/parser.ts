import { isDate, type Currency } from './index.ts'

export type Message = { providerId: string; sender: string; authenticated: boolean; subject: string; plainText: string }
type Parsed = { fingerprint: string; order: string; kind: 'order' | 'shipment' | 'refund'; date: string; source: string; confidence: number; version: number; amount?: { minor: number; currency: Currency }; eventId?: string }
const templates = new Map([
  ['orders@aftercart-shop.example', /^(Order confirmed|Parcel shipped|Refund issued)$/],
  ['bestellung@aftercart-markt.example', /^(Bestellung bestätigt|Paket versendet|Erstattung veranlasst)$/],
])

export async function parse(message: Message): Promise<{ review: 'sender-unverified' | 'unsupported-content' | 'unknown-template' | 'missing-evidence' } | { event: Parsed }> {
  const template = templates.get(message.sender.toLowerCase())
  if (!template || !message.authenticated) return { review: 'sender-unverified' }
  if (message.plainText.length > 16000 || /[<>]/.test(message.plainText)) return { review: 'unsupported-content' }
  if (!template.test(message.subject)) return { review: 'unknown-template' }
  const fields = message.plainText.split('\n').map(line=>line.split(':',1)[0])
  if (new Set(fields).size !== fields.length) return { review: 'missing-evidence' }
  const order = /^Order: ([A-Z0-9-]{3,48})$/m.exec(message.plainText)?.[1]
  const date = /^Date: (\d{4}-\d{2}-\d{2})$/m.exec(message.plainText)?.[1]
  const value = /^Amount: (EUR|USD|GBP) (\d{1,12})$/m.exec(message.plainText)
  const eventId = /^Event: ([A-Z0-9-]{3,64})$/m.exec(message.plainText)?.[1]
  const kind = /^(Order|Bestellung)/.test(message.subject) ? 'order' : /^(Parcel|Paket)/.test(message.subject) ? 'shipment' : 'refund'
  if (!order || !date || !isDate(date) || (kind !== 'shipment' && !value) || (kind !== 'order' && !eventId)) return { review: 'missing-evidence' }
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([message.sender.toLowerCase(), message.subject, message.plainText])))
  return { event: {
    fingerprint: [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, '0')).join(''),
    order: `${message.sender.toLowerCase()}/${order}`, kind, date, source: message.providerId, confidence: 0.95, version: 1,
    amount: value ? {currency: value[1] as Currency, minor: Number(value[2])} : undefined, eventId,
  } }
}

export function project(events: Parsed[]) {
  const orders = new Map<string, Parsed[]>()
  const seen = new Set<string>()
  const review: Parsed[] = []
  for (const event of [...events].sort((a, b) => Number(b.kind === 'order') - Number(a.kind === 'order'))) {
    if (seen.has(event.fingerprint)) continue
    seen.add(event.fingerprint)
    const existing = orders.get(event.order)
    if (!existing && event.kind === 'order') orders.set(event.order, [event])
    else if (!existing || event.kind === 'order' || event.date < existing[0].date
      || (event.amount && event.amount.currency !== existing[0].amount?.currency)
      || (event.kind === 'refund' && (event.amount?.minor ?? 0) + existing.reduce((sum,row)=>sum+(row.kind==='refund' ? row.amount?.minor ?? 0 : 0),0) > (existing[0].amount?.minor ?? 0))
      || existing.some(e => e.kind === event.kind && e.eventId === event.eventId)) review.push(event)
    else existing.push(event)
  }
  return { orders, review }
}
