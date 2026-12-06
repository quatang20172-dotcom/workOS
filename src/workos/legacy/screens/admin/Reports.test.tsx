import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { DB } from '../../store'
import { HubPage } from '../../ui'
const m = vi.hoisted(() => ({ store: vi.fn(), operations: vi.fn() }))
vi.mock('../../store', async importOriginal => ({ ...await importOriginal<typeof import('../../store')>(), useStore: m.store }))
vi.mock('@/workos/actions/operations', () => ({ getOperationsReport: m.operations }))
import Reports from './Reports'

beforeEach(() => {
  vi.clearAllMocks()
  m.store.mockReturnValue({ db: { orders: [], payments: [] } as unknown as DB })
  m.operations.mockResolvedValue({
    updatedAt: '2026-12-05T00:00:00Z', month: '2026-12', deliveredMonth: 0, deliveredToday: 0,
    creditBalanceVnd: null, backgroundToday: 0, running: 0, days: [], deliveries: [], unverifiedDeliveries: 0, unclassifiedRuns: 0,
    months: Array.from({ length: 12 }, (_, i) => ({ month: new Date(Date.UTC(2026, 11 - i, 1)).toISOString().slice(0, 7), delivered: 0, orders: 0, chat: 0, agent: 0 })),
  })
})
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals() })
it('keeps the service table and twelve-month operations without a duplicate bar or sales block', async () => {
  const { container } = render(<HubPage title="Tài chính" tabs={[{ slug: 'bao-cao', label: 'Báo cáo' }]} base="#/admin/tai-chinh" value="bao-cao"><Reports /></HubPage>)
  await screen.findByRole('heading', { name: 'Hiệu suất bàn giao theo tháng' })
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  expect(screen.getByRole('heading', { name: 'Theo dịch vụ' })).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Ngưỡng 1 tỷ/năm (HKD)' })).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Giá trị theo dịch vụ' })).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Agent bán hàng' })).not.toBeInTheDocument()
  expect(container.querySelector('[style*="width"]:not([style*="max-width"])')).toBeNull()
  expect(screen.getAllByRole('button').filter(button => /^2026-\d{2}$/.test(button.textContent ?? ''))).toHaveLength(12)
  const firstH3 = container.querySelector('h3')!
  expect([...container.querySelectorAll('h2, h3')].indexOf(firstH3)).toBeGreaterThan(0)
})
it('exports CSV from the service table with BOM and the selected period in the filename', async () => {
  const create = vi.fn().mockReturnValue('blob:report'), revoke = vi.fn()
  vi.stubGlobal('URL', { createObjectURL: create, revokeObjectURL: revoke })
  let filename = ''
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { filename = this.download })
  render(<Reports />)
  await screen.findByRole('heading', { name: 'Hiệu suất bàn giao theo tháng' })
  fireEvent.click(screen.getByRole('button', { name: '7 ngày' }))
  fireEvent.click(screen.getByRole('button', { name: 'Xuất CSV' }))
  expect(create).toHaveBeenCalledOnce()
  const blob = create.mock.calls[0][0] as Blob
  const content = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = reject
    reader.readAsText(blob)
  })
  // FileReader may consume the UTF-8 BOM; the first record must remain intact.
  expect(content.replace(/^\ufeff/, '')).toMatch(/^"Dịch vụ","Đơn","Hoàn tất"/)
  expect(content).toContain('\r\n')
  expect(filename).toBe('bao-cao-ai-studio-7-ngay.csv')
  await waitFor(() => expect(revoke).toHaveBeenCalledWith('blob:report'))
})

it('does not export a zero report when the snapshot failed', () => {
  const syncApp = vi.fn().mockResolvedValue(undefined)
  m.store.mockReturnValue({ appLoadError: 'Không tải được dữ liệu.', syncApp, db: { orders: [], payments: [] } })
  render(<Reports />)
  expect(screen.queryByRole('button', { name: 'Xuất CSV' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Thử tải lại' }))
  expect(syncApp).toHaveBeenCalledTimes(1)
})
