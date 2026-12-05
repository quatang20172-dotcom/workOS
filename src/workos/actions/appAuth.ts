import { supabase } from '@/integrations/supabase/client'
import { SIGNUP_CONFIRM_NOTICE, resetRequestErrorMessage, signUpErrorMessage } from '@/workos/lib/auth-errors'
import type * as S from '../server/actions/appAuth'
import { rpc, setClientLocalToken } from '../rpc.functions'
import type { AppAuthResult, LocalAuthAttemptResult } from '../server/actions/appAuth'
export type * from '../server/actions/appAuth'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function loginAppUser(input: { email: string; password: string; staff?: boolean; portal?: 'agent' | 'shop' }): Promise<AppAuthResult> {
  const email = input.email.trim().toLowerCase()
  if (!emailPattern.test(email) || input.password.length < 8) return { ok: false, error: 'Email hoặc mật khẩu chưa hợp lệ.' }
  try {
    const localRes = await rpc<LocalAuthAttemptResult>('appAuth', 'localSignIn', [{ email, password: input.password, staff: input.staff, portal: input.portal }])
    if (localRes.localMode) {
      if (localRes.ok && localRes.localToken) setClientLocalToken(localRes.localToken)
      return localRes
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Không kết nối được máy chủ xác thực.' }
  }
  const { error } = await supabase.auth.signInWithPassword({ email, password: input.password })
  if (error) {
    if (/confirm/i.test(error.message)) return { ok: false, error: 'Email chưa được xác nhận. Vui lòng mở thư xác nhận trong hộp thư của bạn.' }
    return { ok: false, error: 'Email hoặc mật khẩu không đúng.' }
  }
  const result = await rpc<AppAuthResult>('appAuth', 'loginAppUser', [{ staff: input.staff, portal: input.portal }])
  if (!result.ok) await supabase.auth.signOut()
  return result
}

export async function registerAppUser(input: { email: string; password: string; name: string; businessName?: string }): Promise<AppAuthResult> {
  const email = input.email.trim().toLowerCase()
  const name = input.name.trim()
  const businessName = input.businessName?.trim().slice(0, 160) ?? ''
  if (!emailPattern.test(email)) return { ok: false, error: 'Email chưa đúng định dạng.' }
  if (input.password.length < 8) return { ok: false, error: 'Mật khẩu cần ít nhất 8 ký tự.' }
  if (name.length < 2) return { ok: false, error: 'Vui lòng nhập tên của bạn.' }
  if (businessName && businessName.length < 2) return { ok: false, error: 'Tên doanh nghiệp cần ít nhất 2 ký tự hoặc để trống.' }
  try {
    const localRes = await rpc<LocalAuthAttemptResult>('appAuth', 'localSignUp', [{ email, password: input.password, name, businessName }])
    if (localRes.localMode) {
      if (localRes.ok && localRes.localToken) setClientLocalToken(localRes.localToken)
      return localRes
    }
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Không kết nối được máy chủ xác thực.' }
  }
  const { data, error } = await supabase.auth.signUp({
    email,
    password: input.password,
    options: { emailRedirectTo: window.location.origin, data: { name, ...(businessName ? { businessName } : {}) } },
  })
  if (error) {
    console.warn('[auth] sign-up failed:', error.status ?? '', (error as { code?: string }).code ?? '', error.message)
    return { ok: false, error: signUpErrorMessage(error as { message?: string; code?: string; status?: number }) }
  }
  // With email confirmation on, Supabase hides duplicates by returning a user without identities.
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) return { ok: false, error: signUpErrorMessage({ code: 'user_already_exists' }) }
  if (!data.session) return { ok: false, error: SIGNUP_CONFIRM_NOTICE }
  return rpc<AppAuthResult>('appAuth', 'loginAppUser', [{}])
}

/** Sends a Supabase password-reset link; the link opens /?reset=1 (Supabase appends its tokens as a #fragment), which renders the reset page. */
export async function requestPasswordReset(email: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const value = email.trim().toLowerCase()
  if (!emailPattern.test(value)) return { ok: false, error: 'Email chưa đúng định dạng.' }
  const { error } = await supabase.auth.resetPasswordForEmail(value, { redirectTo: `${window.location.origin}/?reset=1` })
  if (error) {
    console.warn('[auth] reset request failed:', error.status ?? '', (error as { code?: string }).code ?? '', error.message)
    return { ok: false, error: resetRequestErrorMessage(error as { message?: string; code?: string; status?: number }) }
  }
  return { ok: true }
}

export async function logoutAppUser() {
  setClientLocalToken(null)
  await supabase.auth.signOut().catch(() => undefined)
  return { ok: true }
}

export const updateAppProfile: typeof S.updateAppProfile = (...args: unknown[]) => rpc('appAuth', 'updateAppProfile', args) as never

export const changeOwnPassword: typeof S.changeOwnPassword = (...args: unknown[]) => rpc('appAuth', 'changeOwnPassword', args) as never
export const resetUserPassword: typeof S.resetUserPassword = (...args: unknown[]) => rpc('appAuth', 'resetUserPassword', args) as never
export const getAccountSecurity: typeof S.getAccountSecurity = (...args: unknown[]) => rpc('appAuth', 'getAccountSecurity', args) as never
export const getPasswordSupport: typeof S.getPasswordSupport = (...args: unknown[]) => rpc('appAuth', 'getPasswordSupport', args) as never
export const completeAppOnboarding: typeof S.completeAppOnboarding = (...args: unknown[]) => rpc('appAuth', 'completeAppOnboarding', args) as never
