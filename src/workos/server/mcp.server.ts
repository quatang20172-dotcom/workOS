// Operator MCP endpoint (Streamable HTTP, stateless JSON responses) for Long's external
// operator agent. Server-only: bearer token from WORKOS_MCP_TOKEN, service-role data access
// through payload-lite, CAS writes through compareDocument. Write tools require confirm: true.
import { z } from 'zod'
import { getPayloadClient } from '@/workos/lib/payload'
import { compareDocument } from './document-safety.server'
import { agentUsage, type AgentConfig, type AgentRun, type RuntimeConfig } from '@/workos/lib/modules'

const PROTOCOL_VERSION = '2025-06-18'
const SUPPORTED_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05']
const ACTOR = 'mcp:operator'
const startedAt = Date.now()
const DISCOVERY = new Set(['initialize', 'ping', 'tools/list'])

type JsonRpcRequest = { jsonrpc?: string; id?: string | number | null; method?: string; params?: any }
type ToolDef = { name: string; description: string; inputSchema: Record<string, unknown>; annotations?: Record<string, unknown>; run: (args: any) => Promise<unknown> }

const now = () => new Date().toISOString()
const clip = (s: unknown, n = 300) => { const t = typeof s === 'string' ? s : s == null ? '' : JSON.stringify(s); return t.length > n ? `${t.slice(0, n)}…` : t }
async function rows<T>(collection: string): Promise<T[]> {
  return (await (await getPayloadClient()).find({ collection, overrideAccess: true, depth: 0, limit: 0 })).docs as T[]
}
const byNewest = (a: { createdAt?: string }, b: { createdAt?: string }) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? ''))
const limitArg = z.number().int().min(1).max(100).optional()

