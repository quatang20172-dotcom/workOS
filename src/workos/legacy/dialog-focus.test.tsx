import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { Modal } from './ui'
import { MobileMoreSheet } from './components/MobileMoreSheet'
import { CLIENT_NAV } from './nav'

afterEach(cleanup)

it('names the modal, wraps focus both ways, closes on Escape and restores the opener', () => {
  function Harness() {
    const [open, setOpen] = useState(false)
    return <><button onClick={() => setOpen(true)}>Mở</button>{open && <Modal title="Xác nhận" onClose={() => setOpen(false)}><input aria-label="Tên" /><button disabled>Disabled</button><button>Gửi</button></Modal>}</>
  }
  render(<Harness />)
  const opener = screen.getByRole('button', { name: 'Mở' })
  opener.focus()
  fireEvent.click(opener)
  const dialog = screen.getByRole('dialog', { name: 'Xác nhận' })
  const close = screen.getByRole('button', { name: 'Đóng' })
  const last = screen.getByRole('button', { name: 'Gửi' })
  expect(document.activeElement).toBe(close)
  fireEvent.keyDown(close, { key: 'Tab', shiftKey: true })
  expect(document.activeElement).toBe(last)
  fireEvent.keyDown(last, { key: 'Tab' })
  expect(document.activeElement).toBe(close)
  opener.focus()
  expect(dialog.contains(document.activeElement)).toBe(true)
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(opener)
  expect(document.body.style.overflow).toBe('')
})

it('keeps the latest close callback without resetting dialog focus on rerender', () => {
  const first = vi.fn(), latest = vi.fn()
  const { rerender } = render(<Modal title="Sửa" onClose={first}><input aria-label="Tên" /></Modal>)
  screen.getByRole('textbox').focus()
  rerender(<Modal title="Sửa" onClose={latest}><input aria-label="Tên" /></Modal>)
  expect(document.activeElement).toBe(screen.getByRole('textbox'))
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(first).not.toHaveBeenCalled()
  expect(latest).toHaveBeenCalledOnce()
})

it('traps only the topmost nested modal and restores focus through both openers', () => {
  function Harness() {
    const [outer, setOuter] = useState(false), [inner, setInner] = useState(false)
    return <><button onClick={() => setOuter(true)}>Mở ngoài</button>{outer && <Modal title="Ngoài" onClose={() => setOuter(false)}><button onClick={() => setInner(true)}>Mở trong</button>{inner && <Modal title="Trong" onClose={() => setInner(false)}><input /></Modal>}</Modal>}</>
  }
  render(<Harness />)
  const opener = screen.getByText('Mở ngoài'); opener.focus(); fireEvent.click(opener)
  const innerOpener = screen.getByText('Mở trong'); innerOpener.focus(); fireEvent.click(innerOpener)
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.getByRole('dialog', { name: 'Ngoài' })).toBeTruthy()
  expect(screen.queryByRole('dialog', { name: 'Trong' })).toBeNull()
  expect(document.activeElement).toBe(innerOpener)
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(document.activeElement).toBe(opener)
})

it('groups the mobile sheet, renders numeric badges and shares the focus trap', () => {
  const close = vi.fn()
  render(<MobileMoreSheet items={[{ ...CLIENT_NAV[4], count: 3 }, { ...CLIENT_NAV[5], group: 'Tiện ích' }]} active="thuong-hieu" admin onClose={close} />)
  expect(screen.getByRole('heading', { name: 'Không gian làm việc' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: 'Tiện ích' })).toBeTruthy()
  const active = screen.getByRole('link', { name: 'Thương hiệu 3' })
  expect(active.getAttribute('aria-current')).toBe('page')
  expect(screen.getByRole('link', { name: 'Gói tháng' }).getAttribute('href')).toBe('#/app/tai-khoan/goi-thang')
  const last = screen.getByRole('link', { name: 'Bảo mật' }); last.focus()
  fireEvent.keyDown(last, { key: 'Tab' })
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Đóng' }))
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(close).toHaveBeenCalledOnce()
})
