import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { settingsSections, sectionValues, type SettingsSection } from '@/workos/lib/admin-settings'
const m = vi.hoisted(() => ({ get: vi.fn(), save: vi.fn(), check: vi.fn() }))
vi.mock('@/workos/actions/adminSettings', () => ({ getAdminSettings: m.get, saveAdminSettings: m.save, checkPaymentSettings: m.check }))
vi.mock('../../store', () => ({ useStore: () => ({ saveSettings: vi.fn() }) }))
vi.mock('../../components/ProductionPlanning', () => ({ ProductionSettingsPanel: () => null }))
import Settings from './Settings'
const snapshot = () => ({ sections: Object.fromEntries((Object.keys(settingsSections) as SettingsSection[]).map(key => [key, sectionValues(key, {})])), audit: [], configured: { payOS: false, SePay: false } })
beforeEach(() => {
  vi.clearAllMocks(); m.get.mockResolvedValue(snapshot())
  m.save.mockImplementation(async ({ section, values }) => { const data = snapshot(); data.sections[section] = values; return data })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })
it('shows inline validation, saves one section, then reports saved time', async () => {
  render(<Settings section="bao-gia" />)
  const deposit = await screen.findByLabelText('Tỷ lệ cọc (%)')
  fireEvent.change(deposit, { target: { value: '101' } })
  expect(screen.getByRole('button', { name: 'Lưu mục này' })).toBeDisabled()
  expect(screen.getByRole('alert')).toHaveTextContent('chưa hợp lệ')
  fireEvent.change(deposit, { target: { value: '60' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu mục này' }))
  await waitFor(() => expect(m.save).toHaveBeenCalledWith({ section: 'bao-gia', values: { ...sectionValues('bao-gia', {}), depositPct: 60 }, expected: sectionValues('bao-gia', {}) }))
  await screen.findByText(/Đã lưu lúc/)
  expect(screen.getByRole('button', { name: 'Lưu mục này' })).toBeDisabled()
})
it('restores only the current section draft and never auto-saves', async () => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  const data = snapshot(); data.sections['hoa-don'] = { businessName: 'Custom', taxId: '' }; m.get.mockResolvedValue(data)
  render(<Settings section="hoa-don" />)
  await screen.findByDisplayValue('Custom')
  fireEvent.click(screen.getByRole('button', { name: 'Khôi phục mặc định' }))
  expect(screen.getByLabelText('Tên trên hóa đơn')).toHaveValue('HKD AI Studio')
  expect(m.save).not.toHaveBeenCalled()
})
it('keeps draft after a failed save', async () => {
  m.save.mockRejectedValue(new Error('Lưu thất bại'))
  render(<Settings section="hoa-don" />)
  fireEvent.change(await screen.findByLabelText('Tên trên hóa đơn'), { target: { value: 'Studio New' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu mục này' }))
  await screen.findByText('Lưu thất bại')
  expect(screen.getByLabelText('Tên trên hóa đơn')).toHaveValue('Studio New')
})

it('keeps bank details editable but hides the selector without gateway keys', async () => {
  render(<Settings section="thanh-toan" />)
  await screen.findByLabelText('Số tài khoản')
  expect(screen.queryByLabelText('Cổng thanh toán')).toBeNull()
  expect(screen.getByText(/Chuyển khoản đang ẩn với khách/)).toBeVisible()
})
