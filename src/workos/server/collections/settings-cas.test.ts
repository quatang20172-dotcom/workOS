import { expect, it } from 'vitest'
import { agentDefaultMutation, planSettingsCas, sectionMutation } from './settings-cas'
import { settingsChange } from './admin-settings-policy'
import { sectionValues } from '@/workos/lib/admin-settings'

const apply = (current: Record<string, unknown>, ...changes: Parameters<typeof planSettingsCas>[1]) => planSettingsCas(current, changes, (left, right) => JSON.stringify(left) === JSON.stringify(right))

it('merges concurrent distinct sections and scopes, but rejects a stale divergent scope', () => {
  const raw = { agentDefaults: { '*:quality': 'q' }, unrelated: 'keep' }
  const before = sectionValues('bao-gia', raw)
  const audit = settingsChange('bao-gia', raw, { ...before, depositPct: 55 }, before, 'admin')!
  const pricing = sectionMutation(raw, audit)
  const agent = agentDefaultMutation(raw, 'logo:production', 'writer', 'manager')
  const second = agentDefaultMutation(raw, 'post:production', 'designer', 'manager')
  const saved = apply(raw, pricing, agent, second)
  expect(saved).toMatchObject({ agentDefaults: { '*:quality': 'q', 'logo:production': 'writer', 'post:production': 'designer' }, unrelated: 'keep', depositPct: 55 })
  expect(saved.settingsAudit).toHaveLength(3)
  expect(apply(saved, pricing, agent, second)).toBe(saved)
  expect(() => apply(saved, agentDefaultMutation(raw, 'logo:production', 'other', 'manager'))).toThrow('đã thay đổi')
})

it('does not mutate the live document when a later section or audit fails', () => {
  const raw = { agentDefaults: { '*:quality': 'q' }, settingsAudit: [] }
  const agent = agentDefaultMutation(raw, 'logo:production', 'writer', 'manager')
  expect(() => apply(raw, agent, { ...agent, patch: { 'logo:production': 'different' } })).toThrow('đã thay đổi')
  expect(raw).toEqual({ agentDefaults: { '*:quality': 'q' }, settingsAudit: [] })
  expect(() => apply({ ...raw, settingsAudit: {} }, agent)).toThrow('Nhật ký')
})
