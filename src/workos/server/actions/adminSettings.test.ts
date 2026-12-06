import { beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), findGlobal: vi.fn(), rpc: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
vi.mock('../local-backend.server', () => ({ getBackendAdmin: async () => ({ rpc: m.rpc, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { data: current } }) }) }) }) }) }))
import { getAdminSettings, saveAdminSettings, checkPaymentSettings } from './adminSettings'
import { settingsSections, sectionValues, type SettingsSection } from '@/workos/lib/admin-settings'
let current: Record<string, unknown>
beforeEach(() => {
  vi.clearAllMocks(); current = {}
  m.currentUser.mockResolvedValue({ id: 'admin', collection: 'users', role: 'admin', active: true })
  m.findGlobal.mockImplementation(async () => current)
  m.rpc.mockImplementation(async (_fn, { p_changes: [change] }) => { current = { ...current, ...change.patch, settingsAudit: [...(current.settingsAudit as unknown[] ?? []), change.audit] }; return { data: current } })
})
for (const section of Object.keys(settingsSections) as SettingsSection[]) it(`persists ${section} with before/after in one global write`, async () => {
  const expected = sectionValues(section, {})
  const name = Object.keys(expected)[0], value = expected[name]
  const values = { ...expected, [name]: typeof value === 'number' ? value + 1 : typeof value === 'boolean' ? !value : typeof value === 'object' ? { draft: false, payment: true, marketing: true } : name === 'gateway' ? 'SePay' : 'Studio B' }
  const result = await saveAdminSettings({ section, expected, values })
  expect(result.sections[section]).toEqual(values)
  expect(result.audit).toHaveLength(1)
  expect(result.audit[0]).toMatchObject({ actor: 'admin', before: expected, after: values, section })
  expect(m.rpc).toHaveBeenCalledTimes(1)
  expect(m.rpc).toHaveBeenCalledWith('workos_settings_cas', { p_changes: [expect.objectContaining({ section, patch: values, expected: Object.fromEntries(Object.keys(expected).map(key => [key, null])) })] })
  await saveAdminSettings({ section, expected, values })
  expect(m.rpc).toHaveBeenCalledTimes(1)
})
it('rejects unauthorized, invalid, stale and unknown requests without writing', async () => {
  const expected = sectionValues('bao-gia', {})
  await expect(saveAdminSettings({ section: 'bao-gia', expected, values: { ...expected, depositPct: NaN } })).rejects.toThrow()
  await expect(saveAdminSettings({ section: 'bao-gia', expected: {}, values: expected })).rejects.toThrow('đã thay đổi')
  await expect(saveAdminSettings({ section: '__proto__', expected: {}, values: {} })).rejects.toThrow('không hợp lệ')
  m.currentUser.mockResolvedValue({ id: 'c', role: 'customer' })
  await expect(getAdminSettings()).rejects.toThrow('không có quyền')
  expect(m.rpc).not.toHaveBeenCalled()
})
it('does not export arbitrary global fields or secret values', async () => {
  current = { privateValue: 'never-export', productionPlanning: { internal: true } }
  const result = await getAdminSettings()
  expect(JSON.stringify(result)).not.toContain('never-export')
  expect(result.sections).not.toHaveProperty('productionPlanning')
  expect((await checkPaymentSettings()).message).toContain('chưa gọi API')
})

it('persists the editable AI cost section and rejects invalid bounds with a Vietnamese error', async () => {
  const section = 'ai-chi-phi'
  const expected = sectionValues(section, {})
  await expect(saveAdminSettings({ section, expected, values: { ...expected, usdVndRate: 9999 } })).rejects.toMatchObject({ status: 400, message: expect.stringContaining('Tỷ giá tối thiểu') })
  expect(m.rpc).not.toHaveBeenCalled()
  const values = { ...expected, monthlyAiBudgetUsd: 1.25, aiAlertPcts: [80, 50, 100], aiHardStop: true, usdVndRate: 25_500 }
  expect((await saveAdminSettings({ section, expected, values })).sections[section]).toMatchObject({ ...values, aiAlertPcts: [50, 80, 100] })
})

it('propagates a concurrent section conflict without a legacy write', async () => {
  m.rpc.mockResolvedValueOnce({ error: { code: '40001', message: 'Cài đặt đã thay đổi.' } })
  const expected = sectionValues('bao-gia', {})
  await expect(saveAdminSettings({ section: 'bao-gia', expected, values: { ...expected, depositPct: 70 } })).rejects.toMatchObject({ status: 409 })
})
