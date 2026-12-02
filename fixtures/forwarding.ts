import { shiftDate } from '../packages/domain/src/index.ts'
import type { Envelope } from '../packages/email-parser/src/inbox.ts'

export const forwardingSamples = ['order','shipment','refund','unknown','unverified'] as const
export type ForwardingSample = typeof forwardingSamples[number]

export function forwardingSample(sample: ForwardingSample, recipient: string): Envelope {
  const subjects = {order:'Order confirmed',shipment:'Parcel shipped',refund:'Refund issued',unknown:'Your shopping update',unverified:'Order confirmed'}
  const today = new Date().toISOString().slice(0,10)
  const date = shiftDate(today,sample === 'order' ? -2 : -1)
  const body = `Order: SAMPLE-42\nDate: ${date}\n`
  const fields = {
    order:'Item: Studio headphones\nAmount: EUR 8990',
    shipment:'Event: SHIP-42',
    refund:'Event: REFUND-42\nAmount: EUR 1990',
    unknown:'Amount: EUR 8990',
    unverified:'Item: Studio headphones\nAmount: EUR 8990',
  }
  return {
    recipient,providerId:`synthetic-${sample}`,sender:'orders@aftercart-shop.example',
    authenticated:sample!=='unverified',subject:subjects[sample],plainText:body+fields[sample],
  }
}
