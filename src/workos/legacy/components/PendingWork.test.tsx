import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { PendingWorkItem } from '@/workos/lib/pending-work'

const mocks = vi.hoisted(() => ({ list: vi.fn() }))
vi.mock('@/workos/actions/pendingWork', () => ({ listPendingWork: mocks.list }))
import PendingWork, { LOAD_TIMEOUT_MS, RETRY_MS } from './PendingWork'

const items: PendingWorkItem[] = Array.from({ length: 6 }, (_, i) => ({
  id: `item-${i}`, kind: i === 1 ? 'tool' : 'question', title: `Việc số ${i}`,
  customer: 'customer', customerLabel: 'Khách thử', responsible: 'staff', responsibleLabel: 'Điều phối',
  waitingSince: null, dueAt: null, overdue: false, href: `#/admin/viec/AIS-${i}`,
}))
beforeEach(() => { vi.clearAllMocks(); mocks.list.mockResolvedValue({ userId: 'staff', items }) })
afterEach(cleanup)

it('limits the overview to five direct actions with a link to the full hub', async () => {
  render(<PendingWork compact />)
  const list = await screen.findByRole('list', { name: 'Việc chờ' })
  expect(within(list).getAllByRole('link')).toHaveLength(5)
  expect(screen.queryByText('Việc số 5')).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Mở Việc chờ' })).toHaveAttribute('href', '#/admin/hop-thu/viec-cho')
  expect(screen.queryByRole('button', { name: 'Làm mới' })).not.toBeInTheDocument()
})

it('opens the selected server-provided action and preserves filtering', async () => {
  render(<PendingWork />)
  const action = await screen.findByRole('link', { name: 'Trả lời' })
  expect(action).toHaveAttribute('href', items[0].href)
  fireEvent.click(screen.getByRole('button', { name: /Việc số 1/ }))
  expect(screen.getByRole('link', { name: 'Duyệt' })).toHaveAttribute('href', items[1].href)
  expect(screen.getByRole('button', { name: /Cần bạn\s*6/ })).toBeInTheDocument()
  fireEvent.change(screen.getByRole('combobox', { name: 'Loại' }), { target: { value: 'tool' } })
  expect(within(screen.getByRole('list', { name: 'Việc chờ' })).getAllByRole('button')).toHaveLength(1)
})

it('offers a next page for an empty queue and retry for a failed request', async () => {
  mocks.list.mockResolvedValueOnce({ userId: 'staff', items: [] })
  const { unmount } = render(<PendingWork />)
  expect(await screen.findByRole('link', { name: 'Xem bảng việc' })).toHaveAttribute('href', '#/admin/viec/bang-viec')
  unmount()
  mocks.list.mockRejectedValueOnce(new Error('Không tải được việc chờ.'))
  render(<PendingWork />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được việc chờ.')
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
  expect(await screen.findByRole('link', { name: 'Trả lời' })).toHaveAttribute('href', items[0].href)
})

it('recovers from a first request that never settles instead of staying on the loading skeleton', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    mocks.list.mockReturnValueOnce(new Promise(() => undefined))
    render(<PendingWork />)
    expect(screen.getByLabelText('Đang tải')).toBeInTheDocument()
    await vi.advanceTimersByTimeAsync(LOAD_TIMEOUT_MS + RETRY_MS + 50)
    expect(await screen.findByRole('link', { name: 'Trả lời' })).toHaveAttribute('href', items[0].href)
  } finally { vi.useRealTimers() }
})

it('turns a load that never finishes into an error with retry after 15 seconds', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  try {
    mocks.list.mockReturnValue(new Promise(() => undefined))
    render(<PendingWork />)
    await vi.advanceTimersByTimeAsync(15_050)
    expect(await screen.findByRole('alert')).toHaveTextContent('máy chủ phản hồi quá lâu')
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument()
  } finally { vi.useRealTimers() }
})
