import type { SettingsAudit, SettingsSection } from '@/workos/lib/admin-settings'

type Row = Record<string, unknown>
type Audit = Omit<SettingsAudit, 'section'> & { section: SettingsSection | 'agentDefaults' }
export type SettingsMutation = {
  section: Audit['section'] | 'productionPlanning' | 'notificationOutbox'
  scope?: string
  expected: Row
  patch: Row
  audit?: Audit
}

export function sectionMutation(raw: Row, audit: SettingsAudit, patch: Row = audit.after): SettingsMutation {
  return { section: audit.section, expected: Object.fromEntries(Object.keys(audit.before).map(key => [key, raw[key] ?? null])), patch, audit }
}

export function agentDefaultMutation(raw: Row, scope: string, agent: string, actor: string): SettingsMutation {
  const before = { [scope]: (raw.agentDefaults as Row | undefined)?.[scope] ?? null }
  const after = { [scope]: agent }
  return { section: 'agentDefaults', scope, expected: before, patch: after,
    audit: { id: crypto.randomUUID(), actor, at: new Date().toISOString(), section: 'agentDefaults', before, after } }
}

export function settingsFieldMutation(raw: Row, section: 'productionPlanning' | 'notificationOutbox', value: unknown): SettingsMutation {
  return { section, expected: { [section]: raw[section] ?? null }, patch: { [section]: value } }
}

export function planSettingsCas(raw: Row, changes: SettingsMutation[], equal: (left: unknown, right: unknown) => boolean): Row {
  let next = raw
  for (const change of changes) {
    const values = change.section === 'agentDefaults' ? (next.agentDefaults as Row | undefined) ?? {} : next
    if (Object.entries(change.patch).every(([key, value]) => equal(values[key] ?? null, value))) continue
    if (Object.entries(change.expected).some(([key, value]) => !equal(values[key] ?? null, value))) throw new Error('Cài đặt đã thay đổi. Tải lại trước khi lưu.')
    if (!change.audit && change.section !== 'productionPlanning' && change.section !== 'notificationOutbox') throw new Error('Thiếu nhật ký cài đặt.')
    next = change.section === 'agentDefaults' ? { ...next, agentDefaults: { ...values, ...change.patch } } : { ...next, ...change.patch }
    if (change.audit) {
      const audit = next.settingsAudit ?? []
      if (!Array.isArray(audit)) throw new Error('Nhật ký cài đặt không hợp lệ.')
      next = { ...next, settingsAudit: [...audit, change.audit].slice(-200) }
    }
  }
  return next
}
