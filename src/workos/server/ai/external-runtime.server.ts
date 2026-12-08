import { probeAgentRun, executeAgentRun, cancelAgentRunRemote } from './agentrun.server'
import { z } from 'zod'
import type { RuntimeConfig } from '@/workos/lib/modules'
import { checkedRuntimeUrl, runtimeAddress, runtimeBinding } from '@/workos/lib/runtime-config'
import { storedRuntimeToken } from './runtime-credentials.server'
import { verifyRuntimeHost } from './runtime-network.server'

const inventorySchema = z.object({ data: z.array(z.object({ id: z.string().min(1) })) })
const tokens = z.number().int().nonnegative().finite()
const completionSchema = z.object({ id: z.string().optional(), choices: z.array(z.object({ message: z.object({ content: z.string().min(1) }) })).min(1), usage: z.object({ prompt_tokens: tokens.optional(), completion_tokens: tokens.optional(), total_tokens: tokens }).optional() })
async function responseJson(response: Response) {
  const text = await response.text()
  if (text.length > 2_000_000) throw new Error('Gateway trả dữ liệu vượt giới hạn.')
  try { return JSON.parse(text) as unknown } catch { throw new Error('Gateway trả dữ liệu không phải JSON; kiểm tra endpoint, trang đăng nhập hoặc proxy.') }
}
// Credentials are loaded server-side after caller authorization; configured hosts are screened.

