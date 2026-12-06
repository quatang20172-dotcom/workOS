import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findByID: vi.fn(), findGlobal: vi.fn(), create: vi.fn(), update: vi.fn(), rpc: vi.fn(), execute: vi.fn(), compare: vi.fn(), host: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
vi.mock('../local-backend.server', () => ({ getBackendAdmin: async () => ({ rpc: m.rpc }) }))
vi.mock('../document-safety.server', () => ({ compareDocument: m.compare, claimPublicChat: vi.fn() }))
vi.mock('../ai/external-runtime.server', () => ({ executeExternalRuntime: m.execute }))
vi.mock('../ai/runtime-network.server', () => ({ verifyRuntimeHost: m.host }))
vi.mock('../collections/brief-service.server', () => ({ executionBrief: async () => '' }))
vi.mock('../collections/brand-execution.server', () => ({ orderExecutionBrand: async () => '', brandAgentInput: (input: string) => input }))
import { chunkKnowledge, type KnowledgeSource } from '@/workos/lib/knowledge'
import { matches } from '../payload-lite'
import { knowledgeVersion, type Knowledge } from '@/workos/lib/modules'
import { getAgentRunAccount, publicSalesChat, runAgent } from './modules'

type Doc = { id: string; [key: string]: unknown }
let docs: Record<string, Doc[]>
function source(id: string, customerId?: string): KnowledgeSource {
  return { id, rootId: id, scope: customerId ? 'customer' : 'studio', ownerId: customerId ?? 'studio', customerId, agentIds: [], kind: 'text', title: 'Giá cà phê', body: 'Cà phê giá 30000 đồng', chunks: chunkKnowledge(id, 'Cà phê giá 30000 đồng'), status: 'approved', version: 1, createdBy: 'admin', updatedAt: '2026-12-05' }
}
beforeEach(() => {
  vi.resetAllMocks()
  for (const name of ['LOVABLE_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'AI_API_KEY', 'AGENTRUN_MAX_COST_USD', 'AGENTRUN_BASE_URL']) vi.stubEnv(name, '')
  vi.stubEnv('AGENTRUN_API_KEY', 'action-usage-fixture')
  vi.stubEnv('AGENTRUN_AGENT_ID', 'agent-1')
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('Unexpected fetch')))
  m.findGlobal.mockResolvedValue({})
  m.currentUser.mockResolvedValue({ id: 'admin', role: 'admin', collection: 'users', active: true })
  docs = {
    orders: [{ id: 'order', code: 'ORD', customer: 'a', brandKit: 'brand-a' }],
    'agent-configs': [{ id: 'writer', name: 'Writer', enabled: true, runtime: 'cloud', remoteAgentId: 'remote-writer', instructions: 'Write content', purpose: 'writing' }],
    'runtime-configs': [{ id: 'cloud', kind: 'agentrun', status: 'connected' }],
    'agent-runs': [],
    'knowledge-sources': [source('studio'), source('own', 'a'), source('foreign', 'b'), { ...source('pending', 'a'), status: 'proposed' }] as unknown as Doc[],
  }
  m.find.mockImplementation(async ({ collection, where }) => ({ docs: structuredClone((docs[collection] ?? []).filter(d => matches(d, where))) }))
  m.rpc.mockImplementation(async (_name, { p_run }) => { docs['agent-runs'].push(structuredClone(p_run)); return { data: true } })
  m.create.mockImplementation(async ({ collection, data }) => { (docs[collection] ??= []).push(structuredClone(data)); return data })
  m.update.mockImplementation(async ({ collection, id, data }) => { Object.assign(docs[collection].find(d => d.id === id)!, structuredClone(data)); return data })
  m.execute.mockResolvedValue({ text: 'Cà phê 30000 đồng [source:own] [source:invented]', runId: 'remote-run' })
})
it('passes only approved tenant chunks to AgentRun and snapshots the cited version', async () => {
  const result = await runAgent({ agent: 'writer', input: 'Giá cà phê?', orderCode: 'ORD' })
  const input = m.execute.mock.calls[0][1]
  expect(input.instructions).toContain('[source:own]')
  expect(input.instructions).not.toContain('[source:foreign]')
  expect(input.instructions).not.toContain('[source:pending]')
  expect(result.citedSourceIds).toEqual(['own'])
  expect(docs['agent-runs'][0]).toMatchObject({ status: 'completed', citedSourceIds: ['own'] })
  expect(result.knowledgeSnapshot?.find(h => h.sourceId === 'own')).toMatchObject({ version: 1, text: 'Cà phê giá 30000 đồng' })
  docs['knowledge-sources'][1].body = 'Changed after run'
  expect(result.knowledgeSnapshot?.find(h => h.sourceId === 'own')?.text).toBe('Cà phê giá 30000 đồng')
})
it('standalone runs have no customer context and cannot recall tenant knowledge', async () => {
  await runAgent({ agent: 'writer', input: 'Giá cà phê?' })
  expect(m.execute.mock.calls[0][1].instructions).toContain('[source:studio]')
  expect(m.execute.mock.calls[0][1].instructions).not.toContain('[source:own]')
})
it('rejects mixed customer order and work request before admission or dispatch', async () => {
  docs['work-requests'] = [{ id: 'work', agent: 'writer', customer: 'b' }]
  await expect(runAgent({ agent: 'writer', input: 'Giá cà phê?', orderCode: 'ORD', workRequest: 'work' })).rejects.toThrow('cùng khách hàng')
  expect(m.rpc).not.toHaveBeenCalled(); expect(m.execute).not.toHaveBeenCalled()
})

