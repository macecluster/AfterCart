export type Currency = 'EUR' | 'USD' | 'GBP'
export type Money = { minor: number; currency: Currency }
export type Evidence = { source: string; confidence: number }
export type Milestone = { status: 'accepted' | 'transit' | 'delivered'; date: string; source: string }
export type Item = { id: string; name: string; quantity: number; unitMinor: number; category: string }
export type Order = {
  id: string; retailer: string; date: string; amount: Money; items: Item[]; evidence: Evidence
  shipments: { id: string; carrier: string; events: Milestone[] }[]
}
export type Return = { id: string; orderId: string; itemId: string; quantity: number; events: Milestone[] }
export type Refund = { id: string; orderId: string; returnId?: string; amount: Money; issued: number; method: 'card' | 'store-credit' | 'unknown'; evidence: Evidence }
export type Credit = { id: string; merchant: string; date: string; amount: Money; method: Exclude<Refund['method'], 'unknown'>; source: string; reference?: string }
export type Allocation = { refundId: string; creditId: string; minor: number }
export type Policy = {
  id: string; country: string; category: string; retailer: string; seller: string
  effective: string; reviewed: string; validUntil: string; source: string; days: number
  starts: 'purchase' | 'delivery'; approved: boolean
}
export type Deadline = { orderId: string; itemId: string; due: string; policyId: string }
export type Dataset = {
  today: string; orders: Order[]; returns: Return[]; refunds: Refund[]; credits: Credit[]
  allocations: Allocation[]; deadlines: Deadline[]; warranties: {orderId: string; expires: string; source: string}[]
}
export function isDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value))
    && new Date(value).toISOString().slice(0, 10) === value
}
export function shiftDate(value: string, days: number) {
  const date = new Date(value)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}
export function deadline(policy: Policy, input: { country: string; retailer: string; category: string; seller: string; purchase: string; delivery?: string; today: string }) {
  const start = policy.starts === 'purchase' ? input.purchase : input.delivery
  if (!start || ![start, input.purchase, input.today, policy.effective, policy.reviewed, policy.validUntil].every(isDate)
    || !policy.approved || policy.effective > input.purchase || policy.reviewed > input.today || policy.validUntil < input.today
    || policy.country !== input.country || policy.retailer !== input.retailer || policy.category !== input.category
    || policy.seller !== input.seller || start < input.purchase || !Number.isInteger(policy.days) || policy.days < 0 || policy.days > 3650) return null
  return { due: shiftDate(start, policy.days), policyId: policy.id, source: policy.source }
}
function addMinor(left: number, right: number) {
  const sum = left + right
  if (!Number.isSafeInteger(sum)) throw new Error('Invalid monetary sum')
  return sum
}
export function totals(amounts: Money[]) {
  const result = new Map<Currency, number>()
  for (const { currency, minor } of amounts) {
    if (!Number.isSafeInteger(minor)) throw new Error('Invalid monetary amount')
    result.set(currency, addMinor(result.get(currency) ?? 0, minor))
  }
  return [...result].map(([currency, minor]) => ({currency, minor}))
}
export function reconcile(refunds: Refund[], credits: Credit[], allocations: Allocation[]) {
  const byRefund = new Map(refunds.map(refund => [refund.id, refund]))
  const byCredit = new Map<string, Credit>()
  for (const credit of credits) {
    const prior = byCredit.get(credit.id)
    if (prior && JSON.stringify(prior) !== JSON.stringify(credit)) throw new Error('Conflicting transaction')
    byCredit.set(credit.id, credit)
  }
  const spent = new Map<string, number>()
  const received = new Map<string, number>()
  const pairs = new Set<string>()
  for (const allocation of allocations) {
    const { creditId, refundId, minor } = allocation
    const refund = byRefund.get(refundId)
    const credit = byCredit.get(creditId)
    const pair = JSON.stringify([refundId, creditId])
    if (!refund || !credit?.source || refund.amount.currency !== credit.amount.currency || refund.method !== credit.method
      || !Number.isSafeInteger(minor) || minor <= 0 || pairs.has(pair)) throw new Error('Invalid allocation')
    const allocatedCredit = addMinor(spent.get(creditId) ?? 0, minor)
    const allocatedRefund = addMinor(received.get(refundId) ?? 0, minor)
    if (allocatedCredit > credit.amount.minor || allocatedRefund > refund.amount.minor) throw new Error('Allocation exceeds balance')
    pairs.add(pair)
    spent.set(creditId, allocatedCredit)
    received.set(refundId, allocatedRefund)
  }
  return refunds.map(refund => {
    const verified = received.get(refund.id) ?? 0
    return { ...refund, verified, outstanding: refund.amount.minor - verified }
  })
}
export function suggestRefund(credit: Credit, candidates: { refund: Refund; merchant: string; orderReference: string; date: string; outstanding: number }[]) {
  if (!isDate(credit.date) || !credit.source) return { status: 'none' as const, ids: [] }
  const ids = candidates.filter(({refund, merchant, orderReference, date, outstanding}) => isDate(date)
    && refund.amount.currency === credit.amount.currency && refund.method === credit.method
    && credit.amount.minor > 0 && outstanding >= credit.amount.minor && merchant.toLowerCase() === credit.merchant.toLowerCase()
    && (!credit.reference || credit.reference === orderReference) && date <= credit.date && credit.date <= shiftDate(date, 30))
    .map(candidate => candidate.refund.id)
  return { status: ids.length > 1 ? 'ambiguous' : ids.length ? 'suggested' : 'none', ids }
}
