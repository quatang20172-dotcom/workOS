import { readStudioSettingsRaw, writeStudioSettings } from '../collections/settings-cas.server'
import { sectionMutation } from '../collections/settings-cas'
import { z } from 'zod'
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import { settingsSections, sectionValues, type SettingsSection, type SettingsAudit } from '@/workos/lib/admin-settings'
import { APIError } from '../payload-lite'
import { settingsChange } from '../collections/admin-settings-policy'
async function context() {
  const user = await appAuth.currentUser()
  if (!user || user.active === false || !hasStaffPermission(user as never, 'settings.manage')) throw new APIError('Bạn không có quyền quản lý cài đặt.', 403)
  return { user, payload: await getPayloadClient() }
}
export async function getAdminSettings() {
  const { user, payload } = await context()
  const current = await payload.findGlobal({ slug: 'studio-settings', user, overrideAccess: false, depth: 0 })
  return { sections: Object.fromEntries((Object.keys(settingsSections) as SettingsSection[]).map(key => [key, sectionValues(key, current)])), audit: (current.settingsAudit ?? []) as SettingsAudit[], configured: { payOS: Boolean(process.env.PAYOS_CHECKSUM_KEY), SePay: Boolean(process.env.SEPAY_API_KEY) } }
}
export async function saveAdminSettings(input: unknown) {
  const { user } = await context()
  const data = z.object({ section: z.string(), values: z.record(z.string(), z.unknown()), expected: z.record(z.string(), z.unknown()) }).parse(input)
  if (!Object.hasOwn(settingsSections, data.section)) throw new APIError('Mục cài đặt không hợp lệ.', 400)
  const section = data.section as SettingsSection
  const current = await readStudioSettingsRaw()
  const desired = settingsSections[section].schema.safeParse(data.values)
  const live = sectionValues(section, current)
  if (desired.success && Object.keys(live).every(key => Object.hasOwn(data.expected, key)) && JSON.stringify(live) === JSON.stringify(desired.data)) return getAdminSettings()
  const change = settingsChange(section, current, data.values, data.expected, user.id)
  if (change) await writeStudioSettings([sectionMutation(current, change)])
  return getAdminSettings()
}
export async function checkPaymentSettings() {
  const result = await getAdminSettings()
  return { configured: result.configured, message: 'Chỉ kiểm tra khóa webhook trên máy chủ; chưa gọi API nhà cung cấp hoặc thử giao dịch.' }
}