it('rejects an AgentRun reservation that exceeds the agent monthly USD cap before admission', async () => {
  docs['agent-configs'][0].monthlyCostLimitUsd = 1.25
  docs['agent-runs'] = [{ id: 'previous', agent: 'writer', status: 'canceled', createdAt: new Date().toISOString(), remoteCostUsd: .5 }]
  await expect(runAgent({ agent: 'writer', input: 'Create a draft' })).rejects.toMatchObject({ status: 429, message: expect.stringContaining('hạn mức chi phí USD') })
  expect(m.rpc).not.toHaveBeenCalled()
  expect(m.execute).not.toHaveBeenCalled()
})

it('rejects studio overspend using both public chat spend and in-flight workforce reservations', async () => {
  const at = new Date().toISOString()
  m.findGlobal.mockImplementationOnce(async () => {
    docs['agent-runs'].push({ id: 'pending', agent: 'other', status: 'running', createdAt: at, reservedCostUsd: 1, remoteCostUsd: .25 })
    return { monthlyAiBudgetUsd: 2, aiHardStop: true }
  })
  docs['ai-usage-events'] = [{ id: 'chat', at, source: 'public-chat', costUsd: .5 }]
  await expect(runAgent({ agent: 'writer', input: 'Create a draft' })).rejects.toMatchObject({ status: 429, message: expect.stringContaining('trần Studio') })
  expect(m.rpc).not.toHaveBeenCalled()
  expect(m.execute).not.toHaveBeenCalled()
})

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

it('passes the admitted reservation as the per-run provider cap', async () => {
  vi.stubEnv('AGENTRUN_MAX_COST_USD', '5')
  docs['agent-configs'][0].runBudgetUsd = 1.5
  await runAgent({ agent: 'writer', input: 'Create a draft' })
  expect(m.rpc).toHaveBeenCalledWith('workos_admit_agent_run', expect.objectContaining({ p_run: expect.objectContaining({ reservedCostUsd: 1.5 }) }))
  expect(m.execute).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ maxCostUsd: 1.5 }), expect.any(Function))
})

it.each(['agentrun', 'openai'] as const)('public chat gives the buyer a polite 429 without dispatching to %s when Studio is fully allocated', async provider => {
  if (provider === 'openai') vi.stubEnv('OPENAI_API_KEY', 'action-openai-fixture')
  m.currentUser.mockResolvedValue(null)
  m.findGlobal.mockResolvedValue({ monthlyAiBudgetUsd: 1, aiHardStop: true })
  const at = new Date().toISOString()
  const knowledge: Knowledge[] = [{ id: 'faq', kind: 'faq', status: 'approved', source: 'customer', title: 'Coffee', body: 'Coffee costs 30000 VND', updatedAt: at }]
  docs['sales-workspaces'] = [{ id: 'shop', customer: 'shop', name: 'Coffee', tone: 'Friendly', status: 'live', knowledge,
    test: { passed: 5, total: 5, version: knowledgeVersion(knowledge), at }, terms: { acceptedAt: at }, webEnabled: true }]
  docs['agent-runs'] = [{ id: 'pending', agent: 'other', status: 'running', createdAt: at, reservedCostUsd: 1, remoteCostUsd: .25 }]

  await expect(publicSalesChat({ customer: 'shop', text: 'How much?', conversation: '23454b38-701b-432e-a70f-89de29081ac8' })).rejects.toMatchObject({
    status: 429, message: 'Trợ lý của shop đang tạm nghỉ. Bạn vui lòng liên hệ trực tiếp với shop để được hỗ trợ nhé.',
  })
  expect(fetch).not.toHaveBeenCalled()
  expect(m.host).not.toHaveBeenCalled()
  expect(docs['knowledge-answers']).toBeUndefined()
  expect(docs['ai-usage-events']).toEqual([expect.objectContaining({ source: 'public-chat', customer: 'shop', provider, ok: false })])
})

it('returns low credit for an authorized account read and denies customers before connecting', async () => {
  const account = { monthly_cap_usd: 10, month_to_date_usd: 3, balance_usd: 1.5, hard_stop: true }
  vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ total_usd: 3, account })))
  m.currentUser.mockResolvedValueOnce({ id: 'shop', role: 'customer' })
  await expect(getAgentRunAccount()).rejects.toMatchObject({ status: 403 })
  expect(fetch).not.toHaveBeenCalled()
  await expect(getAgentRunAccount()).resolves.toEqual({ ok: true, total_usd: 3, account, lowCredit: true })
  expect(fetch).toHaveBeenCalledTimes(1)
})

it('admits an exact fit at both caps without double-counting reported cost in a reservation', async () => {
  const at = new Date().toISOString()
  docs['agent-configs'][0].monthlyCostLimitUsd = 1.25
  docs['agent-runs'] = [
    { id: 'previous', agent: 'writer', status: 'completed', createdAt: at, remoteCostUsd: .25 },
    { id: 'pending', agent: 'other', status: 'running', createdAt: at, reservedCostUsd: 1, remoteCostUsd: .5 },
  ]
  m.findGlobal.mockResolvedValue({ monthlyAiBudgetUsd: 2.25, aiHardStop: true })
  await expect(runAgent({ agent: 'writer', input: 'Create a draft' })).resolves.toMatchObject({ status: 'completed' })
  expect(m.rpc).toHaveBeenCalledTimes(1)
  expect(m.execute).toHaveBeenCalledTimes(1)
})
