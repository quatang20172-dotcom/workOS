import { beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), findGlobal: vi.fn(), updateGlobal: vi.fn() }))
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
  m.updateGlobal.mockImplementation(async ({ data }) => data)
})
it('preserves the existing settings action payload and global access checks', async () => {
  expect(await updateManagedSettings(input)).toMatchObject({ ok: true, settings: input })
  expect(m.updateGlobal).toHaveBeenCalledWith(expect.objectContaining({ slug: 'studio-settings', data: expect.objectContaining(input), overrideAccess: false }))
})
it('persists business support and notification defaults through the same global', async () => {
  const extra = { taxId: ' 0123456789 ', supportContact: ' support@example.com ', notificationDefaults: { draft: false, payment: true, marketing: false } }
  expect(await updateManagedSettings({ ...input, ...extra })).toMatchObject({ ok: true, settings: { taxId: '0123456789', supportContact: 'support@example.com', notificationDefaults: extra.notificationDefaults } })
})
it('denies unprivileged specialists before writing', async () => {
  m.currentUser.mockResolvedValue({ id: 's', collection: 'users', role: 'specialist' })
  expect(await updateManagedSettings(input)).toMatchObject({ ok: false })
  expect(m.updateGlobal).not.toHaveBeenCalled()
})
