import { expect, it } from 'vitest'
import { operationsReport } from './operations-report'
const at = new Date('2026-11-15T03:29:00Z')
it('counts only delivered work and released originals, not AI completion or payment completion', () => {
  const r = operationsReport([{id:'a',status:'delivered',deliveryVerified:true,deliveredAt:'2026-11-01T00:00:00Z'},{id:'b',status:'review',deliveredAt:'2026-11-15T00:00:00Z'}], [{id:'o',deliveryVerified:true,deliveredAt:'2026-11-15T00:00:00Z'}, {id:'paid-only'}], [], [], at)
  expect(r.deliveredMonth).toBe(2); expect(r.deliveredToday).toBe(1)
})
it('uses Vietnam month boundaries for deliveries', () => {
  expect(operationsReport([{id:'t',status:'delivered',deliveryVerified:true,deliveredAt:'2026-10-31T18:00:00Z'}],[],[],[],at).deliveredMonth).toBe(1)
})
it('does not infer a handoff from status, an invalid timestamp or an updated record', () => {
  const r = operationsReport([{id:'missing-time',status:'delivered',deliveryVerified:true},{id:'invalid',status:'delivered',deliveryVerified:true,deliveredAt:'bad'},{id:'no-message',status:'delivered',deliveredAt:at.toISOString()}],[{id:'no-file',deliveredAt:at.toISOString()}],[],[],at)
  expect(r.deliveredMonth).toBe(0); expect(r.unverifiedDeliveries).toBe(4)
})
it('counts each verified handoff once and reports monthly agent work independently of credit', () => {
  const t = {id:'chat',status:'delivered',deliveryVerified:true,agent:'agent-a',deliveredAt:at.toISOString()}
  const r = operationsReport([t,t],[{id:'order',deliveryVerified:true,deliveredAt:'2026-10-31T16:59:59Z'}],[],[{customer:'c',amount:900000}],at)
  expect(r.months[0]).toEqual({month:'2026-11',delivered:1,orders:0,chat:1,agent:1})
  expect(r.months[1]).toEqual({month:'2026-10',delivered:1,orders:1,chat:0,agent:0})
  expect(r.deliveries).toHaveLength(2)
})
it('sums each customer balance independently without canceling available credit against debt', () => {
  const r = operationsReport([],[],[],[{customer:'a',amount:500000},{customer:'a',amount:-100000},{customer:'b',amount:-20000}],at)
  expect(r.creditBalanceVnd).toBe(400000); expect(r.negativeBalances).toBe(1)
})
it('counts daily persisted background starts including failures but never guesses legacy runs', () => {
  const r = operationsReport([],[],[{id:'a',createdAt:at.toISOString(),background:true,status:'completed'},{id:'b',createdAt:at.toISOString(),background:true,status:'failed'},{id:'c',createdAt:at.toISOString(),background:false,status:'completed'},{id:'d',createdAt:at.toISOString(),status:'completed'}],[],at)
  expect(r.backgroundToday).toBe(2);expect(r.days.at(-1)?.failed).toBe(1);expect(r.unclassifiedRuns).toBe(1)
})