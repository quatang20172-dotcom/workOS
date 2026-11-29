import { supabase } from '@/integrations/supabase/client'
import type * as S from '../server/actions/appAuth'
import { rpc } from '../rpc.functions'
import type { AppAuthResult } from '../server/actions/appAuth'
export type * from '../server/actions/appAuth'

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function loginAppUser(input: { email: string; password: string; staff?: boolean; portal?: 'agent' | 'shop' }): Promise<AppAuthResult> {
  const email = input.email.trim().toLowerCase()
  if (!emailPattern.test(email) || input.password.length < 8) return { ok: false, error: 'Email hoặc mật khẩu chưa hợp lệ.' }
  if (await rpc<boolean>('appAuth', 'isLocalAuthEnabled', []).catch(() => false)) {
    const res = await rpc<AppAuthResult>('appAuth', 'localSignIn', [{ email, password: input.password, staff: input.staff, portal: input.portal }])
    if (res.ok && res.localToken && typeof window !== 'undefined') {
      window.sessionStorage?.setItem('workos_local_token', res.localToken)
    }
    return res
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
  if (await rpc<boolean>('appAuth', 'isLocalAuthEnabled', []).catch(() => false)) {
    const res = await rpc<AppAuthResult>('appAuth', 'localSignUp', [{ email, password: input.password, name, businessName }])
    if (res.ok && res.localToken && typeof window !== 'undefined') {
      window.sessionStorage?.setItem('workos_local_token', res.localToken)
    }
    return res
  }
  const { data, error } = await supabase.auth.signUp({
    email,
    password: input.password,
    options: { emailRedirectTo: window.location.origin, data: { name, ...(businessName ? { businessName } : {}) } },
  })
  if (error) return { ok: false, error: /registered|exists/i.test(error.message) ? 'Email này đã có tài khoản.' : 'Chưa thể tạo tài khoản. Vui lòng thử lại.' }
  if (!data.session) return { ok: false, error: 'Đã tạo tài khoản. Vui lòng mở email xác nhận rồi quay lại đăng nhập.' }
  return rpc<AppAuthResult>('appAuth', 'loginAppUser', [{}])
}

export async function logoutAppUser() {
  if (typeof window !== 'undefined') {
    window.sessionStorage?.removeItem('workos_local_token')
  }
  await supabase.auth.signOut().catch(() => undefined)
  return { ok: true }
}

export const updateAppProfile: typeof S.updateAppProfile = (...args: unknown[]) => rpc('appAuth', 'updateAppProfile', args) as never
