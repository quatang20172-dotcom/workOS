import { beforeEach, describe, expect, it, vi } from 'vitest'

const docs: Record<string, any[]> = {}
const compare = vi.fn(async () => undefined)
const create = vi.fn(async () => ({}))
vi.mock('@/workos/lib/payload', () => ({
  getPayloadClient: async () => ({ find: async ({ collection }: { collection: string }) => ({ docs: docs[collection] ?? [] }), create }),
}))
vi.mock('./document-safety.server', () => ({ compareDocument: (...a: unknown[]) => compare(...(a as [])) }))

import { handleMcpRequest } from './mcp.server'

const TOKEN = 'test-token-0123456789abcdef-xyz'
const call = (body: unknown, token: string | null = TOKEN) => handleMcpRequest(new Request('http://x/api/mcp', { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) }))
const tool = async (name: string, args: unknown = {}) => (await (await call({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } })).json()).result

beforeEach(() => {
  process.env.WORKOS_MCP_TOKEN = TOKEN
  compare.mockClear(); create.mockClear()
  docs['agent-configs'] = [{ id: 'a1', name: 'Planner', runtime: 'r1', enabled: true, purpose: 'planning', instructions: 'x', createdAt: '2026-12-01T00:00:00Z' }]
  docs['runtime-configs'] = [{ id: 'r1', name: 'AgentRun Cloud', kind: 'agentrun', status: 'connected', hasToken: true, createdAt: '2026-12-01T00:00:00Z' }]
  docs['agent-runs'] = [{ id: 'run1', agent: 'a1', agentName: 'Planner', actor: 'u', input: 'hi', output: 'ok', error: '', gatewayRunId: 'g', status: 'completed', remoteCostUsd: 0.12, createdAt: new Date().toISOString() }]
  docs.orders = [{ id: 'o1', code: 'WO-1', status: 'new', total: 100, createdAt: '2026-12-02T00:00:00Z' }]
  docs.users = [{ id: 'u1', name: 'Khách', email: 'k@example.com', role: 'customer', createdAt: '2026-12-01T00:00:00Z' }]
})

describe('operator MCP endpoint', () => {
  it('rejects missing or wrong tokens and unconfigured servers', async () => {
    const calling = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'list_agents', arguments: {} } }
    expect((await call(calling, null)).status).toBe(401)
    expect((await call(calling, 'wrong-token-0123456789abcdef')).status).toBe(401)
    expect((await call([{ jsonrpc: '2.0', id: 1, method: 'tools/list' }, calling], null)).status).toBe(401)
    expect((await call({ jsonrpc: '2.0', id: 1, method: 'tools/list' }, null)).status).toBe(200)
    const discover = await (await call({ jsonrpc: '2.0', id: 9, method: 'server/discover' }, null)).json()
    expect(discover.error.code).toBe(-32601)
    delete process.env.WORKOS_MCP_TOKEN
    expect((await call({ jsonrpc: '2.0', id: 1, method: 'tools/list' })).status).toBe(503)
  })
  it('initializes and lists tools', async () => {
    const init = await (await call({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-03-26' } })).json()
    expect(init.result.protocolVersion).toBe('2025-03-26')
    expect((await call({ jsonrpc: '2.0', method: 'notifications/initialized' })).status).toBe(202)
    const list = await (await call({ jsonrpc: '2.0', id: 2, method: 'tools/list' })).json()
    expect(list.result.tools.map((t: { name: string }) => t.name)).toEqual(expect.arrayContaining(['app_health', 'list_agents', 'list_agent_runs', 'set_agent_enabled', 'set_agent_limits']))
  })
  it('reads agents, runs and health without secrets', async () => {
    const agents = await tool('list_agents')
    expect(agents.structuredContent.agents[0]).toMatchObject({ id: 'a1', enabled: true })
    expect(JSON.stringify(agents)).not.toContain('token"')
    const runs = await tool('list_agent_runs')
    expect(runs.structuredContent.totals.remoteCostUsd).toBe(0.12)
    const health = await tool('app_health')
    expect(health.structuredContent.ok).toBe(true)
    expect(Object.values(health.structuredContent.config).every(v => typeof v === 'boolean')).toBe(true)
  })
  it('requires confirm: true for writes', async () => {
    const denied = await tool('set_agent_enabled', { agent_id: 'a1', enabled: false })
    expect(denied.isError).toBe(true)
    expect(compare).not.toHaveBeenCalled()
    const ok = await tool('set_agent_limits', { agent_id: 'a1', monthly_run_limit: 50, confirm: true })
    expect(ok.isError).toBe(false)
    expect(compare).toHaveBeenCalledWith('agent-configs', docs['agent-configs'][0], expect.objectContaining({ monthlyRunLimit: 50 }))
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ collection: 'module-audit' }))
  })
})
