import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ComponentProps } from 'react'
const m = vi.hoisted(() => ({ login: vi.fn(), register: vi.fn(), support: vi.fn(), navigate: vi.fn(), sync: vi.fn() }))
vi.mock('@/workos/actions/appAuth', () => ({ loginAppUser: m.login, registerAppUser: m.register, getPasswordSupport: m.support }))
vi.mock('../store', () => ({ useStore: () => ({ login: vi.fn(), adminLogin: vi.fn(), syncApp: m.sync }) }))
vi.mock('../router', () => ({ navigate: m.navigate }))
vi.mock('@/workos/actions/legal', () => ({ getPublicLegal: async () => ({ legalVersion: '2026-12-05' }) }))
import Login from './Login'
beforeEach(() => { vi.resetAllMocks(); m.sync.mockResolvedValue(undefined) })
afterEach(cleanup)
const cases: [ComponentProps<typeof Login>, string, string][] = [
  [{ admin: true }, 'studio', '#/admin/dang-nhap'],
  [{}, 'khách hàng', '#/dang-nhap'],
  [{ portal: 'partner' }, 'đối tác', '#/doi-tac'],
  [{ portal: 'agent' }, 'vận hành agent', '#/agent/dang-nhap'],
  [{ portal: 'shop' }, 'cửa hàng', '#/cua-hang/dang-nhap'],
  [{ portal: 'shop-staff' }, 'nhân viên shop', '#/nv'],
]
describe('Portal sign-in', () => {
  it.each(cases)('renders one h1 and omits its own portal link: %j', (props, title, href) => {
    const { container } = render(<Login {...props} />)
    expect(container.querySelectorAll('h1')).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(`Đăng nhập ${title}`)
    const details = container.querySelector('details')!
    expect(details.open).toBe(false)
    expect(details.querySelector('summary')!.textContent).toBe('Đăng nhập cổng khác')
    expect(details.querySelector('summary')!.classList.contains('ui1-portal-summary')).toBe(true)
    expect(details.textContent).not.toMatch(/[▶▾]/)
    expect(details.querySelector(`a[href="${href}"]`)).toBeNull()
    expect(details.querySelectorAll('a')).toHaveLength(5)
    expect(screen.getByRole('button', { name: 'Quên mật khẩu?' })).toBeTruthy()
    if (props.portal || props.admin) expect(screen.queryByRole('tablist')).toBeNull()
  })
  it('retains the B13 password support flow', async () => {
    m.support.mockResolvedValue({ contact: 'Liên hệ Studio qua kênh đã đăng ký.' })
    render(<Login portal="shop" />)
    fireEvent.click(screen.getByRole('button', { name: 'Quên mật khẩu?' }))
    expect(await screen.findByText('Liên hệ Studio qua kênh đã đăng ký.')).toBeTruthy()
  })
  it('opens registration for an order and explicitly starts onboarding after success', async () => {
    m.register.mockResolvedValue({ ok: true, email: 'buyer@example.com', role: 'customer' })
    render(<Login initialMode="register" orderIntent />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    fireEvent.change(screen.getByLabelText('Tên của bạn'), { target: { value: 'Buyer' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'buyer@example.com' } })
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'Password123' } })
    await waitFor(() => expect(screen.getByRole('checkbox')).toBeTruthy())
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản' }))
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith('/app/bat-dau/dat-viec'))
    expect(m.register).toHaveBeenCalledWith({ email: 'buyer@example.com', password: 'Password123', name: 'Buyer', businessName: '', consent: true, consentVersion: '2026-12-05' })
    expect(m.sync).toHaveBeenCalled()
  })
  it('uses the verified staff destination even when ordering from the customer portal', async () => {
    m.login.mockResolvedValue({ ok: true, email: 'staff@example.com', role: 'admin' })
    render(<Login orderIntent />)
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'staff@example.com' } })
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'Password123' } })
    fireEvent.click(within(document.querySelector('form')!).getByRole('button', { name: 'Đăng nhập' }))
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith('/admin'))
  })
})

it('takes an existing customer directly to ordering after sign-in', async () => {
  m.login.mockResolvedValue({ ok: true, email: 'buyer@example.com', role: 'customer' })
  render(<Login orderIntent />)
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'buyer@example.com' } })
  fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'Password123' } })
  fireEvent.click(within(document.querySelector('form')!).getByRole('button', { name: 'Đăng nhập' }))
  await waitFor(() => expect(m.navigate).toHaveBeenCalledWith('/app/dat-viec'))
})

