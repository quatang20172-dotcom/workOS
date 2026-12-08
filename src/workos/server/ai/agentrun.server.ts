import { createHash } from 'node:crypto'
import { z } from 'zod'
import { runtimeAddress } from '@/workos/lib/runtime-config'
import { verifyRuntimeHost } from './runtime-network.server'

const remoteId = z.string().min(1).max(200).regex(/^[a-zA-Z0-9_-]+$/)
const runSchema = z.object({
  status: z.enum(['queued', 'working', 'input_required', 'completed', 'failed', 'cancelled']),
  result: z.unknown().optional(),
  cost: z.unknown().optional(),
})
export function agentRunMaxCost() {
  // AgentRun Cloud rejects caps below USD 1.00 at effort "low" (422 cost_cap_below_minimum).
  const value = Number(process.env.AGENTRUN_MAX_COST_USD?.trim() || '1')
  return Number.isFinite(value) ? Math.min(5, Math.max(1, value)) : 1
}
export function agentRunText(result: unknown): string {
  if (typeof result === 'string') return result.trim()
  if (!result || typeof result !== 'object' || Array.isArray(result)) return ''
  const value = result as Record<string, unknown>
  // AgentRun Cloud returns { output: null, final_answer: string } for text runs (verified live 2026-12-04).
  for (const key of ['final_answer', 'text', 'content', 'output']) {
    if (typeof value[key] === 'string') return value[key].trim()
  }
  return ''
}
function costUsd(cost: unknown) {
  const value = typeof cost === 'object' && cost !== null ? (cost as Record<string, unknown>).total_cost_usd ?? (cost as Record<string, unknown>).cost_usd ?? (cost as Record<string, unknown>).total_usd ?? (cost as Record<string, unknown>).usd : cost
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined
}
/** Marks a failure a create may retry under the same Idempotency-Key (no answer, 5xx, 429, 409 in-progress). */
const RETRYABLE = Symbol('agentrun-retryable')
function retryable(error: Error) { (error as Error & { [RETRYABLE]?: true })[RETRYABLE] = true; return error }
const isRetryable = (error: unknown) => error instanceof Error && (error as Error & { [RETRYABLE]?: true })[RETRYABLE] === true
// Never expose transport errors or provider bodies: either may contain credentials.
export async function agentRunConnection(baseUrl?: string, token?: string) {
  let base: string
  try { base = runtimeAddress({ gatewayUrl: baseUrl || process.env.AGENTRUN_BASE_URL || 'https://api.agentrun.ai' }) } catch { throw new Error('AgentRun cần URL HTTPS công khai hợp lệ, không chứa thông tin đăng nhập.') }
  const key = token || (baseUrl ? '' : process.env.AGENTRUN_API_KEY?.trim())
  if (!key) throw new Error('Chưa cấu hình khóa AgentRun Cloud.')
  try { await verifyRuntimeHost(base) } catch { throw new Error('Không xác minh được địa chỉ máy chủ AgentRun công khai.') }
  return async (path: string, init: RequestInit = {}): Promise<unknown> => {
    let response: Response
    try {
      response = await fetch(`${base}/v2${path}`, { ...init, headers: { ...(init.headers as Record<string, string> | undefined), Authorization: `Bearer ${key}`, Accept: 'application/json', 'Content-Type': 'application/json' }, redirect: 'manual', signal: init.signal ?? AbortSignal.timeout(15000) })
    } catch { throw retryable(new Error('Không nhận được phản hồi AgentRun; kiểm tra lượt chạy trên AgentRun trước khi thử lại.')) }
    if (!response.ok) {
      // 409 is transient only while an earlier create under the same Idempotency-Key is still being answered.
      const inProgress = response.status === 409 ? (await response.text().catch(() => '')).slice(0, 4000).includes('idempotency_in_progress') : (await response.body?.cancel().catch(() => {}), false)
      const transient = response.status >= 500 || response.status === 429 || inProgress
      throw (transient ? retryable : (e: Error) => e)(new Error(response.status === 402 ? 'AgentRun không đủ credit để giữ chỗ chi phí. Nạp thêm credit AgentRun trước khi chạy lại.' : response.status === 401 || response.status === 403 ? 'AgentRun từ chối kết nối; kiểm tra API key và quyền agent.' : `AgentRun trả lỗi HTTP ${response.status}; kiểm tra lượt chạy trước khi thử lại.`))
    }
    // Cancel may acknowledge with an empty response.
    if (path.endsWith('/cancel')) { await response.body?.cancel().catch(() => {}); return null }
    let raw: string
    try { raw = await response.text() } catch { throw new Error('Không đọc được phản hồi AgentRun; kiểm tra lượt chạy trước khi thử lại.') }
    if (raw.length > 2_000_000) throw new Error('Kết quả AgentRun vượt giới hạn.')
    try { return JSON.parse(raw) as unknown } catch { throw new Error('AgentRun trả dữ liệu không hợp lệ.') }
  }
}
const usageSchema = z.object({
  total_usd: z.number().finite().nonnegative(),
  account: z.object({
    monthly_cap_usd: z.number().finite().nonnegative().nullable(),
    month_to_date_usd: z.number().finite().nonnegative(),
    balance_usd: z.number().finite(),
    hard_stop: z.boolean(),
  }).nullable(),
})
const usageCache = new Map<string, { expires: number; value: Promise<z.infer<typeof usageSchema>> }>()

