import { readStudioSettingsRaw, writeStudioSettings } from './settings-cas.server'
import { settingsFieldMutation } from './settings-cas'
import { z } from 'zod'
import { getPayloadClient } from '@/workos/lib/payload'
import type { ProfileView } from '@/workos/lib/profile'
import { APIError } from '../payload-lite'
import { checkProfileRead, parseProfile, profileActor, projectProfile } from './profile-policy'
import { productionSettings } from './production-planning-policy'

export async function getOwnProfile(targetId?: string): Promise<ProfileView> {
  const actor = await profileActor()
  if (targetId && targetId !== actor.id && actor.role !== 'admin') throw new APIError('Bạn không có quyền xem hồ sơ này.', 403)
  const payload = await getPayloadClient()
  const row = await payload.findByID({ collection: 'users', id: targetId || actor.id, overrideAccess: true, depth: 0 })
  checkProfileRead(actor, row)
  const settings = productionSettings((await payload.findGlobal({ slug: 'studio-settings', overrideAccess: true, depth: 0 })).productionPlanning)
  let avatarUrl: string | null = null
  if (row.profileAvatar) {
    const media = await payload.findByID({ collection: 'brand-media', id: row.profileAvatar, overrideAccess: true, depth: 0 })
    if (media.customer === row.id && media.storagePath) avatarUrl = await payload.signedUrl(media.storagePath, 300)
  }
  return { id: row.id, email: row.email ?? '', role: actor.id === row.id ? actor.role : row.role, readOnly: actor.id !== row.id, avatarUrl, data: projectProfile(row), capacity: settings.capacities[row.id] ?? settings.defaultCapacity, workingHours: `${settings.startHour}:00–${settings.endHour}:00 · ${settings.workDays.map(d => d === 0 ? 'CN' : `T${d + 1}`).join(', ')} (Việt Nam)` }
}
export async function saveOwnProfile(input: unknown) {
  const actor = await profileActor()
  const data = parseProfile(input)
  const payload = await getPayloadClient()
  if (actor.role !== 'customer') {
    const services = await payload.find({ collection: 'services', overrideAccess: true, depth: 0, limit: 0 })
    if (data.skills.some(code => !services.docs.some(s => s.code === code))) throw new APIError('Kỹ năng phải thuộc danh mục dịch vụ.', 400)
  }
  const { name, phone, businessName, taxId, industry, notifications, skills, ...details } = data
  // The target is always the authenticated user; no identity or privilege field comes from input.
  await payload.update({ collection: 'users', id: actor.id, data: { name, phone, notificationPreferences: notifications, profileDetails: details,
    ...(actor.role === 'customer' ? { businessName, taxId, industry } : { skills }),
  }, user: actor, overrideAccess: true, depth: 0 })
  return { ok: true as const }
}
export async function saveOwnCapacity(value: number) {
  const actor = await profileActor()
  if (!['admin', 'manager', 'finance', 'specialist'].includes(actor.role)) throw new APIError('Chỉ nhân sự được cập nhật sức chứa.', 403)
  const capacity = z.number().int().min(1).max(100).parse(value)
  const raw = await readStudioSettingsRaw()
  const settings = productionSettings(raw.productionPlanning)
  settings.capacities[actor.id] = capacity
  await writeStudioSettings([settingsFieldMutation(raw, 'productionPlanning', settings)])
  return { ok: true as const }
}
export async function uploadOwnAvatar(input: unknown) {
  const actor = await profileActor()
  const { dataUrl } = z.object({ dataUrl: z.string().max(2800000) }).strict().parse(input)
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl)
  if (!match) throw new APIError('Chọn ảnh PNG, JPEG hoặc WebP tối đa 2 MB.', 400)
  const bytes = Uint8Array.from(atob(match[2]), c => c.charCodeAt(0))
  if (!bytes.length || bytes.length > 2 * 1024 * 1024) throw new APIError('Ảnh tối đa 2 MB.', 400)
  const payload = await getPayloadClient()
  const media = await payload.create({ collection: 'brand-media', data: { customer: actor.id }, file: { data: bytes, mimetype: match[1], name: `${crypto.randomUUID()}.${match[1] === 'image/jpeg' ? 'jpg' : match[1].slice(6)}`, size: bytes.length }, overrideAccess: true, depth: 0 })
  await payload.update({ collection: 'users', id: actor.id, data: { profileAvatar: media.id }, overrideAccess: true, depth: 0 })
  return { ok: true as const }
}