describe('Customer sign-up form (B24)', () => {
  it('uses one column with placeholders, autocomplete and real legal links', () => {
    const { container } = render(<Login initialMode="register" />)
    const name = screen.getByLabelText('Tên của bạn') as HTMLInputElement
    const business = screen.getByLabelText(/Doanh nghiệp/) as HTMLInputElement
    expect(name.placeholder).toMatch(/^VD:/)
    expect(business.placeholder).toMatch(/^VD:/)
    expect(name.autocomplete).toBe('name')
    expect(business.autocomplete).toBe('organization')
    expect((screen.getByLabelText('Email') as HTMLInputElement).autocomplete).toBe('email')
    expect((screen.getByLabelText('Mật khẩu') as HTMLInputElement).autocomplete).toBe('new-password')
    expect(container.querySelector('.grid-cols-2 input')).toBeNull()
    expect(screen.getByRole('link', { name: 'điều khoản dịch vụ' }).getAttribute('href')).toBe('#/dieu-khoan')
    expect(screen.getByRole('link', { name: 'chính sách quyền riêng tư' }).getAttribute('href')).toBe('#/bao-mat')
  })
  it('keeps submit enabled and shows inline, aria-linked errors instead of a silent disabled button', () => {
    render(<Login initialMode="register" />)
    const submit = screen.getByRole('button', { name: 'Tạo tài khoản' }) as HTMLButtonElement
    expect(submit.disabled).toBe(false)
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'not-an-email' } })
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'short' } })
    fireEvent.click(submit)
    expect(m.register).not.toHaveBeenCalled()
    const name = screen.getByLabelText('Tên của bạn')
    expect(name.getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(name.getAttribute('aria-describedby')!)!.textContent).toContain('Vui lòng nhập tên')
    expect(screen.getByText(/Email chưa đúng định dạng/)).toBeTruthy()
    expect(screen.getByText('Mật khẩu cần ít nhất 8 ký tự.')).toBeTruthy()
    expect(document.activeElement).toBe(name)
  })
  it('toggles password visibility and shows the requirement hint', () => {
    render(<Login initialMode="register" />)
    const password = screen.getByLabelText('Mật khẩu') as HTMLInputElement
    expect(password.type).toBe('password')
    fireEvent.click(screen.getByRole('button', { name: 'Hiện mật khẩu' }))
    expect(password.type).toBe('text')
    expect(screen.getByRole('button', { name: 'Ẩn mật khẩu' }).getAttribute('aria-pressed')).toBe('true')
    fireEvent.change(password, { target: { value: 'abcdefgh12' } })
    expect(screen.getByText(/Độ mạnh: Khá mạnh/)).toBeTruthy()
  })
  it('shows a loading state, blocks double submit and maps duplicate-email errors', async () => {
    let resolve!: (value: unknown) => void
    m.register.mockReturnValue(new Promise(r => { resolve = r }))
    render(<Login initialMode="register" />)
    fireEvent.change(screen.getByLabelText('Tên của bạn'), { target: { value: 'Buyer' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'buyer@example.com' } })
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'Password123' } })
    await waitFor(() => expect(screen.getByRole('checkbox')).toBeTruthy())
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản' }))
    const busy = await screen.findByRole('button', { name: 'Đang tạo tài khoản…' }) as HTMLButtonElement
    expect(busy.disabled).toBe(true)
    fireEvent.submit(document.querySelector('form')!)
    expect(m.register).toHaveBeenCalledTimes(1)
    resolve({ ok: false, error: 'Email này đã có tài khoản.' })
    expect(await screen.findByRole('alert')).toHaveProperty('textContent', expect.stringContaining('chuyển sang “Đăng nhập”'))
  })
  it('turns a thrown network error into a Vietnamese message', async () => {
    m.register.mockRejectedValue(new TypeError('Failed to fetch'))
    render(<Login initialMode="register" />)
    fireEvent.change(screen.getByLabelText('Tên của bạn'), { target: { value: 'Buyer' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'buyer@example.com' } })
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'Password123' } })
    await waitFor(() => expect(screen.getByRole('checkbox')).toBeTruthy())
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Không kết nối được máy chủ')
  })
})


it('returns staff to a gated job tab after signing in and refreshing the session', async () => {
  const original = window.location.hash
  try {
    window.history.replaceState(null, '', '/#/admin/viec/AIS-1/thanh-toan')
    m.login.mockResolvedValue({ ok: true, email: 'staff@example.com', role: 'manager' })
    render(<Login admin />)
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'staff@example.com' } })
    fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'Password123' } })
    fireEvent.click(within(document.querySelector('form')!).getByRole('button', { name: 'Đăng nhập' }))
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith('/admin/viec/AIS-1/thanh-toan'))
  } finally { window.history.replaceState(null, '', '/' + original) }
})

it('blocks signup without explicit consent even with valid fields', async () => {
  render(<Login initialMode="register" />)
  fireEvent.change(screen.getByLabelText('Tên của bạn'), { target: { value: 'Buyer' } })
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'buyer@example.com' } })
  fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'Password123' } })
  fireEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản' }))
  expect((await screen.findByRole('alert')).textContent).toContain('đồng ý')
  expect(m.register).not.toHaveBeenCalled()
})
