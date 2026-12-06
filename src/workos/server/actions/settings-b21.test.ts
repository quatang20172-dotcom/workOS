import { beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), findGlobal: vi.fn(), writeSettings: vi.fn() }))
vi.mock('../collections/settings-cas.server', () => ({ readStudioSettingsRaw: m.findGlobal, writeStudioSettings: m.writeSettings }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
import { updateManagedSettings } from './staff'
const input = {
  depositPct: 60, smallOrder: 500000, extraRevision: 200000, qrTtlMin: 15,
  quoteTtlH: 24, modelBudgetPct: 12, gateway: 'payOS' as const,
  bankName: 'Bank', bankAccount: '123456', accountName: 'STUDIO',
  businessName: 'Studio', hours: '8–21', aiEnabled: true,
}
beforeEach(() => {
  vi.resetAllMocks()
  m.currentUser.mockResolvedValue({ id: 'admin', collection: 'users', role: 'admin' })
  m.findGlobal.mockResolvedValue({})
  m.writeSettings.mockImplementation(async changes => Object.assign({}, ...changes.map((change: { patch: object }) => change.patch)))
})
it('preserves the existing settings action payload and global access checks', async () => {
  expect(await updateManagedSettings(input)).toMatchObject({ ok: true, settings: input })
  expect(m.writeSettings).toHaveBeenCalledWith(expect.arrayContaining([expect.objectContaining({ section: 'bao-gia', patch: { depositPct: 60, smallOrder: 500000, extraRevision: 200000, quoteTtlH: 24 } })]))
})
it('persists business support and notification defaults through the same global', async () => {
  const extra = { taxId: ' 0123456789 ', supportContact: ' support@example.com ', notificationDefaults: { draft: false, payment: true, marketing: false } }
  expect(await updateManagedSettings({ ...input, ...extra })).toMatchObject({ ok: true, settings: { taxId: '0123456789', supportContact: 'support@example.com', notificationDefaults: extra.notificationDefaults } })
})
it('denies unprivileged specialists before writing', async () => {
  m.currentUser.mockResolvedValue({ id: 's', collection: 'users', role: 'specialist' })
  expect(await updateManagedSettings(input)).toMatchObject({ ok: false })
  expect(m.writeSettings).not.toHaveBeenCalled()
})

it('validates and returns the Studio budget and exchange-rate boundaries', async () => {
  const extra = { monthlyAiBudgetUsd: 10_000, aiAlertPcts: [100, 1, 80, 80], aiHardStop: true, usdVndRate: 40_000 }
  expect(await updateManagedSettings({ ...input, ...extra })).toMatchObject({ ok: true, settings: { ...extra, aiAlertPcts: [1, 80, 100] } })
  expect(await updateManagedSettings({ ...input, monthlyAiBudgetUsd: 0, usdVndRate: 10_000 })).toMatchObject({ ok: true })
})

it.each([
  { monthlyAiBudgetUsd: -1 }, { monthlyAiBudgetUsd: 10_001 }, { monthlyAiBudgetUsd: Infinity },
  { usdVndRate: 9_999 }, { usdVndRate: 40_001 }, { usdVndRate: 25_500.5 },
  { aiAlertPcts: [] }, { aiAlertPcts: [0] }, { aiAlertPcts: [101] }, { aiAlertPcts: [12.3] },
  { aiAlertPcts: Array.from({ length: 101 }, () => 50) },
  { aiAlertPcts: ['50'] } as unknown as { aiAlertPcts: number[] },
  { aiHardStop: 'true' } as unknown as { aiHardStop: boolean },
])('rejects an invalid AI setting before writing: %o', async extra => {
  expect(await updateManagedSettings({ ...input, ...extra })).toMatchObject({ ok: false, error: expect.stringMatching(/[À-ỹ]/u) })
  expect(m.writeSettings).not.toHaveBeenCalled()
})