export async function agentRunUsage(baseUrl?: string, token?: string) {
  const base = baseUrl || process.env.AGENTRUN_BASE_URL || 'https://api.agentrun.ai'
  const key = token || (baseUrl ? '' : process.env.AGENTRUN_API_KEY?.trim())
  if (!key) throw new Error('Chưa cấu hình khóa AgentRun Cloud.')
  const cacheKey = createHash('sha256').update(JSON.stringify([base, key])).digest('hex')
  const cached = usageCache.get(cacheKey)
  if (cached && cached.expires > Date.now()) return cached.value
  if (!cached && usageCache.size >= 32) {
    const oldest = usageCache.keys().next().value
    if (oldest !== undefined) usageCache.delete(oldest)
  }
  const value = (async () => {
    const send = await agentRunConnection(base, key)
    const parsed = usageSchema.safeParse(await send('/usage'))
    if (!parsed.success) throw new Error('AgentRun trả số liệu tài khoản không hợp lệ.')
    return parsed.data
  })()
  const entry = { expires: Date.now() + 5 * 60_000, value }
  usageCache.set(cacheKey, entry)
  try { return await value } catch (error) {
    if (usageCache.get(cacheKey) === entry) usageCache.delete(cacheKey)
    throw error
  }
}

export async function probeAgentRun(base?: string, token?: string, agentId?: string) {
  const send = await agentRunConnection(base, token)
  const body = await send('/agents')
  const list = Array.isArray(body) ? body : body && typeof body === 'object' ? (body as Record<string, unknown>).agents ?? (body as Record<string, unknown>).data : undefined
  const agents = z.array(z.object({ id: z.string().optional(), agent_id: z.string().optional() })).safeParse(list)
  if (!agents.success) throw new Error('Danh sách agent AgentRun không hợp lệ.')
  const selected = agentId || process.env.AGENTRUN_AGENT_ID?.trim()
  if (selected && !agents.data.some(a => (a.agent_id ?? a.id) === selected)) throw new Error('Không tìm thấy agent trong tài khoản AgentRun. Kiểm tra agent_id.')
  return { ok: true as const, message: 'Đã kết nối AgentRun Cloud; chưa kiểm chứng thực thi.' }
}
export async function cancelAgentRunRemote(base: string | undefined, token: string | undefined, runId: string) {
  if (!remoteId.safeParse(runId).success) return false
  const send = await agentRunConnection(base, token)
  await send(`/runs/${encodeURIComponent(runId)}/cancel`, { method: 'POST', body: '{}' })
  return true
}
export async function executeAgentRun(input: {
  base?: string; token?: string; maxCostUsd?: number; agentId: string; instructions: string; prompt: string
  /** Ready AgentRun file ids (brief, brand, context pack) attached to this run. */
  fileIds?: string[]
  /** Studio run id; sent as Idempotency-Key so a create retried after a lost answer never starts a second paid run. */
  idempotencyKey?: string
  active?: () => Promise<boolean>
  onRun?: (id: string, cost?: number) => Promise<void>
}) {
  if (!remoteId.safeParse(input.agentId).success) throw new Error('Chưa cấu hình agent_id AgentRun hợp lệ.')
  const active = input.active ?? (async () => true)
  if (!await active()) throw new Error('Lượt chạy đã bị dừng.')
  const send = await agentRunConnection(input.base, input.token)
  const deadline = Date.now() + 110000
  const createBody = JSON.stringify({ input: { content: `SYSTEM:\n${input.instructions}\n\nUSER:\n${input.prompt}` }, ...(input.fileIds?.length ? { file_ids: [...new Set(input.fileIds)].slice(0, 100) } : {}), effort: 'low', max_cost_usd: Math.min(agentRunMaxCost(), input.maxCostUsd ?? Infinity) })
  // AgentRun Cloud answers 503/slowly at times; with an Idempotency-Key a retry replays the run it already started.
  let createdBody: unknown
  for (let attempt = 1; ; attempt++) {
    try {
      createdBody = await send(`/agents/${encodeURIComponent(input.agentId)}/runs`, {
        method: 'POST', body: createBody, signal: AbortSignal.timeout(30000),
        ...(input.idempotencyKey ? { headers: { 'Idempotency-Key': `workos-run-${input.idempotencyKey}` } } : {}),
      })
      break
    } catch (error) {
      if (!input.idempotencyKey || !isRetryable(error) || attempt >= 4 || Date.now() + 2000 * attempt >= deadline - 30000) throw error
      await new Promise(resolve => setTimeout(resolve, 2000 * attempt))
      if (!await active()) throw new Error('Lượt chạy đã bị dừng.')
    }
  }
  const created = z.object({ run_id: remoteId }).safeParse(createdBody)
  if (!created.success) throw new Error('AgentRun chưa trả run_id hợp lệ; kiểm tra bảng điều khiển trước khi thử lại.')
  const runId = created.data.run_id
  let terminal = false
  let delay = 500
  let latestCost: number | undefined
  try {
    await input.onRun?.(runId)
    while (Date.now() < deadline) {
      if (!await active()) throw new Error('Lượt chạy đã bị dừng.')
      const remaining = deadline - Date.now()
      if (remaining <= 0) break
      const state = runSchema.safeParse(await send(`/runs/${encodeURIComponent(runId)}`, { signal: AbortSignal.timeout(Math.min(15000, remaining)) }))
      if (!state.success) throw new Error('AgentRun trả trạng thái không hợp lệ.')
      const cost = costUsd(state.data.cost)
      if (cost !== undefined && cost !== latestCost) {
        latestCost = cost
        await input.onRun?.(runId, cost)
      }
      if (['completed', 'failed', 'cancelled'].includes(state.data.status)) terminal = true
      if (state.data.status === 'completed') {
        if (!await active()) throw new Error('Lượt chạy đã bị dừng.')
        const text = agentRunText(state.data.result)
        if (!text) throw new Error('AgentRun hoàn tất nhưng không có kết quả văn bản hợp lệ.')
        return { text, runId, remoteCostUsd: cost ?? latestCost, cost: undefined, usage: undefined }
      }
      if (state.data.status === 'failed') throw new Error('AgentRun thực thi thất bại.')
      if (state.data.status === 'cancelled') throw new Error('AgentRun đã hủy lượt chạy.')
      if (state.data.status === 'input_required') throw new Error('AgentRun cần trả lời bổ sung; Studio chưa hỗ trợ tiếp tục lượt này.')
      await new Promise(resolve => setTimeout(resolve, Math.max(0, Math.min(delay, deadline - Date.now()))))
      delay = Math.min(3000, delay * 1.5)
    }
    throw new Error('AgentRun vượt thời gian chờ 110 giây.')
  } catch (error) {
    let stopped = terminal
    if (!terminal) { try { await send(`/runs/${encodeURIComponent(runId)}/cancel`, { method: 'POST', body: '{}' }); stopped = true } catch { /* Report uncertain cancellation explicitly. */ } }
    const message = error instanceof Error ? error.message : 'Lượt chạy AgentRun bị gián đoạn.'
    throw new Error(`${message} Remote run ID: ${runId}. ${stopped ? 'Lượt chạy đã kết thúc hoặc đã gửi hủy thành công.' : 'Chưa xác nhận hủy; kiểm tra AgentRun trước khi chạy lại.'}`)
  }
}

