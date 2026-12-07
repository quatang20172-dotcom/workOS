import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReactNode } from 'react'
import { BillingPanel } from '@/workos/legacy/components/BillingPanel'
import Payment from '@/workos/legacy/screens/client/Payment'
import Finance from '@/workos/legacy/screens/admin/Finance'

const mocks = vi.hoisted(() => ({
  issue: vi.fn(), paid: vi.fn(), close: vi.fn(), deposit: vi.fn(), settle: vi.fn(),
  sync: vi.fn(), markPaid: vi.fn(), track: vi.fn(),
}))
vi.mock('@/workos/actions/billing', () => ({
  previewSalesBilling: vi.fn(async () => [{ workspace: 'private-shop', shopName: 'Private shop', conversations: 2, leads: 1, total: 250000, invoiced: false }]),
  listSalesInvoices: vi.fn(async () => [{ id: 'private-invoice', shopName: 'Private shop', period: '2026-10', total: 250000, status: 'issued', reference: '', monthly: 250000, conversations: 2, includedConversations: 10, extraConversations: 0, extraAmount: 0, leads: 1, leadAmount: 0 }]),
  listAgentCreditClosings: vi.fn(async () => []),
  issueSalesInvoice: mocks.issue, markSalesInvoicePaid: mocks.paid, closeAgentCreditPeriod: mocks.close,
}))
vi.mock('@/workos/actions/payment', () => ({ payManagedDepositWithCredit: mocks.deposit, payManagedFinalWithCredit: vi.fn(), renewManagedPayment: vi.fn(), settleManagedPayment: mocks.settle }))
vi.mock('@/workos/legacy/router', () => ({ navigate: vi.fn() }))
vi.mock('@/workos/legacy/components/ModuleWorkspace', () => ({ moduleField: '' }))
vi.mock('@/workos/legacy/components/AgentCostReport', () => ({ AgentCostReport: () => null }))
vi.mock('@/workos/legacy/store', () => {
  const payment = { id: 'private-payment', kind: 'deposit', status: 'pending', method: 'qr', amount: 500000, customer: 'private-customer', orderCode: 'private-order', ref: 'PRIVATE-REF', expiresAt: Date.now() + 600000 }
  const db = { payments: [payment], orders: [{ code: 'private-order', service: 'logo', status: 'awaiting_deposit' }], credit: 500000, customers: [], settings: { gateway: 'payOS', modelBudgetPct: 12 } }
  return { useMine: () => db, useStore: () => ({ db, syncApp: mocks.sync, markPaid: mocks.markPaid }), canStaff: () => true, customerName: () => 'Private customer' }
})
vi.mock('@/workos/legacy/ui', () => ({
  Btn: ({ children, onClick, disabled }: { children: ReactNode; onClick?: () => void; disabled?: boolean }) => <button onClick={onClick} disabled={disabled}>{children}</button>,
  Page: ({ children }: { children: ReactNode }) => <div>{children}</div>, PageHead: () => null, Empty: () => null, Icon: () => null, StatRow: () => null,
  vnd: (n: number) => String(n), day: () => '', when: () => '',
  ConfirmDialog: ({ title, children, confirmLabel, acknowledge, onConfirm, onClose }: { title: ReactNode; children?: ReactNode; confirmLabel: string; acknowledge?: string; onConfirm: () => void; onClose: () => void }) =>
    <div role="dialog" aria-label={String(title)}>{children}{acknowledge && <label><input type="checkbox" />{acknowledge}</label>}<button onClick={onClose}>Hủy</button><button onClick={onConfirm}>{confirmLabel}</button></div>,
}))

beforeEach(() => {
  vi.clearAllMocks()
  window.__lovableEvents = { track: mocks.track }
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  mocks.sync.mockResolvedValue(undefined)
  mocks.deposit.mockResolvedValue({ ok: true })
  mocks.settle.mockResolvedValue({ ok: true })
  mocks.issue.mockResolvedValue({ period: '2026-10', total: 250000 })
  mocks.paid.mockResolvedValue({ ok: true })
  mocks.close.mockResolvedValue({ period: '2026-10', runs: 3, tokens: 1500, estimatedCredits: 0.2, confirmedCredits: 0.1, unknownRuns: 1 })
})
afterEach(() => { cleanup(); delete window.__lovableEvents })

