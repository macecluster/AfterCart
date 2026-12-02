import { deadline, shiftDate, type Dataset, type Order, type Policy } from '../packages/domain/src/index.ts'

export type DemoState = 'full' | 'sparse' | 'empty'
export function demo(state: DemoState, today = new Date().toISOString().slice(0, 10)): Dataset {
  const ago = (days: number) => shiftDate(today, -days)
  const evidence = { source: 'AC-FIXTURE-01', confidence: 0.98 }
  const rows = [
    ['AC-10438', 'Amazon', 'Sony WH-1000XM5', 24999, 3, 2, 'audio'],
    ['AC-10437', 'Zalando', 'Nike Air Max 90', 12999, 12, 9, 'shoes'],
    ['AC-10436', 'OTTO', 'The North Face Jacket', 17999, 16, 11, 'clothing'],
    ['AC-10435', 'IKEA', 'FADO Table Lamp', 2499, 2, 0, 'home'],
    ['AC-10434', 'Etsy', 'Studio Ceramic Mug', 3250, 24, 21, 'home'],
    ['AC-10433', 'MediaMarkt', 'Apple Watch SE', 27999, 41, 38, 'electronics'],
  ] as const
  const orders: Order[] = rows.map(([id, retailer, name, minor, ordered, delivered, category]) => ({
    id, retailer, date: ago(ordered), amount: { minor, currency: 'EUR' }, evidence,
    items: [{ id: id + '-1', name, quantity: retailer === 'Zalando' ? 2 : 1, unitMinor: retailer === 'Zalando' ? 6499 : retailer === 'IKEA' ? 1999 : minor, category },
      ...(retailer === 'IKEA' ? [{id:id + '-2',name:'SOLHETTA LED bulb',quantity:1,unitMinor:500,category:'home'}] : [])],
    shipments: [{id: id + '-S1', carrier: retailer === 'IKEA' ? 'Hermes' : 'DHL', events: [
      {status:'accepted',date:ago(ordered - 1),source:'AC-CARRIER-DEMO'},
      {status: delivered ? 'delivered' : 'transit', date:ago(delivered || 1), source:'AC-CARRIER-DEMO'},
    ]}, ...(retailer === 'Zalando' ? [{ id: id + '-S2', carrier: 'DHL', events: [{status:'delivered' as const,date:ago(8),source:'AC-CARRIER-DEMO'}] }] : [])],
  }))
  const data: Dataset = {
    today, orders: state === 'empty' ? [] : state === 'sparse' ? orders.slice(0, 1) : orders,
    returns: [], refunds: [], credits: [], allocations: [], deadlines: [], warranties: [],
  }
  for (const order of data.orders) {
    const item = order.items[0]
    const delivery = order.shipments[0].events.find(event => event.status === 'delivered')?.date
    const policy: Policy = { id: 'DEMO-' + order.id, country: 'DE', retailer: order.retailer, category: item.category,
      seller:'retailer', effective:ago(365), reviewed:ago(1), validUntil:shiftDate(today, 30),
      source:'https://aftercart.example/policies/synthetic', days: order.retailer === 'Amazon' ? 5 : 14, starts:'delivery', approved:true }
    const result = deadline(policy, { country:'DE', retailer:order.retailer, category:item.category, seller:'retailer', purchase:order.date, delivery, today })
    if (result) data.deadlines.push({orderId:order.id,itemId:item.id,due:result.due,policyId:result.policyId})
  }
  if (state !== 'full') return data
  data.returns = [
    {id:'RT-301',orderId:orders[1].id,itemId:orders[1].items[0].id,quantity:1,events:[{status:'accepted',date:ago(6),source:'AC-CARRIER-DEMO'},{status:'delivered',date:ago(4),source:'AC-CARRIER-DEMO'}]},
    {id:'RT-302',orderId:orders[1].id,itemId:orders[1].items[0].id,quantity:1,events:[{status:'transit',date:ago(1),source:'AC-CARRIER-DEMO'}]},
    {id:'RT-303',orderId:orders[2].id,itemId:orders[2].items[0].id,quantity:1,events:[{status:'delivered',date:ago(7),source:'AC-CARRIER-DEMO'}]},
    {id:'RT-304',orderId:orders[4].id,itemId:orders[4].items[0].id,quantity:1,events:[{status:'delivered',date:ago(8),source:'AC-CARRIER-DEMO'}]},
  ]
  data.refunds = [
    {id:'RF-401',orderId:orders[1].id,returnId:'RT-301',amount:{currency:'EUR',minor:6499},issued:6499,method:'card',evidence},
    {id:'RF-402',orderId:orders[2].id,returnId:'RT-303',amount:{currency:'EUR',minor:17999},issued:0,method:'card',evidence},
    {id:'RF-403',orderId:orders[4].id,returnId:'RT-304',amount:{currency:'EUR',minor:3250},issued:3250,method:'store-credit',evidence},
  ]
  data.credits = [
    {id:'TX-1',merchant:'Zalando',date:ago(2),amount:{currency:'EUR',minor:2000},method:'card',source:'AC-CARD-DEMO'},
    {id:'TX-2',merchant:'Etsy',date:ago(6),amount:{currency:'EUR',minor:3250},method:'store-credit',source:'AC-CREDIT-DEMO'},
  ]
  data.allocations = [{refundId:'RF-401',creditId:'TX-1',minor:2000},{refundId:'RF-403',creditId:'TX-2',minor:3250}]
  data.warranties = [{orderId:orders[5].id,expires:shiftDate(today,24),source:'AC-WARRANTY-DEMO'}]
  return data
}