// ── Run files (POST /files → RunCreate.file_ids; GET /runs/{id}/files) ──────────────────────────────────────
const fileIdSchema = z.object({ file: z.object({ file_id: remoteId, status: z.enum(['pending', 'ready']) }) })
const runFilesSchema = z.object({ files: z.array(z.object({ path: z.string().min(1).max(1024), size_bytes: z.number().int().nonnegative(), content_type: z.string().nullable().optional(), unreadable: z.boolean().optional(), modified_at: z.string().optional() })), complete: z.boolean(), truncated: z.boolean().optional() })
/** File transport for one AgentRun account. Errors never include provider bodies or the key. */
export async function agentRunFiles(baseUrl?: string, token?: string) {
  let base: string
  try { base = runtimeAddress({ gatewayUrl: baseUrl || process.env.AGENTRUN_BASE_URL || 'https://api.agentrun.ai' }) } catch { throw new Error('AgentRun cần URL HTTPS công khai hợp lệ, không chứa thông tin đăng nhập.') }
  const key = token || (baseUrl ? '' : process.env.AGENTRUN_API_KEY?.trim())
  if (!key) throw new Error('Chưa cấu hình khóa AgentRun Cloud.')
  try { await verifyRuntimeHost(base) } catch { throw new Error('Không xác minh được địa chỉ máy chủ AgentRun công khai.') }
  const call = async (path: string, init: RequestInit & { accept?: string } = {}) => {
    let response: Response
    try {
      response = await fetch(`${base}/v2${path}`, { ...init, headers: { Authorization: `Bearer ${key}`, Accept: init.accept ?? 'application/json', ...(init.body ? { 'Content-Type': 'application/octet-stream' } : {}) }, redirect: 'manual', signal: init.signal ?? AbortSignal.timeout(60000) })
    } catch { throw new Error('Không nhận được phản hồi AgentRun khi chuyển tệp.') }
    if (!response.ok) {
      await response.body?.cancel().catch(() => {})
      throw new Error(response.status === 413 ? 'AgentRun từ chối tệp quá lớn.' : response.status === 415 ? 'AgentRun không nhận định dạng tệp này.' : response.status === 402 ? 'AgentRun yêu cầu gói trả phí hoặc thêm credit cho thao tác tệp.' : response.status === 401 || response.status === 403 ? 'AgentRun từ chối truy cập tệp; kiểm tra API key.' : `AgentRun trả lỗi HTTP ${response.status} khi chuyển tệp.`)
    }
    return response
  }
  const json = async (response: Response) => { const raw = await response.text(); if (raw.length > 2_000_000) throw new Error('Phản hồi AgentRun vượt giới hạn.'); try { return JSON.parse(raw) as unknown } catch { throw new Error('AgentRun trả dữ liệu tệp không hợp lệ.') } }
  const encodePath = (path: string) => path.split('/').map(encodeURIComponent).join('/')
  return {
    async upload(path: string, data: Uint8Array, contentType: string) {
      const sha = createHash('sha256').update(data).digest('hex')
      const query = new URLSearchParams({ path, content_type: contentType || 'application/octet-stream', sha256: sha })
      const parsed = fileIdSchema.safeParse(await json(await call(`/files?${query}`, { method: 'POST', body: data as unknown as BodyInit })))
      if (!parsed.success || parsed.data.file.status !== 'ready') throw new Error('AgentRun chưa xác nhận tệp sẵn sàng.')
      return parsed.data.file.file_id
    },
    async list(runId: string) {
      if (!remoteId.safeParse(runId).success) throw new Error('Run ID không hợp lệ.')
      const parsed = runFilesSchema.safeParse(await json(await call(`/runs/${encodeURIComponent(runId)}/files`)))
      if (!parsed.success) throw new Error('Danh sách tệp AgentRun không hợp lệ.')
      return parsed.data
    },
    async download(runId: string, path: string, maxBytes: number) {
      if (!remoteId.safeParse(runId).success) throw new Error('Run ID không hợp lệ.')
      const response = await call(`/runs/${encodeURIComponent(runId)}/files/${encodePath(path)}?download=1`, { accept: '*/*' })
      const declared = Number(response.headers.get('content-length') || 0)
      if (declared > maxBytes) { await response.body?.cancel().catch(() => {}); throw new Error('Tệp kết quả vượt giới hạn.') }
      const data = new Uint8Array(await response.arrayBuffer())
      if (data.byteLength > maxBytes) throw new Error('Tệp kết quả vượt giới hạn.')
      return data
    },
  }
}
