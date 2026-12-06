import { fireEvent, render, screen, waitFor, cleanup, act } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const auth = vi.hoisted(() => ({ updateUser: vi.fn(), getSession: vi.fn(), signOut: vi.fn(), onAuthStateChange: vi.fn() }))
vi.mock('@/integrations/supabase/client', () => ({ supabase: { auth } }))
import ResetPassword, { isPasswordRecoveryUrl } from './ResetPassword'

beforeEach(() => {
  vi.resetAllMocks()
  history.replaceState(null, '', '/#/dat-lai-mat-khau')
  auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'user' } } } })
  auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } })
  auth.updateUser.mockResolvedValue({ error: null }); auth.signOut.mockResolvedValue({ error: null })
})
afterEach(() => { cleanup(); vi.useRealTimers() })
const fill = (password: string, confirm: string) => {
  fireEvent.change(screen.getByLabelText('Mật khẩu mới'), { target: { value: password } })
  fireEvent.change(screen.getByLabelText('Nhập lại mật khẩu mới'), { target: { value: confirm } })
  fireEvent.submit(screen.getByRole('button', { name: 'Lưu mật khẩu mới' }).closest('form')!)
}
it('rejects short and mismatched passwords without contacting auth', async () => {
  render(<ResetPassword />)
  await screen.findByLabelText('Mật khẩu mới')
  fill('short', 'short')
  expect(screen.getByRole('alert').textContent).toContain('ít nhất 8')
  fill('Password123', 'Different123')
  expect(screen.getByRole('alert').textContent).toContain('chưa khớp')
  expect(auth.updateUser).not.toHaveBeenCalled()
})
it('updates a valid password and signs out before a new login', async () => {
  render(<ResetPassword />)
  await screen.findByLabelText('Mật khẩu mới')
  fill('Password123', 'Password123')
  await waitFor(() => expect(auth.updateUser).toHaveBeenCalledWith({ password: 'Password123' }))
  expect((await screen.findByRole('status')).textContent).toContain('Đã đặt lại mật khẩu')
  await waitFor(() => expect(auth.signOut).toHaveBeenCalledOnce())
})
it('handles transport failure without losing the form', async () => {
  auth.updateUser.mockRejectedValue(new Error('private transport detail'))
  render(<ResetPassword />)
  await screen.findByLabelText('Mật khẩu mới')
  fill('Password123', 'Password123')
  expect((await screen.findByRole('alert')).textContent).toContain('Không kết nối')
  expect(auth.signOut).not.toHaveBeenCalled()
})
it('recognizes recovery token callbacks and reports expired links', () => {
  expect(isPasswordRecoveryUrl({ search: '?reset=1', hash: '#access_token=secret' })).toBe(true)
  expect(isPasswordRecoveryUrl({ search: '', hash: '#access_token=secret&type=recovery' })).toBe(true)
  history.replaceState(null, '', '/?reset=1#error_code=otp_expired')
  render(<ResetPassword />)
  expect(screen.getByRole('alert').textContent).toContain('hết hạn')
  expect(screen.queryByLabelText('Mật khẩu mới')).toBeNull()
})

it('accepts exactly eight matching characters', async () => {
  render(<ResetPassword />)
  await screen.findByLabelText('Mật khẩu mới')
  fill('Abcd1234', 'Abcd1234')
  await waitFor(() => expect(auth.updateUser).toHaveBeenCalledWith({ password: 'Abcd1234' }))
})
it('stops submission after the recovery session expires during password update', async () => {
  auth.updateUser.mockResolvedValue({ error: { code: 'session_expired' } })
  render(<ResetPassword />)
  await screen.findByLabelText('Mật khẩu mới')
  fill('Password123', 'Password123')
  expect((await screen.findByRole('alert')).textContent).toContain('hết hạn')
  expect(screen.queryByLabelText('Mật khẩu mới')).toBeNull()
  expect(auth.signOut).not.toHaveBeenCalled()
})
it('shows a clear missing-link message when session lookup fails and no callback arrives', async () => {
  vi.useFakeTimers()
  auth.getSession.mockRejectedValue(new Error('private transport detail'))
  render(<ResetPassword />)
  await act(async () => { await Promise.resolve(); vi.advanceTimersByTime(6001) })
  expect(screen.getByRole('alert').textContent).toContain('không hợp lệ hoặc đã hết hạn')
  expect(screen.queryByLabelText('Mật khẩu mới')).toBeNull()
  expect(auth.updateUser).not.toHaveBeenCalled()
})

it.each([
  ['/?reset=1#error_code=access_denied', 'không hợp lệ'],
  ['/?reset=1&error_code=otp_expired#/dat-lai-mat-khau', 'hết hạn'],
])('blocks invalid recovery URL %s even with an existing session', (url, message) => {
  history.replaceState(null, '', url)
  render(<ResetPassword />)
  expect(screen.getByRole('alert')).toHaveTextContent(message)
  expect(screen.queryByLabelText('Mật khẩu mới')).toBeNull()
  expect(auth.getSession).not.toHaveBeenCalled()
  expect(auth.onAuthStateChange).not.toHaveBeenCalled()
  expect(auth.updateUser).not.toHaveBeenCalled()
})

it('keeps the password visibility control named, pressed and touch sized', async () => {
  render(<ResetPassword />)
  const input = await screen.findByLabelText('Mật khẩu mới')
  expect(input).toHaveClass('min-w-0', 'h-11')
  const toggle = screen.getByRole('button', { name: 'Hiện mật khẩu' })
  expect(toggle).toHaveClass('min-w-11', 'inset-y-0')
  expect(toggle).toHaveAttribute('aria-pressed', 'false')
  fireEvent.click(toggle)
  expect(screen.getByRole('button', { name: 'Ẩn mật khẩu' })).toHaveAttribute('aria-pressed', 'true')
  expect(input).toHaveAttribute('type', 'text')
  expect(screen.getByLabelText('Nhập lại mật khẩu mới')).toHaveAttribute('type', 'text')
  expect(auth.updateUser).not.toHaveBeenCalled()
})
