import { expect, it } from 'vitest'
import { settingsSections, sectionValues, type SettingsSection } from '@/workos/lib/admin-settings'
import { settingsChange } from './admin-settings-policy'
for (const section of Object.keys(settingsSections) as SettingsSection[]) {
  it(`validates defaults and records only ${section}`, () => {
    const defaults = sectionValues(section, {})
    expect(settingsSections[section].schema.safeParse(defaults).success).toBe(true)
    expect(settingsChange(section, {}, defaults, defaults, 'admin')).toBeNull()
    const name = Object.keys(defaults)[0]
    const value = defaults[name]
    const changed = { ...defaults, [name]: typeof value === 'number' ? value + 1 : typeof value === 'boolean' ? !value : typeof value === 'object' ? { draft: false, payment: true, marketing: true } : name === 'gateway' ? 'SePay' : 'Studio B' }
    const audit = settingsChange(section, { secret: 'hidden' }, changed, defaults, 'admin')!
    expect(audit).toMatchObject({ section, actor: 'admin', before: defaults, after: changed })
    expect(Number.isFinite(Date.parse(audit.at))).toBe(true)
    expect(audit.before).not.toHaveProperty('secret')
    expect(() => settingsChange(section, changed, defaults, defaults, 'admin')).toThrow('đã thay đổi')
  })
}
it('rejects nonfinite, out of range, unsafe logo URL and invalid tax code', () => {
  for (const value of [NaN, Infinity, -1, 101]) expect(settingsSections['bao-gia'].schema.safeParse({ depositPct: value }).success).toBe(false)
  expect(settingsSections['doanh-nghiep'].schema.safeParse({ logoUrl: 'javascript:alert(1)' }).success).toBe(false)
  expect(settingsSections['hoa-don'].schema.safeParse({ taxId: 'abc' }).success).toBe(false)
})
