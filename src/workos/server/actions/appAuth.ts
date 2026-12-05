

import { consentRecord } from '@/workos/lib/legal'
import { getPublicLegal } from './legal'
import { appAuth, authStore } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import type { StaffRole } from '@/workos/lib/staffPermissions'
import { isLocalBackendMode, localSignInWithPassword, localSignUpWithPassword } from '../local-backend.server'

export type AppAuthResult =
  | { ok: true; email: string; name: string; role: 'customer' | 'partner' | 'shop' | 'shop_owner' | 'agent' | StaffRole; localToken?: string; mustChangePassword?: boolean }
  | { ok: false; error: string }

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function authRateGate() { return { ok: true } }

export async function isLocalAuthEnabled(): Promise<boolean> {
  return isLocalBackendMode()
}

export type LocalAuthAttemptResult =
  | { localMode: false }
  | ({ localMode: true } & AppAuthResult)

export async function localSignIn(input: {
  email: string
  password: string
  staff?: boolean
  portal?: 'agent' | 'shop'
}): Promise<LocalAuthAttemptResult> {
  if (!isLocalBackendMode()) return { localMode: false }
  const auth = localSignInWithPassword({ email: input.email, password: input.password })
  if (!auth.ok) return { localMode: true, ...auth }
  const res = await authStore.run(
    { authUserId: auth.user.id, email: auth.user.email, metadata: auth.user.user_metadata },
    () => loginAppUser({ staff: input.staff, portal: input.portal }),
  )
  return res.ok ? { localMode: true, ...res, localToken: auth.token } : { localMode: true, ...res }
}

export async function localSignUp(input: {
  email: string
  password: string
  name: string
  businessName?: string
  consent?: boolean
  consentVersion?: string
}): Promise<LocalAuthAttemptResult> {
  const legal = await getPublicLegal()
  try { consentRecord(legal.legalVersion, input.consent, input.consentVersion) }
  catch { return { localMode: true, ok: false, error: 'Vui lòng tải lại chính sách và đồng ý điều khoản cùng xử lý dữ liệu.' } }
  if (!isLocalBackendMode()) return { localMode: false }
  const name = input.name.trim()
  const businessName = input.businessName?.trim().slice(0, 160) ?? ''
  const auth = localSignUpWithPassword({
    email: input.email,
    password: input.password,
    metadata: { name, legalConsent: { accepted: true, version: input.consentVersion }, ...(businessName ? { businessName } : {}) },
  })
  if (!auth.ok) return { localMode: true, ...auth }
  const res = await authStore.run(
    { authUserId: auth.user.id, email: auth.user.email, metadata: auth.user.user_metadata },
    () => loginAppUser({}),
  )
  return res.ok ? { localMode: true, ...res, localToken: auth.token } : { localMode: true, ...res }
}

/** Called after the browser has signed in with Lovable Cloud auth; validates the profile for this portal. */
export async function loginAppUser(input: { staff?: boolean; portal?: 'agent' | 'shop' }): Promise<AppAuthResult> {
  const user = await appAuth.currentUser({ allowPasswordChange: true }) as unknown as { id: string; email?: string; name?: string; role?: 'customer' | 'agent' | StaffRole; active?: boolean; mustChangePassword?: boolean } | null
  if (!user) return { ok: false, error: 'Email hoặc mật khẩu không đúng.' }
  if (user.active === false) return { ok: false, error: 'Tài khoản đã bị khóa. Vui lòng liên hệ admin.' }
  if (user.mustChangePassword === true) return { ok: true, email: user.email ?? '', name: user.name ?? '', role: user.role ?? 'customer', mustChangePassword: true }
  const payload = await getPayloadClient()
  if (user.role === 'agent') return { ok: true, email: user.email ?? '', name: user.name ?? '', role: 'agent' }
  if (input.portal === 'agent') return { ok: false, error: 'Tài khoản chưa được gắn với agent.' }
  if (input.portal === 'shop') {
    const own = await payload.find({ collection: 'sales-workspaces', where: { customer: { equals: user.id } }, overrideAccess: true, depth: 0, limit: 1 })
    if (user.role !== 'customer' || !own.docs.length) return { ok: false, error: 'Tài khoản này chưa có cửa hàng (Trợ lý bán hàng cho shop). Khách hàng vui lòng đăng nhập ở trang Đăng nhập khách hàng.' }
    return { ok: true, email: user.email ?? '', name: user.name ?? '', role: 'shop_owner' }
  }
  const memberships = await payload.find({ collection: 'partner-memberships', where: { and: [{ userId: { equals: (user as unknown as { id: string }).id } }, { active: { equals: true } }] }, overrideAccess: true, depth: 0, limit: 1 })
  if (memberships.docs.length) return { ok: true, email: user.email ?? '', name: user.name ?? '', role: 'partner' }
  const shop = await payload.find({ collection: 'shop-memberships', where: { and: [{ userId: { equals: (user as unknown as { id: string }).id } }, { active: { equals: true } }] }, overrideAccess: true, depth: 0, limit: 1 })
  if (shop.docs.length && !input.staff) return { ok: true, email: user.email ?? '', name: user.name ?? '', role: 'shop' }
  const role = user.role ?? 'customer'
  if (input.staff && role === 'customer') return { ok: false, error: 'Tài khoản này không có quyền vào cổng studio.' }
  return { ok: true, email: user.email ?? '', name: user.name ?? '', role }
}

