import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), findGlobal: vi.fn(), find: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
import { getModules } from './modules'

beforeEach(() => {
  vi.clearAllMocks()
  m.findGlobal.mockResolvedValue({})
  m.currentUser.mockResolvedValue({ id: 'staff', role: 'manager', active: true, permissions: ['agents.read'] })
  m.find.mockImplementation(async ({ collection }: { collection: string }) => ({ docs:
    collection === 'runtime-configs' ? [{ id: 'cloud', kind: 'agentrun' }, { id: 'local', kind: 'lovable' }] :
    collection === 'agent-configs' ? [{ id: 'mai', runtime: 'cloud' }, { id: 'lan', runtime: 'local' }] : [] }))
})
afterEach(() => vi.unstubAllEnvs())

it('projects the enforced AgentRun USD cap only for agents using that runtime', async () => {
  vi.stubEnv('AGENTRUN_MAX_COST_USD', '2')
  expect((await getModules()).runCostCapsUsd).toEqual({ mai: 2 })
  vi.stubEnv('AGENTRUN_MAX_COST_USD', '99')
  expect((await getModules()).runCostCapsUsd).toEqual({ mai: 5 })
})

it('does not expose the cap projection to a customer', async () => {
  m.currentUser.mockResolvedValue({ id: 'customer', role: 'customer', active: true })
  const result = await getModules()
  expect(result.runCostCapsUsd).toBeUndefined()
  expect(result.agents).toEqual([])
})

it('projects all 30-day runs before applying the shared history display limit', async () => {
  const runs = Array.from({ length: 130 }, (_, i) => ({ id: `r-${i}`, agent: 'mai', createdAt: new Date().toISOString(), status: 'completed', remoteCostUsd: 1 }))
  m.findGlobal.mockResolvedValue({ agentDefaults: { 'post:production': 'mai' } })
  m.find.mockImplementation(async ({ collection }) => ({ docs: collection === 'agent-configs' ? [{ id: 'mai', runtime: 'r' }] : collection === 'agent-runs' ? runs : [] }))
  const result = await getModules()
  expect(result.agentDefaults).toEqual({ 'post:production': 'mai' })
  expect(result.agentSummaries?.mai).toMatchObject({ runs: 130, usd: 130, unknown: 0 })
  expect(result.runs).toHaveLength(100)
})
