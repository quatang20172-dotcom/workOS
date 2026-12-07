// Kết nối hub: one read model over the integrations that already exist (runtimes, MCP servers, Firecrawl,
// payments, email, Zalo, the WorkOS MCP server) plus catalog cards for ones not built yet.
// Configuration still lives in the owning screens/actions; this module only reads status, re-checks and disconnects.
// Secrets are never returned: connections carry a masked hint (last 4 chars at most) and error text is redacted.
import { z } from 'zod'
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission, type StaffPermission } from '@/workos/lib/staffPermissions'
import { buildCards, maskSecret, redactSecrets, type HubAgentRow, type HubConnection, type HubEvent, type IntegrationStatus, type IntegrationsHub } from '@/workos/lib/integrations'
import { runtimeLabels } from '@/workos/lib/runtime-config'
import type { AgentConfig, RuntimeConfig } from '@/workos/lib/modules'
import type { McpConnection, ToolCall, ToolGrant } from '@/workos/lib/workforce'
import type { OutboxEntry } from '@/workos/lib/notification-outbox'
import { APIError } from '../payload-lite'
import { compareDocument } from '../document-safety.server'

type StatusDoc = { id: string; status: IntegrationStatus; lastCheckAt: string; lastError: string | null; latencyMs?: number | null; message: string }
type EventDoc = { id: string; at: string; source: HubEvent['source']; integration: string; status: HubEvent['status']; summary: string; actor?: string }

async function staff(...need: StaffPermission[]) {
  const user = await appAuth.currentUser()
  if (!user || user.collection !== 'users' || user.active === false) throw new APIError('Vui lòng đăng nhập.', 401)
  if (!need.every(p => hasStaffPermission(user, p))) throw new APIError('Bạn chưa được cấp quyền quản lý kết nối.', 403)
  return user
}
async function rows<T>(collection: string): Promise<T[]> {
  return (await (await getPayloadClient()).find({ collection, overrideAccess: true, depth: 0, limit: 0 })).docs as T[]
}
const now = () => new Date().toISOString()
const env = (k: string) => process.env[k]?.trim() ?? ''

/** Appends one row to the integration log. Summaries are redacted before storage; callers never pass secrets. */
export async function logIntegrationEvent(event: Omit<EventDoc, 'id' | 'at'> & { at?: string }) {
  const doc: EventDoc = { ...event, id: crypto.randomUUID(), at: event.at ?? now(), summary: redactSecrets(event.summary) }
  await (await getPayloadClient()).create({ collection: 'integration-events', data: doc, overrideAccess: true, depth: 0 })
  return doc
}
async function saveStatus(doc: StatusDoc) {
  const payload = await getPayloadClient()
  const clean = { ...doc, lastError: doc.lastError ? redactSecrets(doc.lastError) : null, message: redactSecrets(doc.message) }
  const existing = await payload.find({ collection: 'integration-status', where: { id: { equals: doc.id } }, overrideAccess: true, depth: 0, limit: 1 })
  if (existing.docs.length) await payload.update({ collection: 'integration-status', id: doc.id, data: clean, overrideAccess: true, depth: 0 })
  else await payload.create({ collection: 'integration-status', data: clean, overrideAccess: true, depth: 0 })
}

async function hint(ref: string) {
  const { secretHint } = await import('../ai/runtime-credentials.server')
  try { return await secretHint(ref) } catch { return { stored: true, hint: null, readable: false } }
}

const runtimeCatalog = (kind: string) => kind === 'agentrun' ? 'agentrun' : kind === 'lovable' ? 'lovable' : 'external-runtime'

