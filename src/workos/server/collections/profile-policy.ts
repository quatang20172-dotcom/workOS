import { appAuth } from '@/workos/lib/app-auth'
import { APIError } from '../payload-lite'
import { profileInput, type ProfileInput } from '@/workos/lib/profile'

export async function profileActor() {
  const user = await appAuth.currentUser()
  if (!user || user.collection !== 'users' || user.active === false) throw new APIError('Vui lòng đăng nhập.', 401)
  return user
}
export function checkProfileRead(actor: { id: string; role: string }, target: { id: string; role: string }) {
  if (actor.id === target.id) return
  if (actor.role !== 'admin' || !['admin', 'manager', 'finance', 'specialist'].includes(target.role)) throw new APIError('Bạn không có quyền xem hồ sơ này.', 403)
}
export function parseProfile(input: unknown): ProfileInput {
  const result = profileInput.safeParse(input)
  if (!result.success) throw new APIError(result.error.issues[0]?.message ?? 'Hồ sơ chưa hợp lệ.', 400)
  return result.data
}
export function projectProfile(row: Record<string, any>): ProfileInput {
  const p = row.profileDetails ?? {}
  return {
    name: row.name ?? '', phone: row.phone ?? '', zalo: p.zalo ?? '', title: p.title ?? '',
    businessName: row.businessName ?? '', taxId: row.taxId ?? '', industry: row.industry ?? '', billingAddress: p.billingAddress ?? '', contacts: p.contacts ?? [],
    notifications: { draft: true, payment: true, marketing: false, inputRequired: true, delivery: true, ...row.notificationPreferences },
    language: p.language ?? 'vi', timezone: p.timezone ?? 'Asia/Saigon', experience: p.experience ?? '', portfolio: p.portfolio ?? '', skills: row.skills ?? [],
  }
}