export { emailPattern }

export async function logoutAppUser() {
  await appAuth.logout()
  return { ok: true }
}

export async function updateAppProfile(input: {
  businessName: string
  contact: string
  phone?: string
  goal7Days?: string
  industry?: string
  taxId?: string
  channel?: 'email' | 'zalo' | 'phone'
  notifications?: { draft: boolean; payment: boolean; marketing: boolean }
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await appAuth.currentUser()
  if (!user || user.collection !== 'users') return { ok: false, error: 'Phiên đăng nhập đã hết hạn.' }
  if (user.active === false) return { ok: false, error: 'Tài khoản đã bị khóa. Vui lòng liên hệ admin.' }
  if (user.role !== 'customer') return { ok: false, error: 'Vui lòng sử dụng cổng Studio cho tài khoản nhân sự.' }
  const businessName = input.businessName.trim().slice(0, 160)
  const contact = input.contact.trim().slice(0, 160)
  const phone = input.phone?.trim().slice(0, 30) ?? ''
  const industry = input.industry?.trim().slice(0, 160) ?? ''
  const taxId = input.taxId?.trim().slice(0, 20) ?? ''
  const channel = input.channel ?? 'email'
  if (contact.length < 2) return { ok: false, error: 'Vui lòng nhập tên của bạn.' }
  if (businessName && businessName.length < 2) return { ok: false, error: 'Tên doanh nghiệp cần ít nhất 2 ký tự hoặc để trống.' }
  if (taxId && !/^\d{10}(-\d{3})?$/.test(taxId)) return { ok: false, error: 'Mã số thuế chưa đúng định dạng.' }
  if (channel !== 'email' && !/^0\d{9}$/.test(phone)) return { ok: false, error: 'Số điện thoại gồm 10 số, bắt đầu bằng 0.' }
  const payload = await getPayloadClient()
  await payload.update({
    collection: 'users',
    id: user.id,
    data: {
      onboarded: true,
      name: contact,
      businessName,
      phone,
      industry,
      ...(input.goal7Days !== undefined ? { goal7Days: input.goal7Days.trim().slice(0, 1200) } : {}),
      taxId,
      preferredChannel: channel,
      ...(input.notifications ? {
        notificationPreferences: {
          draft: Boolean(input.notifications.draft),
          payment: Boolean(input.notifications.payment),
          marketing: Boolean(input.notifications.marketing),
        },
      } : {}),
    },
    depth: 0,
    user,
    overrideAccess: false,
  })
  return { ok: true }
}

export { changeOwnPassword, resetUserPassword, getAccountSecurity, getPasswordSupport } from './accountSecurity'
export async function completeAppOnboarding(): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await appAuth.currentUser()
  if (!user || user.collection !== 'users' || user.role !== 'customer' || user.active === false) return { ok: false, error: 'Phiên đăng nhập không hợp lệ.' }
  const payload = await getPayloadClient()
  await payload.update({ collection: 'users', id: user.id, data: { onboarded: true }, depth: 0, user, overrideAccess: false })
  return { ok: true }
}
