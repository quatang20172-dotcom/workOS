import { beforeEach, describe, expect, it, vi } from 'vitest'

type Doc = Record<string, unknown> & { id: string }
const m = vi.hoisted(() => ({ currentUser: vi.fn(), store: {} as Record<string, Doc[]>, probe: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('../document-safety.server', () => ({ compareDocument: async (c: string, prev: Doc, next: Doc) => { const list = m.store[c]; const i = list.findIndex(d => d.id === prev.id); list[i] = structuredClone(next) } }))
vi.mock('../ai/workforce-tools.server', () => ({ probeMcp: m.probe }))
vi.mock('@/workos/lib/payload', () => {
  const col = (c: string) => (m.store[c] ??= [])
  const match = (d: Doc, where?: Record<string, { equals?: unknown }>) => !where || Object.entries(where).every(([k, v]) => String(d[k]) === String(v?.equals))
  const client = {
    find: async ({ collection, where }: { collection: string; where?: Record<string, { equals?: unknown }> }) => ({ docs: col(collection).filter(d => match(d, where)).map(d => structuredClone(d)) }),
    findGlobal: async () => ({ bankAccount: '0901 2345 6789' }),
    create: async ({ collection, data }: { collection: string; data: Doc }) => { col(collection).push(structuredClone(data)); return data },
    update: async ({ collection, id, data }: { collection: string; id: string; data: Doc }) => { const d = col(collection).find(x => x.id === id)!; Object.assign(d, structuredClone(data)); return d },
    delete: async ({ collection, id }: { collection: string; id: string }) => { m.store[collection] = col(collection).filter(d => d.id !== id) },
  }
  return { getPayloadClient: async () => client }
})
import { checkIntegration, disconnectIntegration, getIntegrationsHub } from './integrations'
import { storeRuntimeToken } from '../ai/runtime-credentials.server'

const admin = { id: 'admin', role: 'admin', collection: 'users', active: true }
const SECRET = 'mcp_live_SUPERSECRET_value_7788'
beforeEach(async () => {
  vi.stubEnv('RUNTIME_CREDENTIAL_ENCRYPTION_KEY', 'test-key')
  vi.stubEnv('RESEND_API_KEY', 're_live_resendsecret_4455'); vi.stubEnv('NOTIFICATION_EMAIL_PROVIDER', 'resend'); vi.stubEnv('NOTIFICATION_EMAIL_FROM', 'Studio <hi@studio.vn>')
  m.currentUser.mockResolvedValue(admin); m.probe.mockReset()
  m.store = {
    'runtime-configs': [{ id: 'rt1', name: 'AgentRun chính', kind: 'agentrun', hasToken: true, status: 'connected', createdAt: '2026-12-01T00:00:00Z', checkedAt: '2026-12-06T00:00:00Z', connectionMessage: 'OK', checks: [{ ok: true, ms: 50, at: '2026-12-06T00:00:00Z' }] }],
    'mcp-connections': [{ id: 'm1', ownerId: 'admin', name: 'Docs MCP', url: 'https://mcp.example.com/mcp', state: 'ready', tools: [{ name: 'search', description: '', readOnly: true }, { name: 'write', description: '', readOnly: false }], hasToken: true, createdAt: '2026-12-01T00:00:00Z' }],
    'agent-configs': [{ id: 'a1', name: 'Minh', runtime: 'rt1', enabled: true, instructions: 'x', purpose: 'planning', createdAt: '' }],
    'agent-tool-grants': [{ id: 'g1', agent: 'a1', connection: 'm1', tool: 'search', mode: 'read', enabled: true, createdBy: 'admin' }],
    'tool-calls': [{ id: 't1', run: 'r', agent: 'a1', connection: 'm1', tool: 'write', arguments: { q: SECRET }, status: 'pending', createdAt: '2026-12-07T01:00:00Z' }],
    'notification-outbox': [], 'integration-status': [], 'integration-events': [], 'runtime-credentials': [],
  }
  await storeRuntimeToken('rt1', 'ar_live_runtimesecret_9911')
  await storeRuntimeToken('mcp-m1', SECRET)
})

describe('Kết nối hub', () => {
  it('requires integrations.manage', async () => {
    m.currentUser.mockResolvedValue({ id: 's', role: 'specialist', collection: 'users', active: true })
    await expect(getIntegrationsHub()).rejects.toThrow(/quyền/)
  })
  it('lists existing integrations with masked hints only and never returns secret values', async () => {
    const hub = await getIntegrationsHub()
    const json = JSON.stringify(hub)
    expect(json).not.toContain(SECRET)
    expect(json).not.toContain('runtimesecret')
    expect(json).not.toContain('resendsecret')
    expect(json).not.toContain('ciphertext')
    expect(hub.connections.find(c => c.id === 'mcp:m1')).toMatchObject({ status: 'active', secretHint: '••••7788', canDisconnect: true })
    expect(hub.connections.find(c => c.id === 'runtime:rt1')).toMatchObject({ catalogId: 'agentrun', secretHint: '••••9911', status: 'active' })
    expect(hub.connections.find(c => c.id === 'env:resend')).toMatchObject({ serverManaged: true, secretHint: '••••4455', canDisconnect: false })
    expect(hub.cards.find(c => c.id === 'gdrive')?.status).toBe('soon')
    expect(hub.agents[0]).toMatchObject({ runtimeKind: 'agentrun', directTools: false })
    expect(hub.agents[0].note).toMatch(/chỉ nhận tệp/)
    expect(hub.events.some(e => e.source === 'tool' && e.status === 'pending')).toBe(true)
    expect(hub.vault.ready).toBe(true)
  })
  it('re-checks an MCP server with a real probe and logs a redacted error', async () => {
    m.probe.mockRejectedValueOnce(new Error(`fetch failed Bearer ${SECRET}`))
    const result = await checkIntegration('mcp:m1')
    expect(result.ok).toBe(false)
    expect(m.probe).toHaveBeenCalledWith('https://mcp.example.com/mcp', SECRET)
    const stored = JSON.stringify(m.store['integration-status']) + JSON.stringify(m.store['integration-events'])
    expect(stored).not.toContain(SECRET)
    expect(m.store['mcp-connections'][0].state).toBe('failed')
    m.probe.mockResolvedValueOnce([{ name: 'search', description: '', readOnly: true }])
    expect((await checkIntegration('mcp:m1')).ok).toBe(true)
  })
  it('disconnects MCP by deleting the stored key, and refuses server-managed ones', async () => {
    const r = await disconnectIntegration('mcp:m1')
    expect(r.ok).toBe(true)
    expect(m.store['runtime-credentials'].some(d => d.id === 'mcp-m1')).toBe(false)
    expect(m.store['mcp-connections'][0]).toMatchObject({ state: 'failed', hasToken: false, disabled: true })
    const hub = await getIntegrationsHub()
    expect(hub.connections.find(c => c.id === 'mcp:m1')).toMatchObject({ status: 'paused', canDisconnect: false, secretHint: null })
    await expect(disconnectIntegration('env:resend')).rejects.toThrow(/máy chủ/)
  })
  it('reports env-only checks as configuration checks, not live sends', async () => {
    const r = await checkIntegration('env:resend')
    expect(r.ok).toBe(true)
    expect(r.message).toMatch(/Chỉ kiểm tra cấu hình/)
  })
})
