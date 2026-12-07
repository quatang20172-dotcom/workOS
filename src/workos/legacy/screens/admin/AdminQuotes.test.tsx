import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { DB, Quote, Order, Payment } from '../../store'
import type { StaffPermission } from '@/workos/lib/staffPermissions'

const m = vi.hoisted(() => ({ store: vi.fn(), navigate: vi.fn(), sync: vi.fn(), manual: vi.fn(), cancel: vi.fn(), send: vi.fn(), toast: vi.fn() }))
vi.mock('../../store', async importOriginal => ({ ...await importOriginal<typeof import('../../store')>(), useStore: m.store }))
vi.mock('sonner', () => ({ toast: { success: m.toast, warning: vi.fn() } }))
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


it('shows the settled manual receipt, staff, time and exact journal link after reload', () => {
  db.quotes[0] = { ...db.quotes[0], status: 'accepted', orderCode: 'AIS-1' }
  db.orders = [{ code: 'AIS-1', quoteCode: 'BG-C97FF07F', status: 'active', job: 'queued', paid: 495000, events: [{ id: 'manual-deposit-p1', t: 1796457600000, text: 'Mã tham chiếu: FT123 · Người xác nhận: Long', internal: true }] } as unknown as Order]
  db.payments = [{ id: 'p1', orderCode: 'AIS-1', kind: 'deposit', status: 'paid', ref: 'THU-CONG-AIS-1-X', amount: 495000, paidAt: 1796457600000 } as unknown as Payment]
  render(<AdminQuotes selected="BG-C97FF07F" />)
  const receipt = screen.getByRole('region', { name: 'Cọc thủ công đã nhận' })
  expect(receipt).toHaveTextContent('Đã nhận cọc · 495.000đ')
  expect(receipt).toHaveTextContent('THU-CONG-AIS-1-X')
  expect(receipt).toHaveTextContent('Người xác nhận: Long')
  expect(receipt.querySelector('time')?.textContent).toBeTruthy()
  expect(within(receipt).getByRole('link')).toHaveAttribute('href', '#/admin/viec/AIS-1?tab=nhat-ky&event=manual-deposit-p1')
  expect(screen.queryByRole('button', { name: 'Xác nhận đã nhận cọc thủ công' })).toBeNull()
})

it('does not repeat equal customer and brand names in the quote list', () => {
  render(<AdminQuotes />)
  const row = screen.getByRole('link', { name: 'BG-C97FF07F' }).closest('tr')!
  expect(row.textContent?.match(/Hark Test/g)).toHaveLength(1)
})

it('keeps a slow manual confirmation disabled with visible progress, then toasts success', async () => {
  allow('work.read', 'work.manage', 'finance.manage')
  let finish!: (value: { ok: true; orderCode: string }) => void
  m.manual.mockReturnValue(new Promise(resolve => { finish = resolve }))
  render(<AdminQuotes selected="BG-C97FF07F" />)
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận đã nhận cọc thủ công' }))
  const dialog = screen.getByRole('dialog')
  expect(dialog).toHaveTextContent('“Xếp hàng” chờ điều phối; chưa bắt đầu sản xuất')
  fireEvent.change(within(dialog).getByLabelText('Mã tham chiếu'), { target: { value: 'FT123' } })
  fireEvent.change(within(dialog).getByLabelText('Lý do xác nhận thủ công'), { target: { value: 'Đã đối chiếu sao kê' } })
  fireEvent.click(within(dialog).getByRole('checkbox'))
  fireEvent.click(within(dialog).getByRole('button', { name: 'Xác nhận đã nhận cọc (thủ công)' }))
  expect(within(dialog).getByRole('status')).toHaveTextContent('Đang ghi nhận cọc')
  expect(within(dialog).getByRole('button', { name: 'Đang xác nhận…' })).toBeDisabled()
  expect(within(dialog).getByLabelText('Mã tham chiếu')).toBeDisabled()
  finish({ ok: true, orderCode: 'AIS-1' })
  await waitFor(() => expect(m.toast).toHaveBeenCalledWith(expect.stringContaining('Đã xác nhận nhận cọc')))
  await waitFor(() => expect(m.navigate).toHaveBeenCalledWith('/admin/viec/AIS-1'))
})

it('waits for snapshot completion before declaring a deep-linked quote missing', () => {
  db.quotes = []
  m.store.mockImplementation(() => ({ db, syncApp: m.sync, appLoading: true, appLoadError: '' }))
  const { rerender } = render(<AdminQuotes selected="BG-DEEP" />)
  expect(screen.getByRole('status')).toHaveTextContent('Đang tải báo giá')
  expect(screen.queryByText(/Không tìm thấy báo giá/)).toBeNull()
  db.quotes = [quote('BG-DEEP')]
  m.store.mockImplementation(() => ({ db, syncApp: m.sync, appLoading: false, appLoadError: '' }))
  rerender(<AdminQuotes selected="BG-DEEP" />)
  expect(screen.getByRole('heading', { name: 'Báo giá BG-DEEP' })).toBeTruthy()
  db.quotes = []
  rerender(<AdminQuotes selected="BG-MISSING" />)
  expect(screen.getByText('Không tìm thấy báo giá BG-MISSING.')).toBeTruthy()
})

it('offers retry after snapshot failure instead of reporting a missing quote', () => {
  db.quotes = []
  m.store.mockImplementation(() => ({ db, syncApp: m.sync, appLoading: false, appLoadError: 'Không tải được dữ liệu.' }))
  render(<AdminQuotes selected="BG-DEEP" />)
  expect(screen.getByRole('alert')).toHaveTextContent('Không tải được dữ liệu.')
  expect(screen.queryByText(/Không tìm thấy báo giá/)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
  expect(m.sync).toHaveBeenCalledOnce()
})

it('separates status text and price labels from their values', () => {
  db.quotes[0].status = 'accepted'
  render(<AdminQuotes selected="BG-C97FF07F" />)
  const status = screen.getByText('Khách đã chấp nhận').parentElement!
  expect(status.textContent).toBe('Đã chấp nhận Khách đã chấp nhận')
  expect(screen.getByText('Tổng cộng').parentElement?.textContent).toBe('Tổng cộng 990.000đ')
})