// Env-configured integrations: secrets live on the server (Render env), so the hub shows presence + masked hint only.
function envConnections(checks: Map<string, StatusDoc>, settings: Record<string, unknown>): HubConnection[] {
  const out: HubConnection[] = []
  const add = (id: string, catalogId: string, name: string, configured: boolean, missing: string, secret: string, extra: Partial<HubConnection> = {}) => {
    const check = checks.get(id)
    const status: IntegrationStatus = !configured ? 'needs_action' : check?.status === 'error' ? 'error' : 'active'
    out.push({
      id, catalogId, name, label: 'Cấu hình qua máy chủ', kind: 'env', status,
      detail: configured ? (check?.message || 'Đã có cấu hình trên máy chủ.') : missing,
      secretHint: configured && secret ? maskSecret(secret) : null, serverManaged: true,
      lastCheckAt: check?.lastCheckAt ?? null, lastError: check?.lastError ?? null, latencyMs: check?.latencyMs ?? null,
      canCheck: true, canDisconnect: false, scopes: [], ...extra,
    })
  }
  const agentrunKey = env('AGENTRUN_API_KEY')
  if (agentrunKey) add('env:agentrun', 'agentrun', 'AgentRun (mặc định máy chủ)', true, '', agentrunKey, { manageHref: '#/admin/agent/ket-noi', scopes: ['Chạy agent', 'Tệp vào/ra'] })
  if (env('FIRECRAWL_API_KEY') || env('LOVABLE_API_KEY')) add('env:firecrawl', 'firecrawl', 'Firecrawl · API web', Boolean(env('FIRECRAWL_API_KEY') && env('LOVABLE_API_KEY')), 'Thiếu FIRECRAWL_API_KEY hoặc LOVABLE_API_KEY trên máy chủ.', env('FIRECRAWL_API_KEY'), { scopes: ['web_search', 'web_scrape', 'web_map'] })
  const resendOn = env('NOTIFICATION_EMAIL_PROVIDER') === 'resend'
  if (resendOn || env('RESEND_API_KEY')) add('env:resend', 'resend', 'Email (Resend)', Boolean(resendOn && env('RESEND_API_KEY') && env('NOTIFICATION_EMAIL_FROM')), 'Cần đủ NOTIFICATION_EMAIL_PROVIDER=resend, RESEND_API_KEY và NOTIFICATION_EMAIL_FROM.', env('RESEND_API_KEY'), { manageHref: '#/admin/cai-dat/thong-bao', label: env('NOTIFICATION_EMAIL_FROM') ? `Gửi từ ${env('NOTIFICATION_EMAIL_FROM').replace(/^.*<|>.*$/g, '')}` : 'Cấu hình qua máy chủ', scopes: ['Gửi email'] })
  if (env('ZBS_ACCESS_TOKEN') || process.env.ZBS_OA_APPROVED) add('env:zbs', 'zbs', 'Zalo ZBS', Boolean(env('ZBS_ACCESS_TOKEN') && process.env.ZBS_OA_APPROVED === 'true'), env('ZBS_ACCESS_TOKEN') ? 'Chưa xác nhận Zalo OA (ZBS_OA_APPROVED=true).' : 'Thiếu ZBS_ACCESS_TOKEN.', env('ZBS_ACCESS_TOKEN'), { manageHref: '#/admin/cai-dat/thong-bao', scopes: ['Gửi tin mẫu'] })
  if (env('PAYOS_CHECKSUM_KEY')) add('env:payos', 'payos', 'payOS', true, '', env('PAYOS_CHECKSUM_KEY'), { manageHref: '#/admin/cai-dat/thanh-toan', scopes: ['Nhận webhook giao dịch'] })
  if (env('SEPAY_API_KEY')) add('env:sepay', 'sepay', 'SePay', true, '', env('SEPAY_API_KEY'), { manageHref: '#/admin/cai-dat/thanh-toan', scopes: ['Nhận webhook giao dịch'] })
  if (env('WORKOS_MCP_TOKEN')) add('env:workos-mcp', 'workos-mcp', 'WorkOS MCP', true, '', env('WORKOS_MCP_TOKEN'), { scopes: ['Đọc đơn, việc, khách', '2 thao tác ghi có xác nhận'] })
  const account = String(settings.bankAccount ?? '').trim()
  if (account && account !== '0901 2345 6789') {
    out.push({ id: 'settings:vietqr', catalogId: 'vietqr', name: 'VietQR', label: `${String(settings.bankName ?? '').split('·')[0].trim()} · ${maskSecret(account.replace(/\s/g, '')) || '••••'}`, kind: 'settings', status: 'active', detail: 'Đã lưu tài khoản nhận tiền.', secretHint: null, serverManaged: false, lastCheckAt: null, lastError: null, canCheck: false, canDisconnect: false, manageHref: '#/admin/cai-dat/thanh-toan', scopes: ['Tạo mã QR chuyển khoản'] })
  }
  return out
}