async function listOrders(args: unknown) {
  const a = z.object({ status: z.string().optional(), limit: limitArg }).parse(args ?? {})
  const orders = (await rows<any>('orders')).filter(o => !a.status || o.status === a.status).sort(byNewest)
  return { total: orders.length, orders: orders.slice(0, a.limit ?? 20).map(o => ({ id: o.id, code: o.code, status: o.status, jobState: o.jobState, service: o.service, customer: o.customer, brand: o.brand, total: o.total, paid: o.paid, dueAt: o.dueAt, createdAt: o.createdAt, deliveredAt: o.deliveredAt })) }
}
async function listJobs(args: unknown) {
  const a = z.object({ status: z.string().optional(), limit: limitArg }).parse(args ?? {})
  const jobs = (await rows<any>('work-requests')).filter(t => !a.status || t.status === a.status).sort(byNewest)
  return { total: jobs.length, jobs: jobs.slice(0, a.limit ?? 20).map(t => ({ id: t.id, title: t.title, status: t.status, serviceName: t.serviceName, agent: t.agent, run: t.run, customer: t.customer, createdAt: t.createdAt, updatedAt: t.updatedAt, error: clip(t.error, 200) })) }
}
async function listCustomers(args: unknown) {
  const a = z.object({ limit: limitArg }).parse(args ?? {})
  const users = (await rows<any>('users')).filter(u => (u.role ?? 'customer') === 'customer').sort(byNewest)
  return { total: users.length, customers: users.slice(0, a.limit ?? 20).map(u => ({ id: u.id, name: u.name, businessName: u.businessName, email: u.email, active: u.active !== false, createdAt: u.createdAt })) }
}
async function listAgents() {
  const [runtimes, agents, runs] = await Promise.all([rows<RuntimeConfig>('runtime-configs'), rows<AgentConfig>('agent-configs'), rows<AgentRun>('agent-runs')])
  return {
    runtimes: runtimes.map(r => ({ id: r.id, name: r.name, kind: r.kind, status: r.status, hasToken: Boolean(r.hasToken), checkedAt: r.checkedAt, connectionMessage: clip(r.connectionMessage, 200), latencyMs: r.latencyMs })),
    agents: agents.map(g => ({ id: g.id, name: g.name, role: g.role, purpose: g.purpose, runtime: g.runtime, remoteAgentId: g.remoteAgentId, enabled: g.enabled, monthlyRunLimit: g.monthlyRunLimit ?? 0, monthlyTokenLimit: g.monthlyTokenLimit ?? 0, usageThisMonth: agentUsage(runs, g.id) })),
  }
}
async function listAgentRuns(args: unknown) {
  const a = z.object({ agent_id: z.string().optional(), status: z.enum(['running', 'completed', 'failed', 'canceled']).optional(), limit: limitArg }).parse(args ?? {})
  const runs = (await rows<AgentRun>('agent-runs')).filter(r => (!a.agent_id || r.agent === a.agent_id) && (!a.status || r.status === a.status)).sort(byNewest)
  const shown = runs.slice(0, a.limit ?? 20)
  const sum = (xs: AgentRun[], f: (r: AgentRun) => number | undefined) => xs.reduce((s, r) => s + (f(r) ?? 0), 0)
  return {
    total: runs.length,
    totals: { remoteCostUsd: Number(sum(runs, r => r.remoteCostUsd).toFixed(4)), tokens: sum(runs, r => r.usage?.totalTokens ?? r.tokens) },
    runs: shown.map(r => ({ id: r.id, agent: r.agent, agentName: r.agentName, status: r.status, createdAt: r.createdAt, completedAt: r.completedAt, remoteCostUsd: r.remoteCostUsd, cost: r.cost, usage: r.usage ?? (r.tokens ? { totalTokens: r.tokens } : undefined), workRequest: r.workRequest, order: r.order, input: clip(r.input), output: clip(r.output), error: clip(r.error, 300) })),
  }
}
async function appHealth() {
  const t0 = Date.now()
  let db: { ok: boolean; ms: number; error?: string }
  let counts: Record<string, number> = {}
  try {
    const names = ['orders', 'work-requests', 'users', 'agent-configs', 'runtime-configs', 'agent-runs']
    const lists = await Promise.all(names.map(n => rows<any>(n)))
    counts = Object.fromEntries(names.map((n, i) => [n, lists[i].length]))
    const runs = lists[5] as AgentRun[]
    const running = runs.filter(r => r.status === 'running')
    const stale = running.filter(r => Date.now() - Date.parse(r.createdAt) > 30 * 60_000)
    counts.runningRuns = running.length; counts.staleRunningRuns = stale.length
    counts.failedRuns24h = runs.filter(r => r.status === 'failed' && Date.now() - Date.parse(r.createdAt) < 86_400_000).length
    db = { ok: true, ms: Date.now() - t0 }
  } catch (e) { db = { ok: false, ms: Date.now() - t0, error: clip((e as Error)?.message, 200) } }
  const has = (k: string) => Boolean(process.env[k]?.trim())
  return {
    ok: db.ok, checkedAt: now(), uptimeSec: Math.round((Date.now() - startedAt) / 1000),
    commit: process.env.RENDER_GIT_COMMIT?.slice(0, 7) ?? null, node: process.version, db, counts,
    config: { supabaseServiceRole: has('SUPABASE_SERVICE_ROLE_KEY'), runtimeEncryptionKey: has('RUNTIME_CREDENTIAL_ENCRYPTION_KEY'), agentrunApiKey: has('AGENTRUN_API_KEY'), agentrunAgentId: has('AGENTRUN_AGENT_ID') },
  }
}