async function connection(runtime: RuntimeConfig, suppliedToken?: string) {
  const binding = runtimeBinding(runtime.kind)
  const rawUrl = runtime.gatewayUrl || process.env[binding.url]
  const token = suppliedToken || (runtime.hasToken ? await storedRuntimeToken(runtime.id) : '') || (runtime.gatewayUrl ? '' : process.env[binding.token])
  if (!rawUrl || !token) throw new Error(`${runtime.kind === 'openclaw' ? 'OpenClaw' : 'Clawboo'} chưa được kết nối an toàn với Studio.`)
  const base = runtimeAddress({ gatewayUrl: checkedRuntimeUrl(rawUrl), port: runtime.port })
  if (runtime.gatewayUrl) await verifyRuntimeHost(base)
  const headers = new Headers({ Accept: 'application/json', 'Content-Type': 'application/json' })
  if (runtime.kind === 'openclaw') headers.set('Authorization', `Bearer ${token}`)
  else {
    if (!/^[a-zA-Z0-9._~-]+$/.test(token)) throw new Error('Khóa Clawboo không đúng định dạng.')
    headers.set('Cookie', `clawboo_access=${token}`)
    headers.set('Origin', new URL(base).origin)
    headers.set('Sec-Fetch-Site', 'same-origin')
    headers.set('Sec-Fetch-Mode', 'cors')
  }
  return { base, headers }
}
async function request(runtime: RuntimeConfig, path: string, init: RequestInit = {}, token?: string) {
  const { base, headers } = await connection(runtime, token)
  const response = await fetch(`${base}${path}`, { ...init, headers, redirect: 'manual', signal: init.signal ?? AbortSignal.timeout(15000) })
  if (response.status >= 300 && response.status < 400) {
    await response.body?.cancel()
    throw new Error('Gateway chuyển hướng; cấu hình URL API trực tiếp. Studio không chuyển khóa sang địa chỉ khác.')
  }
  if (!response.ok) {
    await response.body?.cancel()
    throw new Error(response.status === 401 || response.status === 403 ? 'Kết nối bị từ chối; kiểm tra khóa và quyền truy cập máy agent.' : response.status === 404 ? 'Không tìm thấy API; kiểm tra endpoint hoặc bật gateway.http.endpoints.chatCompletions.enabled trên OpenClaw.' : response.status === 429 ? 'Gateway giới hạn yêu cầu hoặc hết hạn mức; kiểm tra credit nhà cung cấp trước khi thử lại.' : `Máy agent chưa sẵn sàng (${response.status}).`)
  }
  return response
}
export async function probeRuntime(runtime: RuntimeConfig, token?: string, remoteAgentId?: string) {
  const start = Date.now()
  try {
    if (runtime.kind === 'agentrun') return await probeAgentRun(runtime.gatewayUrl, token || (runtime.hasToken ? await storedRuntimeToken(runtime.id) : undefined), remoteAgentId)
    if (runtime.kind === 'openclaw') {
      const parsed = inventorySchema.safeParse(await responseJson(await request(runtime, runtime.testEndpoint || '/v1/models', {}, token)))
      if (!parsed.success) return { ok: false as const, message: 'Gateway phản hồi nhưng danh sách model/agent không đúng định dạng OpenAI.' }
      const body = parsed.data
      if (!body.data.length) return { ok: false as const, message: 'Gateway phản hồi nhưng danh sách model/agent đang trống.' }
      if (remoteAgentId && !body.data.some(a => a.id === `openclaw/${remoteAgentId}` || a.id === `openclaw:${remoteAgentId}`)) return { ok: false as const, message: `Gateway hoạt động nhưng không thấy agent "${remoteAgentId}" trên OpenClaw.` }
    } else {
      const catalog = await (await request(runtime, runtime.testEndpoint || '/api/runtimes', {}, token)).json() as { runtimes?: { id: string; connectionState: string; health?: { ok?: boolean } }[] }
      const selected = catalog.runtimes?.find(r => r.id === runtime.kind)
      if (selected?.connectionState !== 'ready' || selected.health?.ok === false) return { ok: false as const, message: 'Gateway phản hồi nhưng runtime chưa được cài hoặc chưa đăng nhập trên Clawboo.' }
      if (remoteAgentId) {
        const roster = await (await request(runtime, '/api/agents', {}, token)).json() as { agents?: { id: string; sourceId: string }[] }
        if (!roster.agents?.some(a => a.id === remoteAgentId && a.sourceId === runtime.kind)) return { ok: false as const, message: `Gateway hoạt động nhưng agent "${remoteAgentId}" không thuộc runtime này trên Clawboo.` }
      }
    }
    return { ok: true as const, message: `${remoteAgentId ? `Đã tìm thấy agent "${remoteAgentId}"; chưa kiểm chứng thực thi` : 'Kết nối Gateway thành công; chưa kiểm chứng thực thi'} (${Date.now() - start} ms).` }
  } catch (error) { const message = error instanceof Error && !/fetch|network|timeout|abort/i.test(error.message) ? error.message : 'Không nhận được phản hồi từ Gateway; kiểm tra kết nối hoặc máy đang ngủ. Chưa xác định được nguyên nhân.'; return { ok: false as const, message } }
}
export async function stopExternalRuntime(runtime: RuntimeConfig, remoteAgentId: string, remoteRunId?: string) {
  if (runtime.kind === 'agentrun') return remoteRunId ? cancelAgentRunRemote(runtime.gatewayUrl, runtime.hasToken ? await storedRuntimeToken(runtime.id) : undefined, remoteRunId) : false
  if (runtime.kind === 'openclaw') return false // HTTP compatibility API has no documented remote stop endpoint.
  const result = await responseJson(await request(runtime, `/api/agents/${encodeURIComponent(remoteAgentId)}/chat/stop`, { method: 'POST', body: '{}', signal: AbortSignal.timeout(10000) }))
  return z.object({ ok: z.literal(true) }).safeParse(result).success
}
export async function executeExternalRuntime(runtime: RuntimeConfig, input: { instructions: string; maxCostUsd?: number; prompt: string; runId: string; remoteAgentId: string; fileIds?: string[]; onRemoteRun?: (id: string, cost?: number) => Promise<void> }, active: () => Promise<boolean>) {
  if (runtime.kind === 'agentrun') return executeAgentRun({ base: runtime.gatewayUrl, token: runtime.hasToken ? await storedRuntimeToken(runtime.id) : undefined, agentId: input.remoteAgentId || process.env.AGENTRUN_AGENT_ID || '', instructions: input.instructions, maxCostUsd: input.maxCostUsd, prompt: input.prompt, fileIds: input.fileIds, idempotencyKey: input.runId, active, onRun: input.onRemoteRun })
  if (runtime.kind === 'openclaw') {
    const ctl = new AbortController()
    const deadline = setTimeout(() => ctl.abort(), 110000)
    let checking = false
    const cancelWatch = setInterval(() => {
      if (checking || ctl.signal.aborted) return
      checking = true
      void active().then(ok => { if (!ok) ctl.abort() }).catch(() => ctl.abort()).finally(() => { checking = false })
    }, 3000)
    try {
      if (!(await active())) throw new Error('Lượt chạy đã bị dừng.')
      const body = completionSchema.safeParse(await responseJson(await request(runtime, runtime.endpoint || '/v1/chat/completions', { method: 'POST', signal: ctl.signal, body: JSON.stringify({ model: `openclaw/${input.remoteAgentId}`, stream: false, user: `studio-${input.runId}`, messages: [{ role: 'system', content: input.instructions }, { role: 'user', content: input.prompt }] }) })))
      if (!body.success || !body.data.choices[0]?.message.content.trim()) throw new Error('OpenClaw trả kết quả hoặc số token không hợp lệ; kiểm tra model nhà cung cấp.')
      return { text: body.data.choices[0].message.content, runId: body.data.id ?? input.runId, usage: body.data.usage ? { source: 'provider' as const, inputTokens: body.data.usage.prompt_tokens, outputTokens: body.data.usage.completion_tokens, totalTokens: body.data.usage.total_tokens } : undefined }
    } catch (error) {
      if (ctl.signal.aborted) throw new Error('Studio ngừng chờ do hết thời gian hoặc đã hủy; OpenClaw có thể vẫn chạy. Kiểm tra trên máy agent trước khi chạy lại.')
      throw error
    } finally { clearTimeout(deadline); clearInterval(cancelWatch); ctl.abort() }
  }
  const path = `/api/agents/${encodeURIComponent(input.remoteAgentId)}/chat`
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), 110000)
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined
  try {
    // Connect before sending: avoids missing fast replies and never replays an old result.
    const stream = await request(runtime, `${path}/stream`, { signal: ctl.signal })
    reader = stream.body?.getReader()
    if (!reader) throw new Error('Clawboo không mở luồng kết quả.')
    const decoder = new TextDecoder(); let buffer = ''; let sent = false; let ownTurn = false; let output = ''; let count = 0; let started = false; let idle = false
    while (true) {
      const part = await reader.read()
      if (part.done) throw new Error('Clawboo ngắt kết nối trước khi hoàn tất.')
      buffer += decoder.decode(part.value, { stream: true }).replace(/\r\n/g, '\n')
      count += part.value.byteLength
      if (count > 2_000_000) throw new Error('Kết quả agent vượt giới hạn.')
      let split: number
      while ((split = buffer.indexOf('\n\n')) >= 0) {
        const frame = buffer.slice(0, split); buffer = buffer.slice(split + 2)
        const event = frame.split('\n').find(l => l.startsWith('event:'))?.slice(6).trim() ?? 'message'
        const raw = frame.split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).trim()).join('\n')
        if (!raw) continue
        const data = JSON.parse(raw) as { entryId?: string; role?: string; text?: string; status?: string }
        if (event === 'cursor' && !sent) {
          const accepted = await responseJson(await request(runtime, path, { method: 'POST', signal: ctl.signal, body: JSON.stringify({ message: `${input.instructions}\n\n${input.prompt}`, displayText: input.prompt, entryId: input.runId }) })); if (!z.object({ ok: z.literal(true) }).safeParse(accepted).success) throw new Error('Clawboo chưa xác nhận nhận việc.'); sent = true
        }
        if (data.entryId === input.runId && data.role === 'user') ownTurn = true
        if (ownTurn && event === 'status' && data.status === 'running') { started = true; idle = false }
        if (ownTurn && started && event === 'status' && data.status === 'idle') idle = true
        if (ownTurn && event === 'message' && data.role === 'assistant' && data.text) output += `${output ? '\n\n' : ''}${data.text}`
        if (ownTurn && event === 'status' && data.status === 'error') throw new Error('Agent Clawboo báo lỗi; kiểm tra trên máy agent.')
        if (idle && output.trim()) return { text: output, runId: input.runId, usage: undefined }
      }
      if (!(await active())) throw new Error('Lượt chạy đã bị dừng.')
    }
  } catch {
    throw new Error('Lượt chạy Clawboo chưa hoàn tất hoặc đã bị dừng; kiểm tra lịch sử trên máy agent trước khi chạy lại.')
  } finally { clearTimeout(timer); ctl.abort(); await reader?.cancel().catch(() => {}) }
}