async function loadConnections() {
  const [runtimes, mcps, statusDocs, settings] = await Promise.all([
    rows<RuntimeConfig>('runtime-configs'), rows<McpConnection & { disabled?: boolean }>('mcp-connections'), rows<StatusDoc>('integration-status'),
    (await getPayloadClient()).findGlobal({ slug: 'studio-settings', overrideAccess: true, depth: 0 }) as Promise<Record<string, unknown>>,
  ])
  const checks = new Map(statusDocs.map(s => [s.id, s]))
  const connections: HubConnection[] = []
  for (const r of runtimes) {
    const secret = r.kind === 'lovable' ? { stored: false, hint: null, readable: true } : await hint(r.id)
    const lastOk = r.checks?.at(-1)?.ok
    const status: IntegrationStatus = r.status === 'paused' ? 'paused' : r.status === 'connected' ? 'active' : r.checkedAt && lastOk === false ? 'error' : 'needs_action'
    connections.push({
      id: `runtime:${r.id}`, catalogId: runtimeCatalog(r.kind), name: r.name, label: runtimeLabels[r.kind] ?? r.kind, kind: 'runtime', status,
      detail: r.status === 'paused' ? 'Đang dừng khẩn cấp; agent không nhận việc.' : r.connectionMessage ? redactSecrets(r.connectionMessage) : r.status === 'connected' ? 'Sẵn sàng nhận việc.' : 'Chưa kiểm tra kết nối.',
      secretHint: secret.hint ?? (secret.stored ? (secret.readable ? '••••' : 'Không đọc được khóa (kiểm tra khóa mã hóa)') : null),
      serverManaged: r.kind === 'agentrun' && !r.hasToken, lastCheckAt: r.checkedAt ?? null,
      lastError: r.checkedAt && lastOk === false ? redactSecrets(r.connectionMessage ?? 'Kiểm tra thất bại.') : null, latencyMs: r.latencyMs ?? null,
      canCheck: true, canDisconnect: r.status !== 'paused', manageHref: '#/admin/agent/ket-noi',
      scopes: r.kind === 'agentrun' ? ['Chạy agent', 'Tệp vào/ra'] : r.kind === 'lovable' ? ['Chạy agent', 'Công cụ MCP đã cấp'] : ['Chạy agent'],
    })
  }
  for (const c of mcps) {
    const check = checks.get(`mcp:${c.id}`)
    const secret = c.hasToken ? await hint(`mcp-${c.id}`) : { stored: false, hint: null, readable: true }
    const status: IntegrationStatus = c.disabled ? 'paused' : c.state === 'ready' ? (check?.status === 'error' ? 'error' : 'active') : 'error'
    connections.push({
      id: `mcp:${c.id}`, catalogId: 'mcp', name: c.name, label: (() => { try { return new URL(c.url).host } catch { return 'MCP' } })(), kind: 'mcp', status,
      detail: c.disabled ? 'Đã ngắt; khóa đã xóa. Lưu lại kết nối kèm khóa để bật.' : `${c.tools.length} công cụ (${c.tools.filter(t => !t.readOnly).length} công cụ ghi cần duyệt).`,
      secretHint: secret.hint ?? (secret.stored ? '••••' : null), serverManaged: false,
      lastCheckAt: check?.lastCheckAt ?? c.updatedAt ?? c.createdAt ?? null, lastError: check?.lastError ?? (c.state === 'failed' && !c.disabled ? 'Lần kiểm tra trước thất bại.' : null), latencyMs: check?.latencyMs ?? null,
      canCheck: !c.disabled, canDisconnect: !c.disabled, manageHref: '#/admin/agent/agent', scopes: c.tools.slice(0, 6).map(t => t.name),
    })
  }
  connections.push(...envConnections(checks, settings))
  return { connections, runtimes, mcps, settings }
}