/** Month close is irreversible: open the confirmation, acknowledge the consequence, confirm. */
function confirmMonthClose() {
  fireEvent.click(screen.getByRole('button', { name: /^Chốt tháng/ }))
  const dialog = screen.getByRole('dialog')
  fireEvent.click(within(dialog).getByRole('checkbox'))
  fireEvent.click(within(dialog).getByRole('button', { name: /^Chốt tháng/ }))
}

describe('workflow success analytics', () => {
  it('records a successful credit deposit, without payment or customer identifiers', async () => {
    render(<Payment id="private-payment" />)
    fireEvent.click(screen.getByRole('button', { name: 'Trả bằng credit' }))
    await waitFor(() => expect(mocks.track).toHaveBeenCalledExactlyOnceWith('project.quote_deposit_paid', { payment_method: 'credit', amount_vnd: 500000 }))
  })
  it('does not record a rejected deposit', async () => {
    mocks.deposit.mockResolvedValue({ ok: false, error: 'Insufficient credit' })
    render(<Payment id="private-payment" />)
    fireEvent.click(screen.getByRole('button', { name: 'Trả bằng credit' }))
    await screen.findByRole('alert')
    expect(mocks.track).not.toHaveBeenCalled()
  })
  it('records a bank-transfer deposit only after finance confirms it', async () => {
    render(<Finance view="transactions" />)
    fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã nhận' }))
    await waitFor(() => expect(mocks.track).toHaveBeenCalledExactlyOnceWith('project.quote_deposit_paid', { payment_method: 'bank_transfer', amount_vnd: 500000 }))
  })
  it('records invoice issuance using the saved amount and period', async () => {
    render(<BillingPanel canManage />)
    fireEvent.click(await screen.findByRole('button', { name: 'Lập hóa đơn' }))
    await waitFor(() => expect(mocks.track).toHaveBeenCalledExactlyOnceWith('project.monthly_invoice_issued', { period: '2026-10', amount_vnd: 250000 }))
  })
  it('records invoice payment without the receipt reference', async () => {
    render(<BillingPanel canManage />)
    fireEvent.change(await screen.findByRole('textbox', { name: 'Mã chứng từ' }), { target: { value: 'PRIVATE-RECEIPT' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ghi nhận đã thu' }))
    await waitFor(() => expect(mocks.track).toHaveBeenCalledExactlyOnceWith('project.monthly_invoice_paid', { period: '2026-10', amount_vnd: 250000, payment_method: 'bank_transfer' }))
  })
  it('records closing with separate estimated and confirmed credit totals', async () => {
    render(<BillingPanel canManage />)
    await screen.findByRole('button', { name: 'Lập hóa đơn' })
    confirmMonthClose()
    await waitFor(() => expect(mocks.track).toHaveBeenCalledExactlyOnceWith('project.agent_credit_closed', { period: '2026-10', runs: 3, estimated_credits: 0.2, confirmed_credits: 0.1, unknown_runs: 1 }))
  })
  it.each(['issue', 'paid', 'close'] as const)('does not record a failed %s action', async action => {
    mocks[action].mockRejectedValue(new Error('Rejected'))
    render(<BillingPanel canManage />)
    await screen.findByRole('button', { name: 'Lập hóa đơn' })
    if (action === 'paid') fireEvent.change(screen.getByRole('textbox', { name: 'Mã chứng từ' }), { target: { value: 'PRIVATE-RECEIPT' } })
    if (action === 'close') confirmMonthClose()
    else fireEvent.click(screen.getByRole('button', { name: action === 'issue' ? 'Lập hóa đơn' : 'Ghi nhận đã thu' }))
    await screen.findByRole('alert')
    expect(mocks.track).not.toHaveBeenCalled()
  })
  it('payments still work when the analytics runtime is absent', async () => {
    delete window.__lovableEvents
    render(<Payment id="private-payment" />)
    fireEvent.click(screen.getByRole('button', { name: 'Trả bằng credit' }))
    await waitFor(() => expect(mocks.sync).toHaveBeenCalledOnce())
    expect(mocks.track).not.toHaveBeenCalled()
  })
})