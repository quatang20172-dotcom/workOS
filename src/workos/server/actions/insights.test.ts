import { beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findGlobal: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
import { getClientHealth, getQualityScorecard } from './insights'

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

it('denies client health without customers.read before reading data', async () => {
  m.currentUser.mockResolvedValue({ id: 'x', role: 'specialist', permissions: ['reports.read'], collection: 'users', active: true })
  await expect(getClientHealth()).rejects.toThrow('không có quyền')
  m.currentUser.mockResolvedValue({ id: 'c', role: 'customer', collection: 'customers', active: true })
  await expect(getClientHealth()).rejects.toThrow('đăng nhập')
  expect(m.find).not.toHaveBeenCalled()
})

it('returns client health facts for customers only, without feedback comments or payment details', async () => {
  m.currentUser.mockResolvedValue({ id: 'staff', role: 'specialist', permissions: ['customers.read'], collection: 'users', active: true })
  const t = (s: string) => Date.parse(s)
  m.find.mockImplementation(async ({ collection }: { collection: string }) => ({ docs: ({
    users: [{ id: 'u1', name: 'Lan', role: 'specialist' }, { id: 'c1', name: 'An', businessName: 'Mộc An', role: 'customer', email: 'an@example.test' }],
    orders: [{ id: 'o1', code: 'AIS-1', customer: 'c1', status: 'completed', createdAt: '2026-11-01T00:00:00Z', completedAt: '2026-11-05T00:00:00Z', feedback: { rating: 2, comment: 'private complaint', submittedAt: '2026-11-06T00:00:00Z' } }, { id: 'o2', customer: { id: 'c1' }, status: 'active', createdAt: '2026-12-01T00:00:00Z', feedback: { rating: 9 } }],
    payments: [{ id: 'p1', customer: 'c1', kind: 'deposit', status: 'paid', amount: 5000000, providerRef: 'secret-ref', createdAt: '2026-11-01T00:00:00Z', paidAt: '2026-11-02T00:00:00Z', expiresAt: '2026-11-03T00:00:00Z' }, { id: 'p2', customer: 'c1', kind: 'plan', status: 'pending', createdAt: '2026-11-01T00:00:00Z' }],
    'review-rounds': [{ id: 'r1', order: 'o1', stage: 'client', status: 'approved', createdAt: '2026-11-03T00:00:00Z', decidedAt: '2026-11-04T00:00:00Z' }, { id: 'r2', order: 'o1', stage: 'internal_qc', status: 'approved', createdAt: '2026-11-03T00:00:00Z' }, { id: 'r3', order: 'gone', stage: 'client', createdAt: '2026-11-03T00:00:00Z' }],
  } as Record<string, unknown[]>)[collection] ?? [] }))
  const f = await getClientHealth()
  expect(f.customers).toEqual([{ id: 'c1', name: 'Mộc An' }])
  expect(f.orders).toEqual([
    { customer: 'c1', code: 'AIS-1', status: 'completed', createdAt: t('2026-11-01T00:00:00Z'), completedAt: t('2026-11-05T00:00:00Z'), rating: 2, ratedAt: t('2026-11-06T00:00:00Z') },
    { customer: 'c1', code: 'o2', status: 'active', createdAt: t('2026-12-01T00:00:00Z'), completedAt: null, rating: null, ratedAt: null },
  ])
  expect(f.payments).toEqual([{ customer: 'c1', kind: 'deposit', status: 'paid', createdAt: t('2026-11-01T00:00:00Z'), paidAt: t('2026-11-02T00:00:00Z'), expiresAt: t('2026-11-03T00:00:00Z') }])
  expect(f.rounds).toEqual([{ customer: 'c1', status: 'approved', createdAt: t('2026-11-03T00:00:00Z'), decidedAt: t('2026-11-04T00:00:00Z') }])
  expect(JSON.stringify(f)).not.toMatch(/private complaint|secret-ref|5000000|Lan/)
})