async function loadEvents(): Promise<HubEvent[]> {
  const [own, calls, outbox, mcps, agents] = await Promise.all([
    rows<EventDoc>('integration-events'), rows<ToolCall>('tool-calls'), rows<OutboxEntry>('notification-outbox'),
    rows<McpConnection>('mcp-connections'), rows<AgentConfig>('agent-configs'),
  ])
  const connName = new Map(mcps.map(c => [c.id, c.name])); connName.set('api-firecrawl', 'Firecrawl')
  const agentName = new Map(agents.map(a => [a.id, a.name]))
  const toolStatus = (s: ToolCall['status']): HubEvent['status'] => s === 'completed' || s === 'approved' ? 'ok' : s === 'failed' || s === 'denied' ? 'error' : 'pending'
  const events: HubEvent[] = [
    ...own.map(e => ({ id: e.id, at: e.at, source: e.source, integration: e.integration, status: e.status, summary: redactSecrets(e.summary) })),
    ...calls.map(c => ({ id: `tool-${c.id}`, at: c.updatedAt ?? c.createdAt, source: 'tool' as const, integration: connName.get(c.connection) ?? 'MCP', status: toolStatus(c.status), summary: `${agentName.get(c.agent) ?? 'Agent'} gọi ${c.tool}${c.status === 'pending' ? ' · chờ duyệt' : c.status === 'denied' ? ' · bị từ chối' : c.error ? ` · ${redactSecrets(c.error)}` : ''}` })),
    ...outbox.filter(o => o.channel !== 'in_app' && !['pending', 'disabled', 'canceled'].includes(o.status)).map(o => ({ id: `notify-${o.id}`, at: o.updatedAt || o.createdAt, source: 'notify' as const, integration: o.channel === 'email' ? 'Email (Resend)' : 'Zalo ZBS', status: (o.status === 'sent' ? 'ok' : o.status === 'sending' ? 'pending' : 'error') as HubEvent['status'], summary: `${o.event}${o.status !== 'sent' && o.lastError ? ` · ${redactSecrets(o.lastError)}` : o.status === 'unconfigured' ? ' · chưa cấu hình' : ''}` })),
  ]
  return events.filter(e => e.at).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 200)
}

function agentRows(agents: AgentConfig[], runtimes: RuntimeConfig[], mcps: McpConnection[], grants: ToolGrant[]): HubAgentRow[] {
  const names = new Map(mcps.map(c => [c.id, c.name])); names.set('api-firecrawl', 'Firecrawl · API web')
  return agents.map(a => {
    const rt = runtimes.find(r => r.id === a.runtime)
    const kind = rt?.kind ?? 'lovable'
    const directTools = kind === 'lovable'
    return {
      id: a.id, name: a.name, runtime: rt?.name ?? 'Chưa chọn runtime', runtimeKind: kind, directTools,
      note: directTools ? 'Dùng trực tiếp các công cụ được cấp bên dưới.' : kind === 'agentrun' ? 'AgentRun: chỉ nhận tệp & ngữ cảnh; công cụ trực tiếp cần gói trả phí.' : 'Runtime ngoài tự quản công cụ trên máy agent; quyền dưới đây không áp dụng.',
      grants: grants.filter(g => g.agent === a.id).map(g => ({ connection: g.connection, connectionName: names.get(g.connection) ?? 'Kết nối đã xóa', tool: g.tool, mode: g.mode, enabled: g.enabled })),
    }
  })
}

