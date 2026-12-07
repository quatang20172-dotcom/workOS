import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { StaffPermission } from '@/workos/lib/staffPermissions'
import type { DB } from '../../store'
import { ADMIN_NAV, menuFor } from '../../nav'
import { HubPage } from '../../ui'

const m = vi.hoisted(() => ({
  store: vi.fn(), settle: vi.fn(), markPaid: vi.fn(), receipt: vi.fn(), costs: vi.fn(),
  preview: vi.fn(), invoices: vi.fn(), closings: vi.fn(), close: vi.fn(), issue: vi.fn(), paid: vi.fn(),
}))
vi.mock('../../store', async importOriginal => ({ ...await importOriginal<typeof import('../../store')>(), useStore: m.store }))
vi.mock('@/workos/actions/payment', () => ({ settleManagedPayment: m.settle }))
vi.mock('../../lib/receipt', () => ({ printOrderReceipt: m.receipt }))
vi.mock('@/workos/actions/workforce', () => ({ getAgentCostReport: m.costs }))
vi.mock('@/workos/actions/billing', () => ({ previewSalesBilling: m.preview, listSalesInvoices: m.invoices, listAgentCreditClosings: m.closings, closeAgentCreditPeriod: m.close, issueSalesInvoice: m.issue, markSalesInvoicePaid: m.paid }))
import Finance from './Finance'

