import { expect, it } from 'vitest'
import { isClosedPeriod, salesInvoiceAmount } from './billing'
const terms = { monthly: 500000, includedConversations: 100, extraPerConversation: 2000, leadFee: 10000 }
it('charges the monthly fee plus conversations above the included amount plus each lead', () => {
  expect(salesInvoiceAmount(terms, { conversations: 130, leads: 4 })).toEqual({ extraConversations: 30, extraAmount: 60000, leadAmount: 40000, total: 600000 })
})
it('never charges negative extras when usage is under the included amount', () => {
  expect(salesInvoiceAmount(terms, { conversations: 20, leads: 0 }).total).toBe(500000)
})
it('only allows billing or closing months that have ended', () => {
  const now = new Date('2026-11-14T00:00:00Z')
  expect(isClosedPeriod('2026-10', now)).toBe(true)
  expect(isClosedPeriod('2026-11', now)).toBe(false)
  expect(isClosedPeriod('2026-13', now)).toBe(false)
})
