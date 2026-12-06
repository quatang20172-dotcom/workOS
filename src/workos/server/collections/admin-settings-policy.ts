import { settingsSections, sectionValues, type SettingsSection, type SettingsAudit } from '@/workos/lib/admin-settings'
import { APIError } from '../payload-lite'
export function settingsChange(section: SettingsSection, current: Record<string, unknown>, values: Record<string, unknown>, expected: Record<string, unknown>, actor: string): SettingsAudit | null {
  const before = sectionValues(section, current)
  if (Object.keys(before).some(key => JSON.stringify(before[key]) !== JSON.stringify(expected[key]))) throw new APIError('Cài đặt đã thay đổi. Tải lại trước khi lưu.', 409)
  const parsed = settingsSections[section].schema.safeParse(values)
  if (!parsed.success) {
    if (section === 'ai-chi-phi') throw new APIError(`Cài đặt chi phí AI chưa hợp lệ: ${parsed.error.issues[0].message}`, 400)
    throw parsed.error
  }
  const after = parsed.data as Record<string, unknown>
  if (section === 'phap-ly' && ['legalTerms', 'legalPrivacy', 'legalRefund'].some(key => before[key] !== after[key]) && before.legalVersion === after.legalVersion) throw new APIError('Vui lòng đổi phiên bản khi sửa nội dung pháp lý.', 400)
  if (Object.keys(before).every(key => JSON.stringify(before[key]) === JSON.stringify(after[key]))) return null
  return { id: crypto.randomUUID(), actor, at: new Date().toISOString(), section, before, after }
}
