import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { sectionValues, settingsSections, type SettingsSection } from '@/workos/lib/admin-settings'
const m = vi.hoisted(() => ({ get: vi.fn(), update: vi.fn(), save: vi.fn() }))
vi.mock('@/workos/actions/adminSettings', () => ({ getAdminSettings: m.get, saveAdminSettings: m.update, checkPaymentSettings: vi.fn() }))
vi.mock('../../store', () => ({ useStore: () => ({ saveSettings: m.save }) }))
vi.mock('../../components/ProductionPlanning', () => ({ ProductionSettingsPanel: () => null }))
import Settings from './Settings'
const snapshot = () => ({
  sections: Object.fromEntries((Object.keys(settingsSections) as SettingsSection[]).map(key => [key, sectionValues(key, {})])),
  audit: [], configured: { payOS: false, SePay: false },
})
let settings = snapshot()
beforeEach(() => {
  vi.resetAllMocks()
  settings = snapshot()
  m.get.mockImplementation(async () => settings)
  m.update.mockImplementation(async ({ section, values }) => ({ ...settings, sections: { ...settings.sections, [section]: values } }))
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })
it('sends the existing section payload with only the edited deposit changed', async () => {
  render(<Settings section="bao-gia" />)
  const deposit = await screen.findByRole('spinbutton', { name: 'Tỷ lệ cọc (%)' })
  expect(screen.getByRole('button', { name: 'Lưu mục này' })).toBeDisabled()
  expect(screen.getByText('Chưa có thay đổi')).toBeInTheDocument()
  fireEvent.change(deposit, { target: { value: '60' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu mục này' }))
  const values = { ...settings.sections['bao-gia'], depositPct: 60 }
  await waitFor(() => expect(m.update).toHaveBeenCalledExactlyOnceWith({ section: 'bao-gia', values, expected: settings.sections['bao-gia'] }))
  expect(m.save).toHaveBeenCalledWith(values)
  await screen.findByText(/Đã lưu lúc/)
  expect(screen.getByRole('button', { name: 'Lưu mục này' })).toBeDisabled()
})
it('requires confirmation before resetting and never saves automatically', async () => {
  settings.sections['bao-gia'].depositPct = 80
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  render(<Settings section="bao-gia" />)
  const deposit = await screen.findByRole('spinbutton', { name: 'Tỷ lệ cọc (%)' })
  fireEvent.click(screen.getByRole('button', { name: 'Khôi phục mặc định' }))
  expect(confirm).toHaveBeenCalledOnce()
  expect(deposit).toHaveValue(80)
  confirm.mockReturnValue(true)
  fireEvent.click(screen.getByRole('button', { name: 'Khôi phục mặc định' }))
  expect(deposit).toHaveValue(50)
  expect(screen.getByText('Có thay đổi chưa lưu')).toBeInTheDocument()
  expect(m.update).not.toHaveBeenCalled()
  expect(m.save).not.toHaveBeenCalled()
})
it('keeps the draft when saving rejects and shows an actionable error', async () => {
  m.update.mockRejectedValue(new Error('Không lưu được cài đặt: mất kết nối'))
  render(<Settings section="bao-gia" />)
  const deposit = await screen.findByRole('spinbutton', { name: 'Tỷ lệ cọc (%)' })
  fireEvent.change(deposit, { target: { value: '70' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu mục này' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Không lưu được cài đặt')
  expect(deposit).toHaveValue(70)
  expect(screen.getByRole('button', { name: 'Lưu mục này' })).toBeEnabled()
  expect(m.save).not.toHaveBeenCalled()
  // Retrying the save must submit the retained draft, without reloading it away.
  m.update.mockResolvedValueOnce({ ...settings, sections: { ...settings.sections, 'bao-gia': { ...settings.sections['bao-gia'], depositPct: 70 } } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu mục này' }))
  await screen.findByText(/Đã lưu lúc/)
  expect(m.update).toHaveBeenCalledTimes(2)
  expect(m.update).toHaveBeenLastCalledWith({ section: 'bao-gia', values: { ...settings.sections['bao-gia'], depositPct: 70 }, expected: settings.sections['bao-gia'] })
})
it('shows business support fields and no specification codes or duplicate menu', async () => {
  const { container, rerender } = render(<Settings section="doanh-nghiep" />)
  expect(await screen.findByLabelText('Liên hệ hỗ trợ')).toBeVisible()
  expect(screen.getByLabelText('Giờ làm việc')).toBeVisible()
  expect(container.textContent).not.toMatch(/D\d+ ·/)
  expect(screen.queryByText('Quản lý & kết nối')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Đăng xuất' })).toBeNull()
  rerender(<Settings section="hoa-don" />)
  expect(await screen.findByLabelText('Mã số thuế')).toBeVisible()
  expect(screen.getByLabelText('Tên trên hóa đơn')).toBeVisible()
  expect(container.textContent).not.toMatch(/D\d+ ·/)
  expect(screen.queryByText('Quản lý & kết nối')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Đăng xuất' })).toBeNull()
})

it('describes the deposit field with its validation error', async () => {
  render(<Settings section="bao-gia" />)
  const deposit = await screen.findByRole('spinbutton', { name: 'Tỷ lệ cọc (%)' })
  fireEvent.change(deposit, { target: { value: '10' } })
  expect(deposit).toHaveAttribute('aria-invalid', 'true')
  expect(deposit).toHaveAccessibleDescription(/Giá trị chưa hợp lệ/)
  expect(screen.getByRole('button', { name: 'Lưu mục này' })).toBeDisabled()
})
