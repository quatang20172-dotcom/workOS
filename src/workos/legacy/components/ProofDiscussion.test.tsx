import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ProofDiscussion } from './ProofDiscussion'
afterEach(cleanup)
it('filters closed threads, jumps to a pin and reopens through the supplied action', async () => {
  const select = vi.fn(), status = vi.fn().mockResolvedValue(undefined)
  render(<ProofDiscussion threads={[{ id: 1, text: 'Open note', status: 'open' }, { id: 2, text: 'Closed note', status: 'resolved' }]} onSelect={select} onStatus={status} />)
  fireEvent.click(within(screen.getByRole('group', { name: 'Lọc trao đổi' })).getByRole('button', { name: 'Đã xử lý' }))
  expect(screen.queryByText('Open note')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /#1|#2/ }))
  expect(select).toHaveBeenCalledWith(2)
  fireEvent.click(screen.getByRole('button', { name: 'Mở lại' }))
  await waitFor(() => expect(status).toHaveBeenCalledWith(2, 'open'))
})
it('adds a staff mention to a reply and keeps the composer after failed sends', async () => {
  const reply = vi.fn().mockRejectedValue(new Error('Try again'))
  render(<ProofDiscussion threads={[{ id: 1, text: 'Note' }]} active={1} onSelect={vi.fn()} onReply={reply} participants={[{ id: 's1', name: 'Long' }]} />)
  fireEvent.change(screen.getByLabelText('Nhắc nhân sự'), { target: { value: 's1' } })
  fireEvent.submit(screen.getByRole('button', { name: 'Gửi trả lời' }).closest('form')!)
  await screen.findByRole('alert')
  expect(reply).toHaveBeenCalledWith(1, '@Long', ['s1'])
  expect(screen.getByLabelText(/Trả lời ghi chú/)).toHaveValue('@Long ')
})

it('marks externally selected canvas pins read and retries read failures without counting private AI replies', async () => {
  const read = vi.fn().mockRejectedValueOnce(new Error('CAS conflict')).mockResolvedValue(undefined)
  const threads = [{ id: 7, text: 'Canvas thread', replies: [{ id: 'r', text: 'Visible reply', from: 'owner', t: 1 }, { id: 'ai', text: 'Private', from: 'ai', t: 2 }] }]
  const view = render(<ProofDiscussion threads={threads} active={null} onSelect={vi.fn()} onRead={read} />)
  expect(read).not.toHaveBeenCalled()
  view.rerender(<ProofDiscussion threads={threads} active={7} onSelect={vi.fn()} onRead={read} />)
  expect(await screen.findByRole('alert')).toHaveTextContent('CAS conflict')
  expect(read).toHaveBeenCalledWith(7, 1)
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại trạng thái đã đọc' }))
  await waitFor(() => expect(read).toHaveBeenCalledTimes(2))
})

it('exposes the controlled panel and announces unread replies separately', () => {
  render(<ProofDiscussion threads={[{ id: 1, text: 'Góp ý', unread: 2 }]} onSelect={vi.fn()} />)
  const toggle = screen.getByRole('button', { name: 'Trao đổi · 1 ghi chú' })
  const panel = document.getElementById(toggle.getAttribute('aria-controls')!)
  expect(panel).toBeVisible()
  expect(screen.getByRole('status')).toHaveTextContent('2 trả lời chưa đọc')
  fireEvent.click(toggle)
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect(panel).not.toBeVisible()
})

it('clears the composer at once and shows a pending reply label while the send is in flight', async () => {
  let finish: () => void = () => {}
  const reply = vi.fn().mockReturnValue(new Promise<void>(resolve => { finish = resolve }))
  const view = render(<ProofDiscussion threads={[{ id: 1, text: 'Note' }]} active={1} onSelect={vi.fn()} onReply={reply} />)
  fireEvent.change(screen.getByLabelText(/Trả lời ghi chú/), { target: { value: 'Đã nhận' } })
  fireEvent.submit(screen.getByRole('button', { name: 'Gửi trả lời' }).closest('form')!)
  expect(screen.getByLabelText(/Trả lời ghi chú/)).toHaveValue('')
  expect(reply).toHaveBeenCalledWith(1, 'Đã nhận')
  view.rerender(<ProofDiscussion threads={[{ id: 1, text: 'Note', replies: [{ id: 'local', text: 'Đã nhận', from: 'owner', t: 1, pending: true }] }]} active={1} onSelect={vi.fn()} onReply={reply} />)
  expect(screen.getByText('· Đang gửi…')).toBeInTheDocument()
  finish()
  await waitFor(() => expect(screen.getByRole('button', { name: 'Gửi trả lời' })).toBeDisabled()) // empty composer
})