const confirmRequired = 'Write tool: pass confirm: true only after Long approved this exact change.'
async function updateAgent(agentId: string, patch: Partial<AgentConfig>, note: string) {
  const agent = (await rows<AgentConfig>('agent-configs')).find(a => a.id === agentId)
  if (!agent) throw new ToolError(`Agent ${agentId} not found`)
  const next: AgentConfig = { ...agent, ...patch }
  await compareDocument('agent-configs', agent, next)
  await (await getPayloadClient()).create({ collection: 'module-audit', data: { id: crypto.randomUUID(), actor: ACTOR, text: `${note} (${agent.name})`, createdAt: now() }, overrideAccess: true, depth: 0 })
  return { id: next.id, name: next.name, enabled: next.enabled, monthlyRunLimit: next.monthlyRunLimit ?? 0, monthlyTokenLimit: next.monthlyTokenLimit ?? 0 }
}
async function setAgentEnabled(args: unknown) {
  const a = z.object({ agent_id: z.string().min(1), enabled: z.boolean(), confirm: z.boolean().optional() }).parse(args ?? {})
  if (a.confirm !== true) throw new ToolError(confirmRequired)
  return updateAgent(a.agent_id, { enabled: a.enabled }, `MCP ${a.enabled ? 'bật' : 'tắt'} agent`)
}
async function setAgentLimits(args: unknown) {
  const a = z.object({ agent_id: z.string().min(1), monthly_run_limit: z.number().int().min(0).max(100000).optional(), monthly_token_limit: z.number().int().min(0).max(1_000_000_000).optional(), confirm: z.boolean().optional() }).parse(args ?? {})
  if (a.confirm !== true) throw new ToolError(confirmRequired)
  if (a.monthly_run_limit === undefined && a.monthly_token_limit === undefined) throw new ToolError('Give monthly_run_limit and/or monthly_token_limit (0 = unlimited).')
  const patch: Partial<AgentConfig> = {}
  if (a.monthly_run_limit !== undefined) patch.monthlyRunLimit = a.monthly_run_limit
  if (a.monthly_token_limit !== undefined) patch.monthlyTokenLimit = a.monthly_token_limit
  return updateAgent(a.agent_id, patch, `MCP đổi hạn mức agent runs=${patch.monthlyRunLimit ?? '-'} tokens=${patch.monthlyTokenLimit ?? '-'}`)
}

class ToolError extends Error {}
const obj = (properties: Record<string, unknown> = {}, required: string[] = []) => ({ type: 'object', properties, required, additionalProperties: false })
const limitProp = { type: 'integer', minimum: 1, maximum: 100, description: 'Max rows (default 20)' }
const readOnly = { readOnlyHint: true, destructiveHint: false, openWorldHint: false }
const write = { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
const confirmProp = { type: 'boolean', description: 'Must be true. Only set after Long explicitly approved this exact change.' }

export const mcpTools: ToolDef[] = [
  { name: 'app_health', description: 'WorkOS app health: DB reachability, record counts, running/stale/failed agent runs, which server config is present (booleans only), deployed commit.', inputSchema: obj(), annotations: readOnly, run: appHealth },
  { name: 'list_orders', description: 'Recent orders (newest first) with status, job state, totals and due date.', inputSchema: obj({ status: { type: 'string' }, limit: limitProp }), annotations: readOnly, run: listOrders },
  { name: 'list_jobs', description: 'Recent work requests / jobs (newest first) with status, assigned agent and run.', inputSchema: obj({ status: { type: 'string' }, limit: limitProp }), annotations: readOnly, run: listJobs },
  { name: 'list_customers', description: 'Customer accounts (newest first): id, name, business, email, active.', inputSchema: obj({ limit: limitProp }), annotations: readOnly, run: listCustomers },
  { name: 'list_agents', description: 'In-app agent runtimes (no credentials) and agents with enabled flag, monthly limits and usage this month.', inputSchema: obj(), annotations: readOnly, run: listAgents },
  { name: 'list_agent_runs', description: 'Recent in-app agent runs with status, cost (remoteCostUsd, estimated cost) and token usage; input/output clipped.', inputSchema: obj({ agent_id: { type: 'string' }, status: { type: 'string', enum: ['running', 'completed', 'failed', 'canceled'] }, limit: limitProp }), annotations: readOnly, run: listAgentRuns },
  { name: 'set_agent_enabled', description: 'WRITE: enable or disable an in-app agent. Ask Long first; requires confirm: true.', inputSchema: obj({ agent_id: { type: 'string' }, enabled: { type: 'boolean' }, confirm: confirmProp }, ['agent_id', 'enabled', 'confirm']), annotations: write, run: setAgentEnabled },
  { name: 'set_agent_limits', description: 'WRITE: set an in-app agent\'s monthly run and/or token limit (0 = unlimited). Ask Long first; requires confirm: true.', inputSchema: obj({ agent_id: { type: 'string' }, monthly_run_limit: { type: 'integer', minimum: 0 }, monthly_token_limit: { type: 'integer', minimum: 0 }, confirm: confirmProp }, ['agent_id', 'confirm']), annotations: write, run: setAgentLimits },
]

function timingSafeEqual(a: string, b: string) {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b)
  let diff = x.length ^ y.length
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0)
  return diff === 0
}
export function mcpAuthorized(request: Request): boolean {
  const expected = process.env.WORKOS_MCP_TOKEN?.trim()
  if (!expected || expected.length < 24) return false
  const header = request.headers.get('authorization') ?? ''
  const token = header.toLowerCase().startsWith('bearer ') ? header.slice(7).trim() : ''
  return Boolean(token) && timingSafeEqual(token, expected)
}

