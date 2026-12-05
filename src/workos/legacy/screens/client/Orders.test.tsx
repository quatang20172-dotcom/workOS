import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ mine: vi.fn() }))
vi.mock('../../store', () => ({ useMine: m.mine }))
vi.mock('./Dashboard', () => ({ OrderTable: () => <p>Orders</p> }))
import Orders from './Orders'
afterEach(cleanup)
it('shows local search only above ten customer orders', () => {
  const orders = Array.from({ length: 11 }, (_, i) => ({ code: `AIS-${i}`, brand: 'Studio', status: 'active', job: 'running' }))
  m.mine.mockReturnValue({ orders: orders.slice(0, 10) })
  const { rerender } = render(<Orders />)
  expect(screen.queryByRole('searchbox', { name: 'Tìm theo mã đơn' })).toBeNull()
  m.mine.mockReturnValue({ orders })
  rerender(<Orders />)
  expect(screen.getByRole('searchbox', { name: 'Tìm theo mã đơn' })).toBeTruthy()
})
