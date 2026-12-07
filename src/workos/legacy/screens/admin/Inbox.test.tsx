import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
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

it('shows the list beside a reply pane prompt on desktop until a conversation is selected', async () => {
  const { container } = render(<Inbox />)
  expect(container.querySelector('.grid')?.className).toContain('grid-cols-[320px_minmax(0,1fr)]')
  expect(container.querySelector('.grid')?.className).toContain('max-md:grid-cols-1')
  expect(screen.getByText('Chọn một hội thoại để xem và trả lời')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Mở hội thoại mới nhất' })).toHaveAttribute('href', '#/admin/hop-thu/thread')
  expect(screen.getByRole('link', { name: /Cần tư vấn/ })).toHaveAttribute('href', '#/admin/hop-thu/thread')
  expect(screen.getByRole('heading', { name: 'Hội thoại · 2 chưa đọc' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Chờ nhân viên/ })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: /Chưa đọc\s*\d/ })).toBeInTheDocument()
  expect(screen.queryByText('Chọn một cuộc trò chuyện.')).not.toBeInTheDocument()
  expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được hội thoại.')
})

it('retries failed inbox loads on demand', async () => {
  render(<Inbox />)
  await screen.findByRole('alert')
  fireEvent.click(screen.getByRole('button', { name: 'Thử tải lại' }))
  await waitFor(() => expect(mocks.inbox).toHaveBeenCalledTimes(2))
})
it('retains the staff draft on failed sends and retries it explicitly', async () => {
  Element.prototype.scrollIntoView = vi.fn()
  let fail = (_error: Error) => {}
  const ownerSend = vi.fn().mockReturnValueOnce(new Promise<void>((_resolve, reject) => { fail = reject })).mockResolvedValue(undefined)
  mocks.inbox.mockResolvedValue({ ok: true, snapshot: {} })
  mocks.store.mockReturnValue({ db: { customers: [], orders: [], threads: [{ id: 'thread', customer: 'customer', unread: 0, messages: [] }] }, hydrateInbox: vi.fn(), readThread: vi.fn(), ownerSend })
  render(<Inbox selected="thread" />)
  fireEvent.click(screen.getByRole('button', { name: 'Mình đã nhận, cảm ơn bạn.' }))
  expect(ownerSend).not.toHaveBeenCalled()
  const sendButton = screen.getByRole('button', { name: 'Gửi' })
  fireEvent.click(sendButton)
  expect(sendButton).toBeDisabled()
  fireEvent.click(sendButton)
  expect(ownerSend).toHaveBeenCalledTimes(1)
  fail(new Error('Không gửi được'))
  expect(await screen.findByRole('alert')).toHaveTextContent('Không gửi được')
  expect(screen.getByRole('textbox', { name: 'Tin nhắn trả lời khách' })).toHaveValue('Mình đã nhận, cảm ơn bạn.')
  fireEvent.click(screen.getByRole('button', { name: 'Thử gửi lại' }))
  await waitFor(() => expect(ownerSend).toHaveBeenCalledTimes(2))
  expect(ownerSend.mock.calls[0][3]).toEqual(expect.any(String))
  expect(ownerSend.mock.calls[1]).toEqual(ownerSend.mock.calls[0])
  await waitFor(() => expect(screen.getByRole('textbox', { name: 'Tin nhắn trả lời khách' })).toHaveValue(''))
})
