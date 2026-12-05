import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ update: vi.fn(), save: vi.fn(), store: vi.fn() }))
vi.mock('@/workos/actions/staff', () => ({ updateManagedSettings: m.update }))
vi.mock('../../store', async importOriginal => {
  const original = await importOriginal<typeof import('../../store')>()
  return { ...original, useStore: m.store }
})
import Settings from './Settings'
import { defaultSettings } from '../../store'
let settings = defaultSettings()
beforeEach(() => {
  vi.resetAllMocks()
  settings = defaultSettings()
  m.store.mockImplementation(() => ({ db: { settings }, saveSettings: m.save }))
  m.update.mockImplementation(async input => ({ ok: true, settings: input }))
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })
it('sends the existing settings payload with only the edited deposit changed', async () => {
  render(<Settings section="thanh-toan" />)
  expect(screen.getByRole('button', { name: 'Lưu cài đặt' })).toBeDisabled()
  expect(screen.getByText('Chưa có thay đổi để lưu.')).toBeInTheDocument()
  fireEvent.change(screen.getByRole('slider', { name: 'Tỷ lệ cọc' }), { target: { value: '60' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu cài đặt' }))
  await waitFor(() => expect(m.update).toHaveBeenCalledWith({ ...settings, depositPct: 60 }))
  expect(m.save).toHaveBeenCalledWith({ ...settings, depositPct: 60 })
})
it('requires confirmation before resetting and never saves automatically', () => {
  settings.depositPct = 80
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  render(<Settings section="thanh-toan" />)
  fireEvent.click(screen.getByRole('button', { name: 'Về mặc định' }))
  expect(screen.getByRole('slider', { name: 'Tỷ lệ cọc' })).toHaveValue('80')
  confirm.mockReturnValue(true)
  fireEvent.click(screen.getByRole('button', { name: 'Về mặc định' }))
  expect(screen.getByRole('slider', { name: 'Tỷ lệ cọc' })).toHaveValue('50')
  expect(m.update).not.toHaveBeenCalled()
})
it('keeps the draft when saving rejects and shows an actionable error', async () => {
  m.update.mockRejectedValue(new Error('Offline'))
  render(<Settings section="thanh-toan" />)
  fireEvent.change(screen.getByRole('slider', { name: 'Tỷ lệ cọc' }), { target: { value: '70' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu cài đặt' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Không lưu được cài đặt')
  expect(screen.getByRole('slider', { name: 'Tỷ lệ cọc' })).toHaveValue('70')
  expect(m.save).not.toHaveBeenCalled()
})
it('shows business support fields and no specification codes or duplicate menu', () => {
  const { container } = render(<Settings />)
  expect(screen.getByLabelText('Liên hệ hỗ trợ (Zalo/email)')).toBeVisible()
  expect(screen.getByLabelText('Mã số thuế')).toBeVisible()
  expect(container.textContent).not.toMatch(/D\d+ ·/)
  expect(screen.queryByText('Quản lý & kết nối')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Đăng xuất' })).toBeNull()
})
