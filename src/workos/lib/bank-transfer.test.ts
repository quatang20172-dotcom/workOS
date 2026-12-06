import { expect, it } from 'vitest'
import { hasBankTransfer } from './bank-transfer'

it('requires complete bank details and rejects the demonstration account', () => {
  const details = { bankName: 'MB', bankAccount: '0123 4567', accountName: 'Studio' }
  expect(hasBankTransfer(details)).toBe(true)
  expect(hasBankTransfer({ ...details, bankAccount: ' 0901 2345 6789 ' })).toBe(false)
  expect(hasBankTransfer({ ...details, accountName: ' ' })).toBe(false)
  expect(hasBankTransfer()).toBe(false)
})
