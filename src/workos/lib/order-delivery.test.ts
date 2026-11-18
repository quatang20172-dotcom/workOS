import { expect, it } from 'vitest'
import { canReadOriginal, customerPreviewVisible } from './order-delivery'
it('locks original files until completion and full payment', () => {
  expect(canReadOriginal({ status: 'awaiting_final', paid: 100000, total: 100000 })).toBe(false)
  expect(canReadOriginal({ status: 'completed', paid: 50000, total: 100000 })).toBe(false)
  expect(canReadOriginal({ status: 'completed', paid: 100000, total: 100000 })).toBe(true)
})
it('keeps unapproved draft versions private', () => {
  expect(customerPreviewVisible('pending_approval')).toBe(false)
  expect(customerPreviewVisible('client_review')).toBe(true)
})