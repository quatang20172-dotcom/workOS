import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Order } from '../store'

const m = vi.hoisted(() => ({ store: vi.fn(), reply: vi.fn(), sync: vi.fn() }))
vi.mock('../store', () => ({ useStore: m.store }))
vi.mock('./ReviewUnread', () => ({ useReviewUnread: () => [] }))
vi.mock('@/workos/rpc.functions', () => ({ uploadReviewFile: vi.fn() }))
vi.mock('@/workos/actions/delivery', () => ({ listOrderAssets: vi.fn().mockResolvedValue([]) }))
vi.mock('@/workos/actions/review', () => ({
  getReviewReplyMediaUrl: vi.fn(), markReviewThreadRead: vi.fn().mockResolvedValue(undefined),
  listReviewAgents: vi.fn().mockResolvedValue([]), sendReviewToAgent: vi.fn(), listReviewAgentReplies: vi.fn().mockResolvedValue([]), approveReviewAgentReply: vi.fn(),
  listReviewParticipants: vi.fn().mockResolvedValue([]), persistReviewBatch: vi.fn(), replyManagedReview: m.reply, setManagedReviewStatus: vi.fn(),
}))
import { ReviewThreads, confirmedReply } from './ReviewThreads'

const order = (replies: { id: string; text: string; from: string; t: number }[] = []) => ({
  code: 'AIS-1', version: 1, job: 'revision_requested', revisions: [{ version: 1, annots: [{ id: 3, x: 1, y: 1, text: 'Logo lớn hơn', status: 'open', replies }] }],
}) as unknown as Order

beforeEach(() => {
  vi.clearAllMocks()
  m.store.mockReturnValue({ syncApp: m.sync })
})
afterEach(cleanup)

it('matches a local reply only once the server thread grew with the same author and text', () => {
  expect(confirmedReply([], { text: 'A', from: 'owner', base: 0 })).toBe(false)
  expect(confirmedReply([{ from: 'owner', text: 'A' }], { text: 'A', from: 'owner', base: 1 })).toBe(false)
  expect(confirmedReply([{ from: 'owner', text: 'A' }, { from: 'owner', text: 'A' }], { text: 'A', from: 'owner', base: 1 })).toBe(true)
})

it('appends a staff reply at once and never waits on the app snapshot', async () => {
  let saved: (v: unknown) => void = () => {}
  m.reply.mockReturnValue(new Promise(resolve => { saved = resolve }))
  m.sync.mockReturnValue(new Promise(() => {})) // a slow snapshot must not hold the composer
  const view = render(<ReviewThreads o={order()} role="owner" />)
  fireEvent.click(screen.getByRole('button', { name: /#1/ }))
  fireEvent.change(screen.getByLabelText(/Trả lời ghi chú/), { target: { value: 'Đã nhận, sẽ sửa' } })
  fireEvent.submit(screen.getByRole('button', { name: /Gửi trả lời|Đang gửi/ }).closest('form')!)
  expect(screen.getByText('Đã nhận, sẽ sửa')).toBeInTheDocument()
  expect(screen.getByText('· Đang gửi…')).toBeInTheDocument()
  await act(async () => saved({ ok: true }))
  await waitFor(() => expect(screen.queryByText('· Đang gửi…')).toBeNull())
  expect(screen.getByRole('button', { name: 'Gửi trả lời' })).toBeInTheDocument() // composer free while the sync is still pending
  expect(m.sync).toHaveBeenCalledTimes(1)
  expect(m.reply).toHaveBeenCalledWith('AIS-1', 3, 'Đã nhận, sẽ sửa')
  // Once the refreshed order carries the reply, it shows once.
  view.rerender(<ReviewThreads o={order([{ id: 'r1', text: 'Đã nhận, sẽ sửa', from: 'owner', t: 2 }])} role="owner" />)
  expect(screen.getAllByText('Đã nhận, sẽ sửa')).toHaveLength(1)
})

it('removes the optimistic reply and restores the text when the server refuses it', async () => {
  m.reply.mockResolvedValue({ ok: false, error: 'Không tìm thấy comment.' })
  render(<ReviewThreads o={order()} role="owner" />)
  fireEvent.click(screen.getByRole('button', { name: /#1/ }))
  fireEvent.change(screen.getByLabelText(/Trả lời ghi chú/), { target: { value: 'Thử' } })
  fireEvent.submit(screen.getByRole('button', { name: /Gửi trả lời|Đang gửi/ }).closest('form')!)
  expect(await screen.findByText('Không tìm thấy comment.')).toBeInTheDocument()
  expect(screen.getByLabelText(/Trả lời ghi chú/)).toHaveValue('Thử')
  expect(screen.queryByText('· Đang gửi…')).toBeNull()
  expect(m.sync).not.toHaveBeenCalled()
})
