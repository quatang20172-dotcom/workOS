import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ health: vi.fn(), navigate: vi.fn(), can: vi.fn() }))
vi.mock('@/workos/actions/insights', () => ({ getClientHealth: m.health }))
vi.mock('../router', () => ({ navigate: m.navigate }))
vi.mock('../store', () => ({ useStore: () => ({ db: { orders: [{ customer: 'late', service: 'logo', createdAt: 1, status: 'completed' }] } }), canStaff: m.can }))
import { CareCustomersBox } from './ClientHealth'

const D = 86_400_000
beforeEach(() => {
  vi.resetAllMocks()
  m.can.mockReturnValue(true)
  const now = Date.now()
  m.health.mockResolvedValue({
    generatedAt: now,
    customers: [{ id: 'ok', name: 'Khách Ổn' }, { id: 'late', name: 'Sen Spa' }, { id: 'risk', name: 'Mộc An' }],
    orders: [
      { customer: 'ok', code: 'A', status: 'active', createdAt: now - 2 * D, completedAt: null, rating: null, ratedAt: null },
      { customer: 'late', code: 'B', status: 'completed', createdAt: now - 90 * D, completedAt: now - 85 * D, rating: 5, ratedAt: null },
      { customer: 'risk', code: 'C', status: 'completed', createdAt: now - 10 * D, completedAt: now - 5 * D, rating: 1, ratedAt: now - D },
    ],
    payments: [{ customer: 'risk', kind: 'deposit', status: 'paid', createdAt: now - 10 * D, paidAt: now - 1 * D, expiresAt: null }],
    rounds: [],
  })
})
afterEach(cleanup)

it('lists customers that need care, worst first, links to the filtered list and opens a draft only', async () => {
  render(<CareCustomersBox />)
  const items = await screen.findAllByRole('listitem')
  expect(items.map(li => within(li).getByRole('link').textContent)).toEqual(['Mộc An', 'Sen Spa'])
  expect(within(items[0]).getByText('Đánh giá gần nhất 1/5')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Xem tất cả' })).toHaveAttribute('href', '#/admin/khach-hang/danh-sach?suc-khoe=can-cham')
  expect(within(items[0]).queryByRole('button', { name: /Soạn lời mời/ })).toBeNull()
  fireEvent.click(within(items[1]).getByRole('button', { name: 'Soạn lời mời đặt lại cho Sen Spa' }))
  const dialog = screen.getByRole('dialog')
  expect((within(dialog).getByRole('textbox') as HTMLTextAreaElement).value).toMatch(/^Chào Sen Spa, đã 90 ngày/)
  expect(within(dialog).getByText(/chưa được gửi/)).toBeTruthy()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Mở hội thoại' }))
  expect(m.navigate).toHaveBeenCalledWith('/admin/hop-thu/hoi-thoai/late')
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('renders nothing and fetches nothing without customers.read', () => {
  m.can.mockReturnValue(false)
  const { container } = render(<CareCustomersBox />)
  expect(container).toBeEmptyDOMElement()
  expect(m.health).not.toHaveBeenCalled()
})

it('shows a retry when health fails to load', async () => {
  m.health.mockRejectedValueOnce(new Error('x'))
  render(<CareCustomersBox />)
  fireEvent.click(await screen.findByRole('button', { name: /Thử lại/ }))
  expect(m.health).toHaveBeenCalledTimes(2)
})
