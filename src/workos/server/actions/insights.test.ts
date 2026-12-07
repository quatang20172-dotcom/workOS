import { beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findGlobal: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
import { getQualityScorecard } from './insights'

const docs: Record<string, unknown[]> = {
  orders: [{ id: 'o1', code: 'AIS-1', brand: 'Mộc', service: 's1', reviewer: 'u1', status: 'active', jobState: 'client_review', createdAt: '2026-12-01T00:00:00Z' }],
  'review-rounds': [{ id: 'r1', order: 'o1', version: 1, stage: 'client', status: 'approved', createdAt: '2026-12-03T00:00:00Z', decidedAt: '2026-12-04T00:00:00Z', acceptance: { secret: 'x' } }, { id: 'bad', order: 'o1', stage: 'other', createdAt: '2026-12-03T00:00:00Z' }],
  payments: [{ id: 'p1', order: 'o1', kind: 'deposit', status: 'paid', paidAt: '2026-12-02T00:00:00Z' }],
  'agent-runs': [{ id: 'run', order: 'o1', agent: 'mai', agentName: 'Mai', status: 'completed', createdAt: '2026-12-02T01:00:00Z', remoteCostUsd: 0.25, input: 'private brief', output: 'draft' }, { id: 'run2', agent: 'mai', agentName: 'Mai', status: 'failed', createdAt: '2026-12-02T01:00:00Z', remoteCostUsd: -1 }],
  users: [{ id: 'u1', name: 'Lan', email: 'lan@example.test' }],
  services: [{ id: 's1', name: 'Logo', code: 'logo' }],
}
beforeEach(() => {
  vi.clearAllMocks()
  m.find.mockImplementation(async ({ collection }: { collection: string }) => ({ docs: docs[collection] ?? [] }))
  m.findGlobal.mockResolvedValue({ usdVndRate: 26_000 })
})

it('denies staff without reports, agents or team permission before reading data', async () => {
  m.currentUser.mockResolvedValue({ id: 'x', role: 'specialist', permissions: ['work.read'], collection: 'users', active: true })
  await expect(getQualityScorecard()).rejects.toThrow('không có quyền')
  expect(m.find).not.toHaveBeenCalled()
})

it('returns normalized facts without run prompts, outputs or review secrets', async () => {
  m.currentUser.mockResolvedValue({ id: 'admin', role: 'admin', collection: 'users', active: true })
  const f = await getQualityScorecard()
  expect(f.usdVndRate).toBe(26_000)
  expect(f.orders[0]).toMatchObject({ id: 'o1', code: 'AIS-1', serviceName: 'Logo', reviewerName: 'Lan', startedAt: Date.parse('2026-12-02T00:00:00Z') })
  expect(f.rounds).toEqual([{ order: 'o1', version: 1, stage: 'client', status: 'approved', createdAt: Date.parse('2026-12-03T00:00:00Z'), decidedAt: Date.parse('2026-12-04T00:00:00Z') }])
  expect(f.runs).toEqual([
    { order: 'o1', agent: 'mai', agentName: 'Mai', status: 'completed', createdAt: Date.parse('2026-12-02T01:00:00Z'), costUsd: 0.25 },
    { order: null, agent: 'mai', agentName: 'Mai', status: 'failed', createdAt: Date.parse('2026-12-02T01:00:00Z'), costUsd: null },
  ])
  expect(JSON.stringify(f)).not.toMatch(/private brief|draft|secret|lan@example/)
})