/** Everything the Kết nối screens need. Never includes a secret value, only masked hints. */
export async function getIntegrationsHub(): Promise<IntegrationsHub> {
  await staff('integrations.manage')
  const { connections, runtimes, mcps } = await loadConnections()
  const [agents, grants, events] = await Promise.all([rows<AgentConfig>('agent-configs'), rows<ToolGrant>('agent-tool-grants'), loadEvents()])
  const { vaultReady } = await import('../ai/runtime-credentials.server')
  const ready = vaultReady()
  const builtin: Record<string, { status: IntegrationStatus; detail: string }> = {
    documents: { status: 'active', detail: 'Có sẵn trong Kiến thức.' },
  }
  if (!connections.some(c => c.catalogId === 'lovable')) builtin.lovable = { status: 'not_connected', detail: 'Chưa tạo runtime trong ứng dụng.' }
  return {
    cards: buildCards(connections, builtin), connections, agents: agentRows(agents, runtimes, mcps, grants), events, canManage: true, generatedAt: now(),
    vault: { ready, message: ready ? 'Khóa được mã hóa AES-256-GCM trên máy chủ. Bạn nhớ sao lưu RUNTIME_CREDENTIAL_ENCRYPTION_KEY: mất khóa này thì mọi khóa đã lưu không đọc được.' : 'Chưa cấu hình RUNTIME_CREDENTIAL_ENCRYPTION_KEY trên máy chủ nên chưa lưu được khóa mới.' },
  }
}

const idInput = z.string().trim().min(3).max(200)

/** Re-runs a real probe where one exists; env-only integrations are checked for configuration and say so. */
export async function checkIntegration(input: unknown) {
  const user = await staff('integrations.manage')
  const id = idInput.parse(input)
  const started = Date.now()
  let ok = false; let message = ''
  const [kind, ref] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)]
  if (kind === 'runtime') {
    if (!hasStaffPermission(user, 'agents.manage')) throw new APIError('Bạn cần quyền cấu hình agent để kiểm tra runtime.', 403)
    const result = await (await import('./modules')).checkRuntime(ref)
    ok = result.ok; message = result.message
  } else if (kind === 'mcp') {
    if (!hasStaffPermission(user, 'agents.manage')) throw new APIError('Bạn cần quyền cấu hình agent để kiểm tra MCP.', 403)
    const conn = (await rows<McpConnection & { disabled?: boolean }>('mcp-connections')).find(c => c.id === ref)
    if (!conn) throw new APIError('Không tìm thấy kết nối.', 404)
    if (conn.disabled) throw new APIError('Kết nối đã ngắt; lưu lại kèm khóa để bật.', 409)
    try {
      const { probeMcp } = await import('../ai/workforce-tools.server')
      const token = conn.hasToken ? await (await import('../ai/runtime-credentials.server')).storedRuntimeToken(`mcp-${conn.id}`) : ''
      const tools = await probeMcp(conn.url, token)
      await compareDocument('mcp-connections', conn, { ...conn, tools, state: 'ready', updatedAt: now() })
      ok = true; message = `Máy chủ phản hồi, ${tools.length} công cụ.`
    } catch (e) {
      const fresh = (await rows<McpConnection>('mcp-connections')).find(c => c.id === ref)
      if (fresh) await compareDocument('mcp-connections', fresh, { ...fresh, state: 'failed', updatedAt: now() }).catch(() => undefined)
      ok = false; message = e instanceof Error && /[À-ỹ]/u.test(e.message) ? e.message : 'Máy chủ MCP không phản hồi hoặc từ chối khóa.'
    }
  } else if (id === 'env:agentrun') {
    try { ok = (await (await import('../ai/agentrun.server')).probeAgentRun()).ok; message = 'Đã kết nối AgentRun Cloud; chưa kiểm chứng thực thi.' } catch (e) { ok = false; message = e instanceof Error ? e.message : 'Không kết nối được AgentRun.' }
  } else if (kind === 'env') {
    const present: Record<string, boolean> = {
      firecrawl: Boolean(env('FIRECRAWL_API_KEY') && env('LOVABLE_API_KEY')),
      resend: Boolean(env('NOTIFICATION_EMAIL_PROVIDER') === 'resend' && env('RESEND_API_KEY') && env('NOTIFICATION_EMAIL_FROM')),
      zbs: Boolean(env('ZBS_ACCESS_TOKEN') && process.env.ZBS_OA_APPROVED === 'true'),
      payos: Boolean(env('PAYOS_CHECKSUM_KEY')), sepay: Boolean(env('SEPAY_API_KEY')), 'workos-mcp': Boolean(env('WORKOS_MCP_TOKEN')),
    }
    if (!(ref in present)) throw new APIError('Không tìm thấy kết nối.', 404)
    ok = present[ref]
    message = ok ? 'Cấu hình trên máy chủ đầy đủ. Chỉ kiểm tra cấu hình; chưa gửi thử hoặc tạo giao dịch thật.' : 'Thiếu cấu hình trên máy chủ.'
  } else throw new APIError('Kết nối này không có bước kiểm tra.', 400)
  const latencyMs = Date.now() - started
  await saveStatus({ id, status: ok ? 'active' : 'error', lastCheckAt: now(), lastError: ok ? null : message, latencyMs, message })
  await logIntegrationEvent({ source: 'check', integration: id, status: ok ? 'ok' : 'error', summary: `Kiểm tra lại: ${message}`, actor: String(user.id) })
  return { ok, message: redactSecrets(message), latencyMs }
}

