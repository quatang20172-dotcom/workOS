import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { DiscussionSurface } from './DiscussionSurface'
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })
it('opens a mobile modal, expands, closes with Escape and restores focus', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  const show = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'showModal')
  const close = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, 'close')
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: function (this: HTMLDialogElement) { this.setAttribute('open', '') } })
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: function (this: HTMLDialogElement) { this.removeAttribute('open') } })
  render(<DiscussionSurface><textarea aria-label="Reply" /></DiscussionSurface>)
  fireEvent.click(await screen.findByRole('button', { name: 'Mở Trao đổi' }))
  expect(screen.getByRole('dialog')).toHaveAttribute('open')
  fireEvent.click(screen.getByRole('button', { name: 'Mở rộng' }))
  expect(screen.getByRole('button', { name: 'Thu gọn' })).toBeTruthy()
  fireEvent(screen.getByRole('dialog'), new Event('cancel', { bubbles: true, cancelable: true }))
  await waitFor(() => expect(document.querySelector('dialog')).not.toHaveAttribute('open'))
  expect(screen.getByRole('button', { name: 'Mở Trao đổi' })).toHaveFocus()
  cleanup()
  if (show) Object.defineProperty(HTMLDialogElement.prototype, 'showModal', show)
  else Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
  if (close) Object.defineProperty(HTMLDialogElement.prototype, 'close', close)
  else Reflect.deleteProperty(HTMLDialogElement.prototype, 'close')
})
