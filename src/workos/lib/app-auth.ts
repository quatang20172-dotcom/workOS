import { consentRecord } from './legal'
import { AsyncLocalStorage } from 'node:async_hooks'
import { getBackendAdmin } from '@/workos/server/local-backend.server'
import { getPayloadClient } from '@/workos/lib/payload'
import type { User } from '@/workos/server/types'

/** Per-request identity: the RPC handler verifies the bearer token and runs actions inside this store. */
export const authStore = new AsyncLocalStorage<{ authUserId: string | null; email: string | null; metadata: Record<string, unknown> }>()

async function loadOrCreateProfile(authUserId: string, email: string, metadata: Record<string, unknown>): Promise<User | null> {
  const supabaseAdmin = await getBackendAdmin()
  const { data } = await supabaseAdmin.from('app_docs').select('id,data').eq('collection', 'users').eq('id', authUserId).maybeSingle()
  if (data) {
    const agents = await supabaseAdmin.from('app_docs').select('data').eq('collection', 'agent-memberships').eq('id', authUserId).maybeSingle()
    const agentMember = agents.data?.data as { active?: boolean } | undefined
    const memberships = await supabaseAdmin.from('app_docs').select('id,data').eq('collection', 'partner-memberships').eq('id', authUserId).maybeSingle()
    const member = memberships.data?.data as { active?: boolean } | undefined
    return { ...(data.data as object), ...(member?.active ? { role: 'partner' } : agentMember ? { role: 'agent', ...(agentMember.active ? {} : { active: false }) } : {}), id: data.id, collection: 'users' } as unknown as User
  }
  // First sign-in: create the customer profile. The very first account becomes the studio admin.
  const { count } = await supabaseAdmin.from('app_docs').select('id', { count: 'exact', head: true }).eq('collection', 'users')
  const now = new Date().toISOString()
  const name = String(metadata.name ?? email.split('@')[0]).slice(0, 160)
  const businessName = typeof metadata.businessName === 'string' ? metadata.businessName.slice(0, 160) : undefined
  if (!metadata.legalConsent || typeof metadata.legalConsent !== 'object') throw new Error('Vui lòng đồng ý điều khoản và xử lý dữ liệu trước khi tạo hồ sơ.')
  let legalConsent
  if (metadata.legalConsent && typeof metadata.legalConsent === 'object') {
    const claimed = metadata.legalConsent as Record<string, unknown>
    const payload = await getPayloadClient()
    const settings = await payload.findGlobal({ slug: 'studio-settings', overrideAccess: true, depth: 0 })
    const { LEGAL_VERSION } = await import('./legal')
    legalConsent = consentRecord(String(settings.legalVersion ?? LEGAL_VERSION), claimed.accepted, claimed.version)
  }
  const doc = {
    ...(legalConsent ? { legalConsent } : {}),
    email, name, ...(businessName ? { businessName } : {}),
    role: count ? 'customer' : 'admin',
    onboarded: false, preferredChannel: 'email',
    notificationPreferences: { draft: true, payment: true, marketing: false },
    maxQueue: 8, active: true, createdAt: now, updatedAt: now,
  }
  await supabaseAdmin.from('app_docs').insert({ collection: 'users', id: authUserId, data: doc })
  return { ...doc, id: authUserId, collection: 'users' } as User
}

export const appAuth = {
  async currentUser(options?: { allowPasswordChange?: boolean }): Promise<User | null> {
    const ctx = authStore.getStore()
    if (!ctx?.authUserId || !ctx.email) return null
    await getPayloadClient()
    const user = await loadOrCreateProfile(ctx.authUserId, ctx.email, ctx.metadata)
    if (user?.mustChangePassword === true && !options?.allowPasswordChange) {
      throw new Error('Vui lòng đổi mật khẩu tạm trước khi tiếp tục.')
    }
    return user
  },
  async logout() {},
}
