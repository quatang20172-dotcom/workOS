import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { DB, Quote } from '../../store'
import type { StaffPermission } from '@/workos/lib/staffPermissions'

const m = vi.hoisted(() => ({ store: vi.fn(), navigate: vi.fn(), sync: vi.fn(), manual: vi.fn(), cancel: vi.fn(), send: vi.fn() }))
vi.mock('../../store', async importOriginal => ({ ...await importOriginal<typeof import('../../store')>(), useStore: m.store }))
vi.mock('../../router', () => ({ navigate: m.navigate }))
vi.mock('@/workos/actions/payment', () => ({ confirmManualDeposit: m.manual }))
vi.mock('@/workos/actions/commerce', () => ({ cancelStaffQuote: m.cancel }))
vi.mock('@/workos/actions/conversation', () => ({ persistStaffMessage: m.send }))
vi.mock('../../components/BriefFields', () => ({ BriefSummary: ({ fallback }: { fallback: string }) => <p className="whitespace-pre-wrap">{fallback}</p> }))
import AdminQuotes from './AdminQuotes'

let db: DB
const quote = (code: string, over: Partial<Quote> = {}): Quote => ({
  code, customer: 'c1', service: 'logo', brand: 'Hark Test', style: 'Dòng 1\nDòng 2', options: [], rush: false,
  price: { items: [{ label: 'Logo tối giản', quantity: 1, unitPrice: 990_000, amount: 990_000 }], subtotal: 990_000, discount: 0, total: 990_000, depositPct: 50, depositAmount: 495_000 },
  includedRevisions: 3, status: 'sent', createdAt: Date.now() - 60_000, expiresAt: Date.now() + 3600_000, ...over,
} as Quote)
const allow = (...p: StaffPermission[]) => { db.staff[0].permissions = p }

beforeEach(() => {
  vi.resetAllMocks()
  db = {
    session: { admin: true, staff: 'manager', member: 'staff' },
    staff: [{ id: 'staff', role: 'manager', permissions: ['work.read'] }],
    customers: [{ id: 'c1', name: 'Hark Test', contact: 'Khách Thử E2E', email: 'e2e-test-1205c@example.com', createdAt: 0 }],
    quotes: [quote('BG-C97FF07F'), quote('BG-OLD', { status: 'rejected', createdAt: 1, rejectReason: 'Studio hủy: trùng' })],
    orders: [], payments: [],
  } as unknown as DB
  m.store.mockImplementation(() => ({ db, syncApp: m.sync }))
  m.sync.mockResolvedValue(true)
})
afterEach(cleanup)

it('lists quotes with status, deposit and a search that finds the quote code', () => {
  render(<AdminQuotes />)
  const row = screen.getByRole('link', { name: 'BG-C97FF07F' }).closest('tr')!
  expect(row).toHaveTextContent('Đang chờ')
  expect(row).toHaveTextContent('495.000đ')
  expect(screen.getByRole('link', { name: 'BG-C97FF07F' })).toHaveAttribute('href', '#/admin/bao-gia/BG-C97FF07F')
  fireEvent.change(screen.getByRole('searchbox', { name: 'Tìm báo giá' }), { target: { value: 'bgc97' } })
  expect(screen.getAllByRole('row')).toHaveLength(2)
  fireEvent.click(screen.getByRole('button', { name: /Đã từ chối/ }))
  expect(screen.getByText('Không có báo giá khớp bộ lọc.')).toBeInTheDocument()
})

it('shows the quote detail read-only for viewers and gates actions by permission', () => {
  render(<AdminQuotes selected="BG-C97FF07F" />)
  expect(screen.getByRole('heading', { name: 'Báo giá BG-C97FF07F' })).toBeInTheDocument()
  expect(screen.getByText(/Dòng 1/)).toHaveClass('whitespace-pre-wrap')
  expect(screen.getByRole('link', { name: 'Hark Test' })).toHaveAttribute('href', '#/admin/khach-hang/c1/don-bao-gia')
  expect(screen.getByRole('link', { name: 'Mở hội thoại với khách' })).toHaveAttribute('href', '#/admin/hop-thu/hoi-thoai/c1')
  expect(screen.getByText('Bạn chỉ có quyền xem báo giá.')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Xác nhận đã nhận cọc thủ công' })).not.toBeInTheDocument()
})

it('confirms a manual deposit with reference and reason, then opens the new order', async () => {
  allow('work.read', 'work.manage', 'finance.manage', 'conversations.manage')
  m.manual.mockResolvedValue({ ok: true, orderCode: 'AIS-NEW' })
  render(<AdminQuotes selected="BG-C97FF07F" />)
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã nhận cọc thủ công' }))
  const dialog = screen.getByRole('dialog')
  const submit = within(dialog).getByRole('button', { name: 'Xác nhận đã nhận cọc (thủ công)' })
  expect(submit).toBeDisabled()
  fireEvent.change(within(dialog).getByLabelText('Mã tham chiếu'), { target: { value: 'KIEM-THU-0512' } })
  fireEvent.change(within(dialog).getByLabelText('Lý do xác nhận thủ công'), { target: { value: 'Kiểm thử luồng E2E' } })
  fireEvent.click(within(dialog).getByRole('checkbox'))
  fireEvent.click(submit)
  await waitFor(() => expect(m.navigate).toHaveBeenCalledWith('/admin/viec/AIS-NEW'))
  expect(m.manual).toHaveBeenCalledWith({ quoteCode: 'BG-C97FF07F', orderCode: undefined, reference: 'KIEM-THU-0512', reason: 'Kiểm thử luồng E2E' })
})

it('cancels a pending quote with a reason and resends it into the conversation', async () => {
  allow('work.read', 'work.manage', 'conversations.manage')
  m.cancel.mockResolvedValue({ ok: true })
  m.send.mockResolvedValue({ ok: true })
  render(<AdminQuotes selected="BG-C97FF07F" />)
  fireEvent.click(screen.getByRole('button', { name: 'Gửi lại vào hội thoại' }))
  await screen.findByText('Đã gửi lại báo giá vào hội thoại của khách.')
  expect(m.send).toHaveBeenCalledWith('c1', expect.stringContaining('BG-C97FF07F'), 'BG-C97FF07F')
  fireEvent.click(screen.getByRole('button', { name: 'Hủy báo giá' }))
  fireEvent.change(screen.getByLabelText('Lý do hủy báo giá'), { target: { value: 'Khách đổi yêu cầu' } })
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Hủy báo giá' }))
  await waitFor(() => expect(m.cancel).toHaveBeenCalledWith('BG-C97FF07F', 'Khách đổi yêu cầu'))
})
