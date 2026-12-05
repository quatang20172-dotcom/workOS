import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ mine: vi.fn(), store: vi.fn(), navigate: vi.fn(), send: vi.fn() }))
vi.mock('./store', () => ({ useMine: m.mine, useStore: m.store }))
vi.mock('./router', () => ({ navigate: m.navigate }))
vi.mock('@/workos/actions/appAuth', () => ({ logoutAppUser: vi.fn(), updateAppProfile: vi.fn() }))
vi.mock('@/workos/actions/payment', () => ({ cancelManagedSubscription: vi.fn(), createManagedPlanPayment: vi.fn() }))
vi.mock('@/workos/actions/resources', () => ({ createResourcePurchase: vi.fn() }))
vi.mock('./components/WorkRequests', () => ({ WorkRequests: () => null }))
vi.mock('./lib/useVoiceInput', () => ({ useVoiceInput: () => ({ stop: vi.fn(), toggle: vi.fn(), supported: false, listening: false, error: '' }) }))
import Plans from './screens/client/Plans'
import Account from './screens/client/Account'
import Chat from './screens/client/Chat'
import Onboarding from './screens/client/Onboarding'

beforeEach(() => {
  vi.clearAllMocks()
  m.mine.mockReturnValue({ customer: { id: 'customer', name: 'Long', contact: 'Long', industry: '' }, credit: 0, ledger: [], thread: { intake: {}, messages: [] } })
  m.store.mockReturnValue({ db: { session: { client: { email: 'customer@example.test' } } }, syncApp: vi.fn(), send: m.send })
  Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, writable: true, value: vi.fn() })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })

it('distinguishes a new zero balance from credit already spent', () => {
  const view = render(<Plans />)
  expect(screen.getByText(/Chưa có credit/)).toBeTruthy()
  expect(screen.queryByText(/Đã dùng hết credit/)).toBeNull()
  m.mine.mockReturnValue({ ...m.mine(), ledger: [{ id: 'topup', delta: 100, t: 1 }, { id: 'spent', delta: -100, t: 2 }] })
  view.rerender(<Plans />)
  expect(screen.getByText(/Đã dùng hết credit/)).toBeTruthy()
  expect(screen.queryByText(/Chưa có credit/)).toBeNull()
  expect(screen.getByText('Số dư trả trước (credit)')).toBeTruthy()
})
it('opens the assistant for each privacy request without claiming receipt', () => {
  render(<Account />)
  fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu xuất dữ liệu qua Trợ lý' }))
  expect(m.navigate).toHaveBeenLastCalledWith('/app/chat/xuat-du-lieu')
  fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu xóa dữ liệu qua Trợ lý' }))
  expect(m.navigate).toHaveBeenLastCalledWith('/app/chat/xoa-du-lieu')
  expect(screen.queryByText(/72 giờ|Đã ghi nhận/)).toBeNull()
})
it('prefills editable privacy drafts and sends only after the customer submits', () => {
  const view = render(<Chat request="xuat-du-lieu" />)
  expect((screen.getByLabelText('Tin nhắn') as HTMLTextAreaElement).value).toContain('xuất toàn bộ dữ liệu')
  expect(m.send).not.toHaveBeenCalled()
  view.rerender(<Chat request="xoa-du-lieu" />)
  expect((screen.getByLabelText('Tin nhắn') as HTMLTextAreaElement).value).toContain('xóa dữ liệu')
  expect(m.send).not.toHaveBeenCalled()
  fireEvent.change(screen.getByLabelText('Tin nhắn'), { target: { value: 'Please help export my data.' } })
  fireEvent.click(screen.getByRole('button', { name: 'Gửi' }))
  expect(m.send).toHaveBeenCalledWith('Please help export my data.')
})
it('leaves business and industry empty for a personal account', () => {
  render(<Onboarding />)
  expect((screen.getByPlaceholderText('Quán Mộc An') as HTMLInputElement).value).toBe('')
  expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('')
  expect(screen.getByRole('option', { name: 'Chọn ngành' })).toBeTruthy()
})

it('preserves an explicit business name even when it matches the contact name', () => {
  m.mine.mockReturnValue({ ...m.mine(), customer: { ...m.mine().customer, businessName: 'Long' } })
  render(<Onboarding />)
  expect((screen.getByPlaceholderText('Quán Mộc An') as HTMLInputElement).value).toBe('Long')
})
