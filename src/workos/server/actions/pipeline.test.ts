import { beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
import { getPipeline } from './pipeline'

beforeEach(() => {
  vi.resetAllMocks()
  m.currentUser.mockResolvedValue({ id: 'u', role: 'specialist', collection: 'users', permissions: ['work.read'] })
  const db: Record<string, Record<string, unknown>[]> = {
    orders: [{ id: 'o', code: 'AIS-1', service: 's', reviewer: 'u', status: 'active', jobState: 'running', total: 1000000, brief: 'private-brief', internalNote: 'private-note' }],
    services: [{ id: 's', name: 'Logo' }], users: [{ id: 'u', name: 'An', email: 'private-email', password: 'private-password' }],
    'agent-configs': [{ id: 'a', systemPrompt: 'private-system' }],
  }
  m.find.mockImplementation(async ({ collection }) => ({ docs: db[collection] ?? [] }))
})
it('returns a read-only projection through the existing action boundary', async () => {
  const result = await getPipeline()
  expect(result).toMatchObject({ canManage: false, canApprove: false, canRun: false })
  expect(result.cards[0]).toMatchObject({ code: 'AIS-1', assigneeName: 'An', serviceName: 'Logo', value: 1000000 })
  expect(JSON.stringify(result)).not.toContain('private-')
})
it('rejects customers, inactive users and staff without work.read before querying any table', async () => {
  for (const user of [null, { collection: 'users', role: 'customer' }, { collection: 'users', role: 'specialist', permissions: [] }, { collection: 'users', role: 'admin', active: false }]) {
    m.currentUser.mockResolvedValue(user)
    await expect(getPipeline()).rejects.toThrow()
  }
  expect(m.find).not.toHaveBeenCalled()
})