/**
 * Disconnect. MCP: deletes the stored key and turns the server off for every agent (grants stay so re-connecting restores them).
 * Runtime: emergency pause through the existing runtime action (it also stops running work). Server env integrations
 * cannot be disconnected from the UI.
 */
export async function disconnectIntegration(input: unknown) {
  const user = await staff('integrations.manage')
  const id = idInput.parse(input)
  const [kind, ref] = [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)]
  if (kind === 'runtime') {
    if (!hasStaffPermission(user, 'agents.emergency')) throw new APIError('Bạn cần quyền dừng khẩn cấp để tạm dừng runtime.', 403)
    const result = await (await import('./modules')).setRuntimeState({ id: ref, status: 'paused' })
    await logIntegrationEvent({ source: 'config', integration: id, status: 'info', summary: `Tạm dừng runtime${result.remoteStopped ? '' : ' · chưa xác nhận dừng trên máy agent'}`, actor: String(user.id) })
    return { ok: true, message: result.remoteStopped ? 'Đã tạm dừng runtime.' : 'Đã dừng nhận việc; kiểm tra và dừng trên máy agent.' }
  }
  if (kind === 'mcp') {
    if (!hasStaffPermission(user, 'agents.manage')) throw new APIError('Bạn cần quyền cấu hình agent để ngắt MCP.', 403)
    const conn = (await rows<McpConnection & { disabled?: boolean }>('mcp-connections')).find(c => c.id === ref)
    if (!conn) throw new APIError('Không tìm thấy kết nối.', 404)
    if (conn.disabled) return { ok: true, message: 'Kết nối đã ngắt trước đó.' }
    await compareDocument('mcp-connections', conn, { ...conn, state: 'failed', hasToken: false, disabled: true, updatedAt: now() })
    await (await import('../ai/runtime-credentials.server')).deleteRuntimeToken(`mcp-${conn.id}`)
    await logIntegrationEvent({ source: 'config', integration: id, status: 'info', summary: `Ngắt ${conn.name}; đã xóa khóa đã lưu`, actor: String(user.id) })
    return { ok: true, message: 'Đã ngắt và xóa khóa. Quyền agent được giữ để bạn kết nối lại.' }
  }
  throw new APIError('Kết nối cấu hình qua máy chủ; gỡ biến môi trường trên Render để ngắt.', 400)
}
