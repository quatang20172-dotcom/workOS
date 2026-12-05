import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ComponentProps } from 'react'
const m = vi.hoisted(() => ({ login: vi.fn(), register: vi.fn(), support: vi.fn(), navigate: vi.fn(), sync: vi.fn() }))
vi.mock('@/workos/actions/appAuth', () => ({ loginAppUser: m.login, registerAppUser: m.register, getPasswordSupport: m.support }))
vi.mock('../store', () => ({ useStore: () => ({ login: vi.fn(), adminLogin: vi.fn(), syncApp: m.sync }) }))
vi.mock('../router', () => ({ navigate: m.navigate }))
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
    expect(details.textContent).toContain('Đăng nhập cổng khác ▾')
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
    fireEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản' }))
    await waitFor(() => expect(m.navigate).toHaveBeenCalledWith('/app/bat-dau/dat-viec'))
    expect(m.register).toHaveBeenCalledWith({ email: 'buyer@example.com', password: 'Password123', name: 'Buyer', businessName: '' })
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
