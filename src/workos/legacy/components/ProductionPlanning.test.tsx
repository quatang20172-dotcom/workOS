import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ProductionPlanning } from '@/workos/lib/production-planning'

const m = vi.hoisted(() => ({ get: vi.fn(), assign: vi.fn(), save: vi.fn() }))
vi.mock('@/workos/actions/productionPlanning', () => ({
  getProductionPlanning: m.get, assignProductionOrder: m.assign, saveProductionSettings: m.save,
}))
import { ProductionAssignment, ProductionSettingsPanel, ProductionSummary, WorkloadPanel, useProductionPlanning } from './ProductionPlanning'

let data: ProductionPlanning
const Harness = () => <WorkloadPanel state={useProductionPlanning()} />
beforeEach(() => {
  vi.resetAllMocks()
  data = {
    settings: { defaultCapacity: 5, capacities: {}, serviceSizes: {}, startHour: 8, endHour: 17, workDays: [1, 2, 3, 4, 5] },
    staff: [{ id: 's', name: 'An', skills: ['logo'], count: 2, points: 6, capacity: 5, tight: 1, late: 1 }],
    services: [{ code: 'logo', name: 'Logo' }],
    orders: [{ code: 'AIS-1', reviewer: '', risk: 'late', remainingHours: 9, availableHours: 3, unassignedSince: '2026-12-01T00:00:00Z' }],
    suggestions: [
      { id: 's', name: 'An', skills: ['logo'], count: 1, points: 2, capacity: 5, tight: 0, late: 0, skilled: true, reason: 'Đúng kỹ năng dịch vụ · 2/5 điểm · Còn sức chứa' },
      { id: 'b', name: 'Bình', skills: [], count: 0, points: 0, capacity: 5, tight: 0, late: 0, skilled: false, reason: 'Chưa có kỹ năng dịch vụ · 0/5 điểm · Còn sức chứa' },
    ],
    canAssign: true, canConfigure: true,
  }
  m.get.mockImplementation(async () => data)
  m.assign.mockResolvedValue(undefined)
  m.save.mockResolvedValue(undefined)
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })
it('renders counts, points and explicit over-capacity warning', async () => {
  render(<Harness />)
  const table = await screen.findByRole('table')
  expect(within(table).getByText('An')).toBeInTheDocument()
  expect(within(table).getByText('6 / 5 · Quá tải')).toBeInTheDocument()
  expect(within(table).getAllByRole('columnheader')).toHaveLength(5)
})
it('shows a recoverable load error and empty specialist state', async () => {
  m.get.mockRejectedValueOnce(new Error('Offline'))
  render(<Harness />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được tải việc')
  data.staff = []
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
  expect(await screen.findByText('Chưa có chuyên viên hoạt động.')).toBeInTheDocument()
})
it('keeps the server suggestion order and reasons and refreshes after assignment', async () => {
  const onSaved = vi.fn().mockResolvedValue(true)
  render(<ProductionAssignment code="AIS-1" onSaved={onSaved} />)
  const select = await screen.findByRole('combobox', { name: 'Gợi ý người phụ trách' })
  expect(within(select).getAllByRole('option').map(o => o.textContent)).toEqual([
    'Chọn chuyên viên', 'An · Đúng kỹ năng dịch vụ · 2/5 điểm · Còn sức chứa', 'Bình · Chưa có kỹ năng dịch vụ · 0/5 điểm · Còn sức chứa',
  ])
  expect(screen.getByRole('button', { name: 'Phân công' })).toBeDisabled()
  expect(screen.getByText('Nguy cơ trễ')).toBeInTheDocument()
  fireEvent.change(select, { target: { value: 's' } })
  fireEvent.click(screen.getByRole('button', { name: 'Phân công' }))
  await waitFor(() => expect(m.assign).toHaveBeenCalledWith('AIS-1', 's'))
  expect(await screen.findByText('Đã phân công chuyên viên.')).toBeInTheDocument()
  expect(onSaved).toHaveBeenCalledOnce()
})
it('does not offer assignment to read-only staff and shows mutation failures', async () => {
  data.canAssign = false
  const { unmount } = render(<ProductionAssignment code="AIS-1" onSaved={async () => {}} />)
  await screen.findByText('Nguy cơ trễ')
  expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
  unmount()
  data.canAssign = true
  m.assign.mockRejectedValueOnce(new Error('Việc không còn nhận phân công.'))
  render(<ProductionAssignment code="AIS-1" onSaved={async () => {}} />)
  fireEvent.change(await screen.findByRole('combobox'), { target: { value: 's' } })
  fireEvent.click(screen.getByRole('button', { name: 'Phân công' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('không còn nhận phân công')
})
it('saves per-person capacities, work hours and service sizes through the dedicated action', async () => {
  render(<ProductionSettingsPanel />)
  fireEvent.change(await screen.findByLabelText('Sức chứa mặc định'), { target: { value: '7' } })
  fireEvent.change(screen.getByLabelText('Sức chứa An'), { target: { value: '8' } })
  fireEvent.change(screen.getByLabelText('Giờ bắt đầu sản xuất'), { target: { value: '9' } })
  fireEvent.change(screen.getByLabelText('Cỡ việc Logo'), { target: { value: 'L' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu hình tải việc' }))
  await waitFor(() => expect(m.save).toHaveBeenCalledWith({
    ...data.settings, defaultCapacity: 7, capacities: { s: 8 }, startHour: 9, serviceSizes: { logo: 'L' },
  }))
  expect(await screen.findByText('Đã lưu cấu hình tải việc.')).toBeInTheDocument()
})
it('preserves configuration draft after save rejection', async () => {
  m.save.mockRejectedValueOnce(new Error('Giờ làm việc chưa hợp lệ.'))
  render(<ProductionSettingsPanel />)
  fireEvent.change(await screen.findByLabelText('Giờ bắt đầu sản xuất'), { target: { value: '20' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu hình tải việc' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('chưa hợp lệ')
  expect(screen.getByLabelText('Giờ bắt đầu sản xuất')).toHaveValue(20)
})
it('shows the SLA summary and links to the risky order', async () => {
  render(<ProductionSummary />)
  expect(await screen.findByText('Ổn: 0 · Sát hạn: 0 · Trễ: 1')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /AIS-1/ })).toHaveAttribute('href', '#/admin/viec/AIS-1')
})
it('cleans up focus polling and ignores a late response after unmount', async () => {
  let resolve: (value: ProductionPlanning) => void = () => {}
  m.get.mockReturnValueOnce(new Promise<ProductionPlanning>(done => { resolve = done }))
  const { unmount } = render(<Harness />)
  expect(screen.getByRole('status')).toHaveTextContent('Đang tải')
  unmount()
  resolve(data)
  fireEvent.focus(window)
  expect(m.get).toHaveBeenCalledTimes(1)
})
