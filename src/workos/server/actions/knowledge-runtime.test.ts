import { beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findByID: vi.fn(), findGlobal: vi.fn(), create: vi.fn(), update: vi.fn(), rpc: vi.fn(), execute: vi.fn(), compare: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
vi.mock('../local-backend.server', () => ({ getBackendAdmin: async () => ({ rpc: m.rpc }) }))
vi.mock('../document-safety.server', () => ({ compareDocument: m.compare, claimPublicChat: vi.fn() }))
vi.mock('../ai/external-runtime.server', () => ({ executeExternalRuntime: m.execute }))
vi.mock('../collections/brief-service.server', () => ({ executionBrief: async () => '' }))
vi.mock('../collections/brand-execution.server', () => ({ orderExecutionBrand: async () => '', brandAgentInput: (input: string) => input }))
import { chunkKnowledge, type KnowledgeSource } from '@/workos/lib/knowledge'
import { matches } from '../payload-lite'
import { runAgent } from './modules'

type Doc = { id: string; [key: string]: unknown }
let docs: Record<string, Doc[]>
function source(id: string, customerId?: string): KnowledgeSource {
  return { id, rootId: id, scope: customerId ? 'customer' : 'studio', ownerId: customerId ?? 'studio', customerId, agentIds: [], kind: 'text', title: 'Giá cà phê', body: 'Cà phê giá 30000 đồng', chunks: chunkKnowledge(id, 'Cà phê giá 30000 đồng'), status: 'approved', version: 1, createdBy: 'admin', updatedAt: '2026-12-05' }
}
beforeEach(() => {
  vi.resetAllMocks()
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
  m.findGlobal.mockResolvedValue({ monthlyAiBudgetUsd: 2, aiHardStop: true })
  docs['agent-runs'] = [{ id: 'pending', agent: 'other', status: 'running', createdAt: at, reservedCostUsd: 1, remoteCostUsd: .25 }]
  docs['ai-usage-events'] = [{ id: 'chat', at, source: 'public-chat', costUsd: .5 }]
  await expect(runAgent({ agent: 'writer', input: 'Create a draft' })).rejects.toMatchObject({ status: 429, message: expect.stringContaining('trần Studio') })
  expect(m.rpc).not.toHaveBeenCalled()
  expect(m.execute).not.toHaveBeenCalled()
})
