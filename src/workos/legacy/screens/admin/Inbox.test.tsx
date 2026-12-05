import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ store: vi.fn(), inbox: vi.fn() }))
vi.mock('../../store', () => ({ useStore: mocks.store, canStaff: () => true }))
vi.mock('@/workos/actions/conversation', () => ({ getStaffInbox: mocks.inbox }))
vi.mock('../../components/WorkRequests', () => ({ WorkRequests: () => null }))
import Inbox from './Inbox'

beforeEach(() => {
  vi.clearAllMocks()
  mocks.inbox.mockResolvedValue({ ok: false, error: 'Không tải được hội thoại.' })
  mocks.store.mockReturnValue({ db: { customers: [], orders: [], threads: [{ id: 'thread', customer: 'customer', unread: 2, messages: [{ id: 'm', from: 'me', text: 'Cần tư vấn', t: 1 }] }] }, hydrateInbox: vi.fn(), readThread: vi.fn() })
})
afterEach(cleanup)

it('keeps the conversation list full width until a conversation is selected', async () => {
  const { container } = render(<Inbox />)
  expect(container.querySelector('.grid')?.className).toContain('grid-cols-1')
  expect(container.querySelector('.grid')?.className).not.toContain('grid-cols-[300px')
  expect(screen.getByRole('link', { name: /Cần tư vấn/ })).toHaveAttribute('href', '#/admin/hop-thu/thread')
  expect(screen.getByRole('heading', { name: 'Hội thoại · 2 chưa đọc' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Chờ nhân viên trả lời' })).toBeInTheDocument()
  expect(screen.queryByText('Chọn một cuộc trò chuyện.')).not.toBeInTheDocument()
  expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được hội thoại.')
})
