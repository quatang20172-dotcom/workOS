import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Customer, DB, Order, Quote } from '../../store'
import type { StaffPermission } from '@/workos/lib/staffPermissions'

const m = vi.hoisted(() => ({ health: vi.fn(), store: vi.fn(), modules: vi.fn(), update: vi.fn(), adjust: vi.fn(), sync: vi.fn(), navigate: vi.fn() }))
vi.mock('../../store', async importOriginal => ({ ...await importOriginal<typeof import('../../store')>(), useStore: m.store }))
vi.mock('../../router', () => ({ navigate: m.navigate, hashParam: () => null }))
vi.mock('@/workos/actions/modules', () => ({ getModules: m.modules }))
vi.mock('@/workos/actions/insights', () => ({ getClientHealth: m.health }))
vi.mock('@/workos/actions/staff', () => ({ adjustManagedCredit: m.adjust, updateManagedCustomer: m.update }))
vi.mock('../../components/PasswordSecurity', () => ({ ResetPasswordButton: ({ userId }: { userId: string }) => <button>Đặt mật khẩu tạm {userId}</button> }))
vi.mock('../client/BrandKits', () => ({ BrandKitPanel: ({ customer, staff, readOnly }: { customer: string; staff: boolean; readOnly: boolean }) => <p>Brand {customer} staff:{String(staff)} readOnly:{String(readOnly)}</p> }))
vi.mock('../ModuleSales', () => ({ default: ({ customer, staff }: { customer: string; staff: boolean }) => <p>Sales {customer} staff:{String(staff)}</p> }))
import Customers from './Customers'

let db: DB
const customer = (id: string, name: string, tags: string[]): Customer => ({ id, name, contact: name, email: `${id}@example.com`, phone: id === 'one' ? '0901234567' : '0912345678', industry: '', taxId: '', channel: 'email', createdAt: 0, tags, note: '' })
function permissions(...permissions: StaffPermission[]) { db.staff[0].permissions = permissions }

beforeEach(() => {
  vi.resetAllMocks()
  db = {
    session: { admin: true, staff: 'manager', member: 'staff' },
    staff: [{ id: 'staff', role: 'manager', permissions: ['customers.read'] }],
    customers: [customer('one', 'Mộc An', ['VIP']), customer('two', 'Mộc Hai', ['Mới'])],
    orders: [], quotes: [], payments: [], ledger: [], sales: [],
  } as unknown as DB
  m.store.mockImplementation(() => ({ db, syncApp: m.sync }))
  m.modules.mockResolvedValue({ sales: [] })
  m.sync.mockResolvedValue(true)
  m.health.mockResolvedValue({ generatedAt: Date.now(), customers: [], orders: [], payments: [], rounds: [] })
  m.adjust.mockResolvedValue({ ok: true, transactionID: 'tx' })
  m.update.mockResolvedValue({ ok: true, customer: { id: 'one', tags: ['VIP'], note: 'Gọi buổi sáng' } })
})
afterEach(cleanup)

