import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ send: vi.fn(), newIntake: vi.fn() }))
vi.mock('../../store', () => ({ useStore: () => ({ ...m, typing: false }), useMine: () => ({ thread: { messages: [], handoff: false, takeover: false, intake: { options: [] } } }) }))
vi.mock('@/workos/actions/resources', () => ({ createResourcePurchase: vi.fn() }))
vi.mock('../../lib/useVoiceInput', () => ({ useVoiceInput: () => ({ supported: false, stop: vi.fn(), toggle: vi.fn() }) }))
import Chat from './Chat'
beforeEach(() => { vi.clearAllMocks(); Element.prototype.scrollIntoView = vi.fn() })
afterEach(cleanup)
it('shows three starter prompts which only fill the composer', () => {
  render(<Chat />)
  for (const text of ['Tôi cần lịch đăng bài tuần này', 'Báo giá landing page', 'Đơn của tôi đến đâu rồi?']) {
    fireEvent.click(screen.getByRole('button', { name: text }))
    expect((screen.getByRole('textbox', { name: 'Tin nhắn' }) as HTMLTextAreaElement).value).toBe(text)
  }
  expect(m.send).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Gửi' }))
  expect(m.send).toHaveBeenCalledWith('Đơn của tôi đến đâu rồi?')
})
it('hides the native file picker and expands brief details only on request', () => {
  const { container } = render(<Chat />)
  expect(container.querySelector('input[type="file"]')?.hasAttribute('hidden')).toBe(true)
  expect(screen.queryByRole('dialog')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Brief 0/5 · Xem' }))
  expect(screen.getByRole('dialog', { name: 'Yêu cầu chi tiết' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Đóng brief' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByText('JSON')).toBeNull()
  expect(screen.queryByText('Giao việc')).toBeNull()
})

it('names the live message log and exposes labelled touch-sized composer actions', () => {
  render(<Chat />)
  expect(screen.getByRole('log', { name: 'Tin nhắn trò chuyện' }).getAttribute('aria-live')).toBe('polite')
  expect(screen.getByRole('textbox', { name: 'Tin nhắn' })).toBeTruthy()
  for (const name of ['Gửi', 'Đính kèm ảnh hoặc PDF', 'Nhập bằng giọng nói']) {
    expect(screen.getByRole('button', { name }).classList.contains('size-11')).toBe(true)
  }
})
