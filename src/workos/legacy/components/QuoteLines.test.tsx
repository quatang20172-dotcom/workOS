import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import type { PriceResult } from '../lib/pricing'
import { QuoteLines } from './QuoteLines'

const price: PriceResult = { items: [{ label: 'Thiết kế', quantity: 2, unitPrice: 100000, amount: 200000 }], subtotal: 200000, discount: 20000, total: 180000, depositPct: 50, depositAmount: 90000 }
afterEach(cleanup)
it('shows Vietnamese totals, quantity, discount and deposit', () => {
  render(<QuoteLines price={price} />)
  expect(screen.getByText('Thiết kế × 2')).toBeTruthy()
  expect(screen.getByText('Giảm giá')).toBeTruthy()
  expect(screen.getByText('Tổng cộng')).toBeTruthy()
  expect(screen.getByText('Cọc 50%')).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
})
it('distinguishes missing pricing from an empty scope without inventing totals', () => {
  const { rerender } = render(<QuoteLines />)
  expect(screen.getByRole('alert').textContent).toContain('Không tải được')
  rerender(<QuoteLines price={{ ...price, items: [] }} />)
  expect(screen.getByText(/Chưa có hạng mục/)).toBeTruthy()
  expect(screen.queryByText('Tổng cộng')).toBeNull()
})
it('rejects non-finite amounts and an impossible deposit', () => {
  const { rerender } = render(<QuoteLines price={{ ...price, total: NaN }} />)
  expect(screen.getByRole('alert')).toBeTruthy()
  rerender(<QuoteLines price={{ ...price, depositAmount: price.total + 1 }} />)
  expect(screen.getByRole('alert')).toBeTruthy()
})
