import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ login: vi.fn(), register: vi.fn(), support: vi.fn(), reset: vi.fn(), navigate: vi.fn(), sync: vi.fn() }))
vi.mock('@/workos/actions/appAuth', () => ({ loginAppUser: m.login, registerAppUser: m.register, getPasswordSupport: m.support, requestPasswordReset: m.reset }))
vi.mock('../store', () => ({ useStore: () => ({ login: vi.fn(), adminLogin: vi.fn(), syncApp: m.sync }) }))
vi.mock('../router', () => ({ navigate: m.navigate }))
import { SIGNUP_CONFIRM_NOTICE } from '@/workos/lib/auth-errors'
vi.mock('@/workos/actions/legal', () => ({ getPublicLegal: async () => ({ legalVersion: '2026-12-05' }) }))
import Login from './Login'
beforeEach(() => { vi.resetAllMocks(); m.sync.mockResolvedValue(undefined) })
afterEach(cleanup)

it('B25: forgot password sends a reset link and hides the "not configured" contradiction', async () => {
  m.support.mockResolvedValue({ contact: '' })
  m.reset.mockResolvedValue({ ok: true })
  render(<Login />)
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'buyer@example.com' } })
  fireEvent.click(screen.getByRole('button', { name: 'Quên mật khẩu?' }))
  const dialog = await screen.findByRole('dialog')
  expect(dialog.textContent).not.toMatch(/chưa được cấu hình/)
  expect((screen.getByLabelText('Email đặt lại mật khẩu') as HTMLInputElement).value).toBe('buyer@example.com')
  fireEvent.click(screen.getByRole('button', { name: 'Gửi liên kết đặt lại' }))
  await waitFor(() => expect(m.reset).toHaveBeenCalledWith('buyer@example.com'))
  expect((await screen.findByRole('status')).textContent).toMatch(/liên kết đặt lại mật khẩu.*có thể đến chậm/)
})

it('B25: shows reset errors and the configured support contact', async () => {
  m.support.mockResolvedValue({ contact: 'Zalo 0901 234 567' })
  m.reset.mockResolvedValue({ ok: false, error: 'Bạn vừa yêu cầu quá nhiều lần. Vui lòng đợi vài phút rồi thử lại.' })
  render(<Login />)
  fireEvent.click(screen.getByRole('button', { name: 'Quên mật khẩu?' }))
  expect(await screen.findByText('Zalo 0901 234 567')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Email đặt lại mật khẩu'), { target: { value: 'a@b.co' } })
  fireEvent.click(screen.getByRole('button', { name: 'Gửi liên kết đặt lại' }))
  expect((await screen.findByRole('alert')).textContent).toMatch(/quá nhiều lần/)
})

it('B25: a confirm-email sign-up shows a notice (not an error) and switches to sign-in', async () => {
  m.register.mockResolvedValue({ ok: false, error: SIGNUP_CONFIRM_NOTICE })
  render(<Login initialMode="register" />)
  fireEvent.change(screen.getByLabelText('Tên của bạn'), { target: { value: 'Buyer' } })
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'buyer@example.com' } })
  fireEvent.change(screen.getByLabelText('Mật khẩu'), { target: { value: 'Password123' } })
  await waitFor(() => expect(screen.getByRole('checkbox')).toBeTruthy())
    fireEvent.click(screen.getByRole('checkbox'))
    fireEvent.click(screen.getByRole('button', { name: 'Tạo tài khoản' }))
  expect((await screen.findByRole('status')).textContent).toContain('Đã tạo tài khoản')
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Đăng nhập khách hàng')
})
