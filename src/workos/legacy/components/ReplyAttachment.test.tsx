import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ReplyAttachment } from './ReplyAttachment'
let restoreDialog = () => {}
afterEach(() => { cleanup(); vi.restoreAllMocks(); restoreDialog(); restoreDialog = () => {} })
it('loads a signed image thumbnail and opens/closes its lightbox with Escape', async () => {
  const show = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal')
  const close = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'close')
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', '') } })
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open') } })
  restoreDialog = () => {
    if (show) Object.defineProperty(HTMLDialogElement.prototype, 'showModal', show)
    else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
    if (close) Object.defineProperty(HTMLDialogElement.prototype, 'close', close)
    else Reflect.deleteProperty(HTMLDialogElement.prototype, 'close')
  }
  const load = vi.fn().mockResolvedValue({ url: '/signed-image', size: 2048 })
  render(<ReplyAttachment attachment={{ id: 'a', name: 'proof.png', mimeType: 'image/png' }} load={load} />)
  const trigger = await screen.findByRole('button', { name: 'Phóng to proof.png' })
  expect(trigger.querySelector('img')).toHaveAttribute('loading', 'lazy')
  expect(trigger.querySelector('img')).toHaveAttribute('src', '/signed-image')
  fireEvent.click(trigger)
  const modal = screen.getByRole('dialog', { name: 'Ảnh đính kèm: proof.png' })
  fireEvent(modal, new Event('cancel', { cancelable: true, bubbles: true }))
  expect(modal).not.toHaveAttribute('open')
  expect(trigger).toHaveFocus()
  expect(load).toHaveBeenCalledTimes(1)
})
it('shows a PDF filename and size and retries signed URL failures', async () => {
  const load = vi.fn().mockRejectedValueOnce(new Error('Denied')).mockResolvedValue({ url: '/signed-pdf', size: 4096 })
  render(<ReplyAttachment attachment={{ id: 'pdf', name: 'brief.pdf', mimeType: 'application/pdf' }} load={load} />)
  await screen.findByRole('alert')
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại tệp' }))
  expect(await screen.findByRole('link', { name: 'Mở PDF: brief.pdf' })).toHaveAttribute('href', '/signed-pdf')
  await waitFor(() => expect(screen.getByText(/brief.pdf · 4 KB/)).toBeTruthy())
  expect(screen.queryByRole('img')).toBeNull()
})
