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