const rpcResult = (id: JsonRpcRequest['id'], result: unknown) => ({ jsonrpc: '2.0', id: id ?? null, result })
const rpcError = (id: JsonRpcRequest['id'], code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } })

async function dispatch(msg: JsonRpcRequest): Promise<object | null> {
  const isNotification = msg.id === undefined || msg.id === null
  if (msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return isNotification ? null : rpcError(msg.id, -32600, 'Invalid Request')
  switch (msg.method) {
    case 'initialize': {
      const asked = String(msg.params?.protocolVersion ?? '')
      return rpcResult(msg.id, { protocolVersion: SUPPORTED_VERSIONS.includes(asked) ? asked : PROTOCOL_VERSION, capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'workos-operator', version: '1.0.0' }, instructions: 'WorkOS operator tools. Read tools are safe. Write tools (set_agent_enabled, set_agent_limits) need Long\'s explicit approval and confirm: true.' })
    }
    case 'ping': return isNotification ? null : rpcResult(msg.id, {})
    case 'tools/list': return rpcResult(msg.id, { tools: mcpTools.map(({ run: _run, ...t }) => t) })
    case 'tools/call': {
      const tool = mcpTools.find(t => t.name === msg.params?.name)
      if (!tool) return rpcError(msg.id, -32602, `Unknown tool: ${String(msg.params?.name)}`)
      try {
        const data = await tool.run(msg.params?.arguments ?? {})
        return rpcResult(msg.id, { content: [{ type: 'text', text: JSON.stringify(data) }], structuredContent: data, isError: false })
      } catch (e) {
        const message = e instanceof z.ZodError ? `Invalid arguments: ${e.issues.map(i => `${i.path.join('.')} ${i.message}`).join('; ')}` : e instanceof ToolError ? e.message : clip((e as Error)?.message || 'Tool failed', 300)
        return rpcResult(msg.id, { content: [{ type: 'text', text: message }], isError: true })
      }
    }
    default:
      if (msg.method.startsWith('notifications/')) return null
      return isNotification ? null : rpcError(msg.id, -32601, `Method not found: ${msg.method}`)
  }
}

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra } })

export async function handleMcpRequest(request: Request): Promise<Response> {
  if (!process.env.WORKOS_MCP_TOKEN?.trim()) return json({ error: 'MCP endpoint not configured' }, 503)
  const authorized = mcpAuthorized(request)
  if (request.method !== 'POST' && !authorized) return json({ error: 'Unauthorized' }, 401, { 'www-authenticate': 'Bearer' })
  if (request.method === 'GET') return json({ error: 'SSE stream not supported; use POST' }, 405, { allow: 'POST, DELETE' })
  if (request.method === 'DELETE') return new Response(null, { status: 204 })
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405, { allow: 'POST' })
  let body: unknown
  try { body = await request.json() } catch { return json(rpcError(null, -32700, 'Parse error'), 400) }
  const batch = Array.isArray(body)
  const messages = (batch ? body : [body]) as JsonRpcRequest[]
  if (!messages.length) return json(rpcError(null, -32600, 'Invalid Request'), 400)
  // Discovery (initialize, ping, tools/list, notifications) exposes only tool schemas, so a
  // per-run MCP client can list tools before it holds the token; every tools/call needs it.
  if (!authorized && messages.some(m => !DISCOVERY.has(String(m?.method ?? '')) && !String(m?.method ?? '').startsWith('notifications/'))) return json({ error: 'Unauthorized' }, 401, { 'www-authenticate': 'Bearer' })
  const replies = (await Promise.all(messages.map(m => dispatch(m ?? {})))).filter(Boolean)
  if (!replies.length) return new Response(null, { status: 202 })
  return json(batch ? replies : replies[0], 200, { 'mcp-protocol-version': PROTOCOL_VERSION })
}
