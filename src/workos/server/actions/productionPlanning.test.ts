import { beforeEach, expect, it, vi } from 'vitest'
import { defaultProductionSettings } from '../collections/production-planning-policy'

const m = vi.hoisted(() => ({
  currentUser: vi.fn(), find: vi.fn(), findGlobal: vi.fn(), findByID: vi.fn(), update: vi.fn(), writeSettings: vi.fn(),
}))
vi.mock('../collections/settings-cas.server', () => ({ readStudioSettingsRaw: m.findGlobal, writeStudioSettings: m.writeSettings }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
import { assignProductionOrder, getProductionPlanning, saveProductionSettings } from './productionPlanning'

let db: Record<string, Record<string, unknown>[]>
beforeEach(() => {
  vi.resetAllMocks()
  m.currentUser.mockResolvedValue({ id: 'admin', collection: 'users', role: 'admin' })
  db = {
    users: [{ id: 's', name: 'An', role: 'specialist', active: true, skills: ['logo'], email: 'private-email', password: 'private-password' }],
    services: [{ id: 'svc', code: 'logo', name: 'Logo', slaDays: 1 }],
    orders: [{ id: 'o', code: 'AIS-1', status: 'active', jobState: 'running', service: 'svc', reviewer: 's', dueAt: '2099-12-31', brief: 'private-brief' }],
    payments: [{ order: 'o', kind: 'deposit', status: 'paid', paidAt: '2020-01-01', gatewayReference: 'private-gateway' }],
  }
  m.find.mockImplementation(async ({ collection }) => ({ docs: db[collection] ?? [] }))
  m.findGlobal.mockResolvedValue({})
  m.findByID.mockResolvedValue(db.users[0])
  m.writeSettings.mockResolvedValue({})
  m.update.mockResolvedValue({})
})
it('returns only planning projections, default config and suggestions excluding the current job', async () => {
  const before = JSON.stringify(db)
  const result = await getProductionPlanning('AIS-1')
  expect(result.settings.defaultCapacity).toBe(5)
  expect(result.staff[0]).toMatchObject({ points: 2, count: 1 })
  expect(result.suggestions[0]).toMatchObject({ id: 's', points: 0, skilled: true })
  expect(result.canAssign).toBe(true)
  expect(JSON.stringify(result)).not.toMatch(/private-|email|password|gatewayReference|brief/)
  expect(JSON.stringify(db)).toBe(before)
  expect(m.update).not.toHaveBeenCalled()
})
it('starts the planning reads without waiting for studio settings', async () => {
  let resolveSettings!: (value: object) => void
  m.findGlobal.mockReturnValueOnce(new Promise<object>(resolve => { resolveSettings = resolve }))
  const result = getProductionPlanning()
  try {
    await vi.waitFor(() => {
      expect(m.findGlobal).toHaveBeenCalledTimes(1)
      expect(m.find.mock.calls.map(([args]) => args.collection)).toEqual(['services', 'users', 'orders', 'payments'])
    })
  } finally {
    resolveSettings({})
    await result
  }
})
it('checks read permissions before reading the database', async () => {
  for (const user of [null, { id: 'x', collection: 'users', role: 'customer' }, { id: 's', collection: 'users', role: 'specialist', permissions: [] }, { id: 'a', collection: 'users', role: 'admin', active: false }]) {
    m.currentUser.mockResolvedValue(user)
    await expect(getProductionPlanning()).rejects.toThrow()
  }
  expect(m.find).not.toHaveBeenCalled()
})
it('allows read-only staff to see planning but not assign or configure', async () => {
  m.currentUser.mockResolvedValue({ id: 's', collection: 'users', role: 'specialist', permissions: ['work.read'] })
  expect(await getProductionPlanning()).toMatchObject({ canAssign: false, canConfigure: false })
  await expect(assignProductionOrder('AIS-1', 's')).rejects.toThrow('quyền')
  await expect(saveProductionSettings(defaultProductionSettings())).rejects.toThrow('quyền')
  expect(m.update).not.toHaveBeenCalled()
  expect(m.writeSettings).not.toHaveBeenCalled()
})
it('settings-only users never read orders or payment evidence', async () => {
  m.currentUser.mockResolvedValue({ id: 's', collection: 'users', role: 'specialist', permissions: ['settings.manage'] })
  expect((await getProductionPlanning()).orders).toEqual([])
  expect(m.find).not.toHaveBeenCalledWith(expect.objectContaining({ collection: 'orders' }))
  expect(m.find).not.toHaveBeenCalledWith(expect.objectContaining({ collection: 'payments' }))
})
it('writes only the validated planning JSON to the existing global', async () => {
  const settings = { ...defaultProductionSettings(), capacities: { s: 7 }, serviceSizes: { logo: 'L' as const } }
  await saveProductionSettings(settings)
  expect(m.writeSettings).toHaveBeenCalledWith([{ section: 'productionPlanning', expected: { productionPlanning: null }, patch: { productionPlanning: settings } }])
  m.writeSettings.mockClear()
  await expect(saveProductionSettings({ ...settings, defaultCapacity: NaN })).rejects.toThrow('chưa hợp lệ')
  expect(m.writeSettings).not.toHaveBeenCalled()
})
it('assigns only an active specialist to an open order with collection access enabled', async () => {
  await assignProductionOrder('AIS-1', 's')
  expect(m.update).toHaveBeenCalledWith(expect.objectContaining({
    collection: 'orders', id: 'o', data: { reviewer: 's' }, overrideAccess: false,
  }))
  m.update.mockClear()
  for (const person of [{ role: 'specialist', active: false }, { role: 'customer', active: true }]) {
    m.findByID.mockResolvedValue(person)
    await expect(assignProductionOrder('AIS-1', 's')).rejects.toThrow('không hoạt động')
  }
  db.orders[0].status = 'canceled'
  await expect(assignProductionOrder('AIS-1', 's')).rejects.toThrow('không còn')
  db.orders = []
  await expect(assignProductionOrder('missing', 's')).rejects.toThrow('không còn')
  expect(m.update).not.toHaveBeenCalled()
})