it('combines tag and search filters in the list and exposes package and sorting controls', () => {
  render(<Customers />)
  fireEvent.change(screen.getByRole('searchbox', { name: 'Tìm khách hàng' }), { target: { value: 'Mộc' } })
  fireEvent.change(screen.getByRole('combobox', { name: 'Lọc nhãn' }), { target: { value: 'VIP' } })
  expect(screen.getByRole('link', { name: 'Mộc An' })).toBeTruthy()
  expect(screen.queryByRole('link', { name: 'Mộc Hai' })).toBeNull()
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'two@example.com' } })
  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.getByText('Không tìm thấy khách hàng.')).toBeTruthy()
  expect(screen.getByRole('combobox', { name: 'Lọc gói' })).toBeTruthy()
  expect(screen.getByRole('combobox', { name: 'Sắp xếp khách hàng' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Xuất CSV' })).toBeTruthy()
})

it('defaults old links and invalid tabs to information with hash links and no detail overlay', () => {
  const { container, rerender } = render(<Customers selected="one" />)
  const nav = within(screen.getByRole('navigation', { name: 'Chi tiết khách' }))
  expect(nav.getByRole('link', { name: 'Thông tin' }).getAttribute('aria-current')).toBe('page')
  expect(nav.getByRole('link', { name: 'Credit' }).getAttribute('href')).toBe('#/admin/khach-hang/one/credit')
  expect(nav.queryByRole('link', { name: 'Trợ lý bán hàng' })).toBeNull()
  expect(container.querySelector('.fixed')).toBeNull()
  expect(screen.queryByRole('table')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Mở hội thoại' }))
  expect(m.navigate).toHaveBeenCalledWith('/admin/hop-thu/hoi-thoai/one')
  rerender(<Customers selected="one" tab="invalid" />)
  expect(screen.getByLabelText('Ghi chú nội bộ')).toBeTruthy()
})

it('keeps the credit ledger readable but hides adjustment and password reset without permission', () => {
  db.ledger = [{ id: 'a', customer: 'one', t: 0, delta: 100, text: 'Own credit' }, { id: 'b', customer: 'two', t: 0, delta: 200, text: 'Other credit' }]
  render(<Customers selected="one" tab="credit" />)
  expect(screen.getByText('Own credit')).toBeTruthy()
  expect(screen.queryByText('Other credit')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Điều chỉnh credit' })).toBeNull()
  expect(screen.queryByRole('button', { name: /Đặt mật khẩu tạm/ })).toBeNull()
})

it('requires confirmation before submitting credit for the selected customer and refreshes from RPC', async () => {
  permissions('customers.read', 'customers.credit')
  render(<Customers selected="one" tab="credit" />)
  fireEvent.click(screen.getByRole('button', { name: 'Điều chỉnh credit' }))
  const submit = screen.getByRole('button', { name: 'Ghi nhận' })
  expect(submit).toBeDisabled()
  expect(m.adjust).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('checkbox'))
  expect(submit).toBeEnabled()
  fireEvent.change(screen.getByLabelText('Số tiền (âm để trừ)'), { target: { value: '-1000' } })
  expect(submit).toBeDisabled()
  fireEvent.click(screen.getByRole('checkbox'))
  fireEvent.click(submit)
  await waitFor(() => expect(m.sync).toHaveBeenCalledTimes(1))
  expect(m.adjust).toHaveBeenCalledWith('one', -1000, 'Tặng khách quen')
  await waitFor(() => expect(screen.queryByRole('checkbox')).toBeNull())
})

it('shows customer-scoped orders and quotes only, including after selecting another customer', () => {
  db.orders = ['one', 'two'].map((id, index) => ({ code: `AIS-${index}`, customer: id, service: 'logo', status: 'active', job: 'queued', price: { total: 100 }, createdAt: 0 })) as Order[]
  db.quotes = ['one', 'two'].map((id, index) => ({ code: `BG-${index}`, customer: id, service: 'logo', brand: `Brand-${id}`, status: 'sent', price: { total: 100, depositAmount: 50 }, expiresAt: Date.now() + 3600_000 })) as Quote[]
  const { rerender } = render(<Customers selected="one" tab="don-bao-gia" />)
  expect(screen.getByText('AIS-0')).toBeTruthy()
  expect(screen.getByText('BG-0')).toBeTruthy()
  expect(screen.getByText('BG-0').closest('a')).toHaveAttribute('href', '#/admin/bao-gia/BG-0')
  expect(screen.queryByText('AIS-1')).toBeNull()
  expect(screen.queryByText('BG-1')).toBeNull()
  rerender(<Customers selected="two" tab="don-bao-gia" />)
  expect(screen.getByText('AIS-1')).toBeTruthy()
  expect(screen.getByText('BG-1')).toBeTruthy()
  expect(screen.queryByText('AIS-0')).toBeNull()
  expect(screen.queryByText('BG-0')).toBeNull()
})

it('always renders staff brand kits read-only and requires both permissions for password reset', () => {
  permissions('customers.read', 'work.manage', 'settings.manage')
  render(<Customers selected="one" tab="thuong-hieu" />)
  expect(screen.getByText('Brand one staff:true readOnly:true')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Đặt mật khẩu tạm one' })).toBeTruthy()
})

it('opens a sales workspace in staff mode only with sales permission and a matching workspace', async () => {
  permissions('customers.read', 'sales.manage')
  m.modules.mockResolvedValue({ sales: [{ id: 'workspace', customer: 'one' }] })
  const { rerender } = render(<Customers selected="one" tab="tro-ly-ban-hang" />)
  expect(await screen.findByText('Sales one staff:true')).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Trợ lý bán hàng' }).getAttribute('aria-current')).toBe('page')
  rerender(<Customers selected="two" tab="tro-ly-ban-hang" />)
  expect(screen.queryByText('Sales one staff:true')).toBeNull()
  expect(screen.queryByRole('link', { name: 'Trợ lý bán hàng' })).toBeNull()
})

it('saves notes through the existing action and does not copy a draft to another customer', async () => {
  const { rerender } = render(<Customers selected="one" />)
  fireEvent.change(screen.getByLabelText('Ghi chú nội bộ'), { target: { value: 'Gọi buổi sáng' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu nhãn & ghi chú' }))
  await screen.findByText('Đã lưu thông tin.')
  expect(m.update).toHaveBeenCalledWith('one', { tags: ['VIP'], note: 'Gọi buổi sáng' })
  rerender(<Customers selected="two" />)
  expect((screen.getByLabelText('Ghi chú nội bộ') as HTMLTextAreaElement).value).toBe('')
})

const D = 86_400_000
const healthFacts = () => {
  const now = Date.now()
  return {
    generatedAt: now,
    customers: [{ id: 'one', name: 'Mộc An' }, { id: 'two', name: 'Mộc Hai' }],
    orders: [
      { customer: 'one', code: 'A1', status: 'completed', createdAt: now - 120 * D, completedAt: now - 110 * D, rating: 2, ratedAt: now - 100 * D },
      { customer: 'two', code: 'B1', status: 'active', createdAt: now - 2 * D, completedAt: null, rating: null, ratedAt: null },
    ],
    payments: [], rounds: [],
  }
}

it('shows a health badge column and filters to customers that need care', async () => {
  m.health.mockResolvedValue(healthFacts())
  render(<Customers />)
  const table = screen.getByRole('table', { name: 'Khách hàng' })
  await waitFor(() => expect(within(table).getByText(/^Theo dõi · \d+$/)).toBeTruthy())
  expect(within(table).getByText('Ổn · 100')).toBeTruthy()
  fireEvent.change(screen.getByRole('combobox', { name: 'Lọc sức khỏe' }), { target: { value: 'can-cham' } })
  expect(screen.getByRole('link', { name: 'Mộc An' })).toBeTruthy()
  expect(screen.queryByRole('link', { name: 'Mộc Hai' })).toBeNull()
})

it('hides health without customers.read and never fetches it', () => {
  permissions('customers.credit')
  render(<Customers />)
  expect(screen.queryByRole('combobox', { name: 'Lọc sức khỏe' })).toBeNull()
  expect(m.health).not.toHaveBeenCalled()
})

it('shows the health card with reasons and an editable reorder draft that never sends', async () => {
  m.health.mockResolvedValue(healthFacts())
  render(<Customers selected="one" />)
  const card = await screen.findByRole('region', { name: 'Sức khỏe khách hàng' })
  await waitFor(() => expect(within(card).getByText('Đánh giá gần nhất 2/5')).toBeTruthy())
  expect(within(card).getByText(/ngày chưa có đơn mới/)).toBeTruthy()
  fireEvent.click(within(card).getByRole('button', { name: 'Soạn lời mời đặt lại' }))
  const box = screen.getByRole('textbox', { name: 'Nội dung lời mời đặt lại' }) as HTMLTextAreaElement
  expect(box.value).toMatch(/^Chào Mộc An,/)
  fireEvent.change(box, { target: { value: 'Chào anh An, studio còn lịch tuần sau.' } })
  const writeText = vi.fn().mockResolvedValue(undefined)
  Object.assign(navigator, { clipboard: { writeText } })
  fireEvent.click(screen.getByRole('button', { name: 'Sao chép' }))
  await waitFor(() => expect(writeText).toHaveBeenCalledWith('Chào anh An, studio còn lịch tuần sau.'))
  expect(await screen.findByText(/Đã sao chép/)).toBeTruthy()
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Mở hội thoại' }))
  expect(m.navigate).toHaveBeenCalledWith('/admin/hop-thu/hoi-thoai/one')
  expect(m.update).not.toHaveBeenCalled()
  expect(m.adjust).not.toHaveBeenCalled()
})