function fixture(permissions: StaffPermission[] = ['finance.read']): DB {
  return {
    session: { admin: true, member: 'staff', staff: 'manager' },
    staff: [{ id: 'staff', role: 'manager', permissions }],
    me: '', sales: [], orders: [], customers: [{ id: 'customer', name: 'Khách' }], settings: { gateway: 'payOS' },
    payments: [
      { id: 'p1', ref: 'TT-PENDING', customer: 'customer', kind: 'deposit', method: 'qr', status: 'pending', amount: 100000, createdAt: Date.now(), expiresAt: Date.now() + 60000 },
      { id: 'p2', ref: 'TT-PAID', orderCode: 'AIS-1', customer: 'customer', kind: 'final', method: 'qr', status: 'paid', amount: 200000, createdAt: Date.now() - 1000, paidAt: Date.now() - 1000, expiresAt: Date.now() },
    ],
  } as unknown as DB
}
beforeEach(() => {
  vi.clearAllMocks()
  m.store.mockReturnValue({ db: fixture(), markPaid: m.markPaid })
  m.preview.mockResolvedValue([{ workspace: 'shop', shopName: 'Shop', total: 100000, conversations: 1, leads: 0, invoiced: false }])
  m.invoices.mockResolvedValue([{ id: 'invoice', period: '2026-11', shopName: 'Shop', total: 100000, monthly: 100000, conversations: 1, includedConversations: 1, extraConversations: 0, extraAmount: 0, leads: 0, leadAmount: 0, status: 'issued' }])
  m.closings.mockResolvedValue([])
  m.costs.mockResolvedValue({ groups: [], apiGroups: [], runs: [], moneyMessage: 'Chưa xác nhận từ chứng từ.' })
  m.settle.mockResolvedValue({ ok: true })
  m.receipt.mockResolvedValue(undefined)
  m.close.mockResolvedValue({ period: '2026-11', runs: 1, estimatedCredits: 1, confirmedCredits: 0, unknownRuns: 0 })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('exposes the canonical tabs while filtering reports.read independently', () => {
  const tabs = ADMIN_NAV.find(n => n.id === 'tai-chinh')!.tabs
  expect(tabs.map(t => t.slug)).toEqual(['tong-quan', 'giao-dich', 'chi-phi-ai', 'bao-cao', 'chat-luong'])
  expect(menuFor(fixture()).find(n => n.id === 'tai-chinh')!.tabs.map(t => t.slug)).toEqual(['tong-quan', 'giao-dich', 'chi-phi-ai'])
  expect(menuFor(fixture(['reports.read'])).find(n => n.id === 'tai-chinh')!.tabs.map(t => t.slug)).toEqual(['bao-cao', 'chat-luong'])
})
it('renders one hub H1, four stats and sparse daily chart labels without mounting billing', () => {
  const tabs = ADMIN_NAV.find(n => n.id === 'tai-chinh')!.tabs
  const { container } = render(<HubPage title="Tài chính" tabs={tabs} base="#/admin/tai-chinh" value="tong-quan"><Finance /></HubPage>)
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  expect(container.querySelectorAll('dt')).toHaveLength(4)
  expect(screen.getByText('Chi phí AI', { selector: 'dt' })).toBeInTheDocument()
  expect(screen.getByText('Chưa xác nhận')).toBeInTheDocument()
  const chart = screen.getByRole('img', { name: /Biểu đồ tiền đã thu VietQR/ })
  expect(chart.querySelectorAll('[title]')).toHaveLength(30)
  expect(chart.lastElementChild?.children).toHaveLength(6)
  fireEvent.click(screen.getByRole('button', { name: '90 ngày' }))
  expect(chart.querySelectorAll('[title]')).toHaveLength(90)
  expect(chart.lastElementChild?.children).toHaveLength(7)
  expect(m.preview).not.toHaveBeenCalled()
  expect(m.costs).not.toHaveBeenCalled()
})
it('filters all payments by status and reference without granting read-only staff reconciliation', () => {
  render(<Finance view="transactions" />)
  expect(screen.queryByRole('button', { name: 'Xác nhận đã nhận' })).not.toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Trạng thái'), { target: { value: 'paid' } })
  expect(screen.getByText('TT-PAID')).toBeInTheDocument()
  expect(screen.queryByText('TT-PENDING')).not.toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Tìm mã giao dịch hoặc đơn hàng'), { target: { value: 'missing' } })
  expect(screen.getByText('Không có giao dịch phù hợp.')).toBeInTheDocument()
  expect(m.settle).not.toHaveBeenCalled()
})
it('preserves reconciliation and order receipt actions for authorized staff', async () => {
  m.store.mockReturnValue({ db: fixture(['finance.read', 'finance.manage']), markPaid: m.markPaid })
  render(<Finance view="transactions" />)
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã nhận' }))
  await waitFor(() => expect(m.markPaid).toHaveBeenCalledWith('p1'))
  expect(m.settle).toHaveBeenCalledWith('p1')
  fireEvent.click(screen.getByRole('button', { name: 'Biên nhận' }))
  expect(m.receipt).toHaveBeenCalledWith('AIS-1')
})
it('shows settlement failure without marking the payment paid', async () => {
  m.store.mockReturnValue({ db: fixture(['finance.read', 'finance.manage']), markPaid: m.markPaid })
  m.settle.mockRejectedValueOnce(new Error('Không đối soát được'))
  render(<Finance view="transactions" />)
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã nhận' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Không đối soát được')
  expect(m.markPaid).not.toHaveBeenCalled()
})
it('loads cost and billing reports without exposing any mutation to finance.read', async () => {
  render(<Finance view="costs" />)
  await screen.findByText('Shop', { selector: 'b' })
  await screen.findByText('Chưa xác nhận từ chứng từ.')
  expect(screen.queryByRole('button', { name: /Chốt tháng/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Lập hóa đơn' })).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Ghi nhận đã thu' })).not.toBeInTheDocument()
  expect(m.close).not.toHaveBeenCalled()
})
it('requires confirmation before freezing a monthly agent closing', async () => {
  m.store.mockReturnValue({ db: fixture(['finance.read', 'finance.manage']), markPaid: m.markPaid })
  render(<Finance view="costs" />)
  await screen.findByRole('button', { name: 'Lập hóa đơn' })
  fireEvent.click(screen.getByRole('button', { name: /Chốt tháng/ }))
  let dialog = screen.getByRole('dialog')
  const confirmButton = () => within(dialog).getByRole('button', { name: /^Chốt tháng/ })
  expect(confirmButton()).toBeDisabled()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(m.close).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: /Chốt tháng/ }))
  dialog = screen.getByRole('dialog')
  fireEvent.click(within(dialog).getByRole('checkbox'))
  fireEvent.click(confirmButton())
  await waitFor(() => expect(m.close).toHaveBeenCalledOnce())
})
