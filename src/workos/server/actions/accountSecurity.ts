import { randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { appAuth, authStore } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import { getBackendAdmin, isLocalBackendMode, localSignInWithPassword } from '../local-backend.server'
import { consumePasswordAttempt, withPasswordLock } from '../collections/account-security-policy'
import { APIError } from '../payload-lite'

// TODO(Long): set support Zalo/email
const SUPPORT_CONTACT_TODO = ''

export async function getPasswordSupport(): Promise<{ contact: string }> {
  const payload = await getPayloadClient()
  const settings = await payload.findGlobal({ slug: 'studio-settings', overrideAccess: true, depth: 0 }) as { supportContact?: unknown }
  return { contact: typeof settings.supportContact === 'string' ? settings.supportContact.trim().slice(0, 200) : SUPPORT_CONTACT_TODO }
}

export async function getAccountSecurity() {
  const user = await appAuth.currentUser({ allowPasswordChange: true })
  return { authenticated: !!user && user.active !== false, mustChangePassword: user?.mustChangePassword === true }
}

export async function changeOwnPassword(input: { current: string; next: string }): Promise<{ ok: true } | { ok: false; error: string }> {
  const user = await appAuth.currentUser({ allowPasswordChange: true })
  if (!user || user.active === false) return { ok: false, error: 'Vui lòng đăng nhập.' }
  return withPasswordLock(user.id, async () => {
    await consumePasswordAttempt(user.id)
    if (typeof input?.current !== 'string' || typeof input?.next !== 'string' || input.next.length < 8 || input.next.length > 1024 || input.current.length > 1024) return { ok: false, error: 'Mật khẩu mới cần từ 8 đến 1024 ký tự.' }
    if (input.current === input.next) return { ok: false, error: 'Mật khẩu mới phải khác mật khẩu hiện tại.' }
    const email = authStore.getStore()?.email
    if (!email) return { ok: false, error: 'Phiên đăng nhập đã hết hạn.' }
    try {
      let verified = false
      if (isLocalBackendMode()) {
        const result = localSignInWithPassword({ email, password: input.current })
        verified = result.ok && result.user.id === user.id
      } else {
        // Never sign in through the shared service-role client: it would replace its session.
        const client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
          auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
        })
        const result = await client.auth.signInWithPassword({ email, password: input.current })
        verified = !result.error && result.data.user?.id === user.id
        if (result.data.session) await client.auth.signOut({ scope: 'local' })
      }
      if (!verified) return { ok: false, error: 'Mật khẩu hiện tại không đúng.' }
      const db = await getBackendAdmin()
      const { error } = await db.auth.admin.updateUserById(user.id, { password: input.next })
      if (error) return { ok: false, error: 'Chưa thể đổi mật khẩu. Vui lòng thử lại.' }
      const payload = await getPayloadClient()
      await payload.update({ collection: 'users', id: user.id, data: { mustChangePassword: false }, overrideAccess: true, context: { trustedPasswordWrite: true }, depth: 0 })
      await payload.create({ collection: 'security-audit', data: { actor: user.id, target: user.id, event: 'password-change', outcome: 'succeeded' }, overrideAccess: true, depth: 0 })
      return { ok: true }
    } catch {
      // Provider errors must never reach RPC logging with password-bearing request details.
      return { ok: false, error: 'Chưa thể hoàn tất đổi mật khẩu. Nếu mật khẩu đã đổi, dùng mật khẩu mới và liên hệ Studio.' }
    }
  })
}

export async function resetUserPassword(input: { userId: string }): Promise<{ temporaryPassword: string }> {
  const actor = await appAuth.currentUser()
  if (!actor || actor.active === false) throw new APIError('Vui lòng đăng nhập.', 401)
  if (typeof input?.userId !== 'string' || !input.userId || input.userId.length > 100) throw new APIError('Tài khoản không hợp lệ.', 400)
  return withPasswordLock(input.userId, async () => {
    const payload = await getPayloadClient()
    const target = await payload.findByID({ collection: 'users', id: input.userId, overrideAccess: true, depth: 0 }) as { id: string; role: string }
    const allowed = target.role === 'customer'
      ? hasStaffPermission(actor, 'customers.read') && hasStaffPermission(actor, 'settings.manage')
      : hasStaffPermission(actor, 'team.manage')
    if (!allowed || target.role === 'admin' && actor.role !== 'admin') throw new APIError('Bạn không có quyền đặt mật khẩu tạm cho tài khoản này.', 403)
    // Persist the restriction and audit intent before changing credentials (fail closed).
    const audit = await payload.create({ collection: 'security-audit', data: { actor: actor.id, target: target.id, event: 'password-reset', outcome: 'requested' }, overrideAccess: true, depth: 0 }) as { id: string }
    await payload.update({ collection: 'users', id: target.id, data: { mustChangePassword: true }, overrideAccess: true, context: { trustedPasswordWrite: true }, depth: 0 })
    const temporaryPassword = randomBytes(24).toString('base64url')
    let succeeded = false
    try {
      const db = await getBackendAdmin()
      const result = await db.auth.admin.updateUserById(target.id, { password: temporaryPassword })
      succeeded = !result.error
    } catch { /* Do not expose provider errors or credentials. */ }
    await payload.update({ collection: 'security-audit', id: audit.id, data: { outcome: succeeded ? 'succeeded' : 'failed' }, overrideAccess: true, depth: 0 })
    if (!succeeded) throw new APIError('Chưa thể cấp mật khẩu tạm. Vui lòng thử lại.', 503)
    return { temporaryPassword }
  })
}
