import { aiBudgetSchema } from '@/workos/lib/ai-budget'
import { brandAgentInput } from '../collections/brand-execution.server'
import { quoteBrand, digestForKit } from '../collections/brand-service.server'
import { z } from 'zod'
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission, type StaffPermission } from '@/workos/lib/staffPermissions'
import { connectionInput, customerWorkView, type WorkRequest, type WorkforceSnapshot, type McpConnection, type AgentSkill, type ToolGrant, type ToolCall } from '@/workos/lib/workforce'
import { APIError } from '../payload-lite'
import { firecrawlConnection, firecrawlId } from '../ai/firecrawl-agent.server'
import { apiCosts, serviceCosts } from '@/workos/lib/agent-costs'
import type { AgentRun } from '@/workos/lib/modules'
import { compareDocument } from '../document-safety.server'

async function user(permission?: StaffPermission) {
  const u = await appAuth.currentUser()
  if (!u || u.active === false) throw new APIError('Vui lòng đăng nhập.', 401)
  if (permission && !hasStaffPermission(u, permission)) throw new APIError('Bạn chưa được cấp quyền.', 403)
  return u
}
async function rows<T>(collection: string) { return (await (await getPayloadClient()).find({ collection, overrideAccess: true, depth: 0, limit: 0 })).docs as T[] }
async function task(id: string) { const item = (await rows<WorkRequest>('work-requests')).find(t => t.id === id); if (!item) throw new APIError('Không tìm thấy công việc.', 404); return item }
const stamp = () => new Date().toISOString()
async function change(t: WorkRequest, patch: Partial<WorkRequest>) { const next = { ...t, ...patch, updatedAt: stamp() }; await compareDocument('work-requests', t, next); return next }
export async function getWorkforce(customer?: string): Promise<WorkforceSnapshot> {
  const u = await user(); const staff = hasStaffPermission(u, 'conversations.manage') && hasStaffPermission(u, 'agents.read')
  if (u.role === 'agent') {
    const member = (await rows<{ userId: string; agent: string; active: boolean }>('agent-memberships')).find(m => m.userId === u.id && m.active)
    if (!member || customer) throw new APIError('Bạn chưa được cấp quyền.', 403)
    const requests = (await rows<WorkRequest>('work-requests')).filter(t => t.agent === member.agent).map(t => ({ ...t, customer: '', conversation: '' }))
    return { requests, connections: [], skills: [], grants: [], calls: [], canManage: false, canRun: false, canReview: false }
  }
  if (!staff && u.role !== 'customer') throw new APIError('Bạn chưa được cấp quyền.', 403)
  if (staff) await (await import('./modules')).recoverStaleRuns().catch(() => 0)
  if (!staff && customer && customer !== u.id) throw new APIError('Không được đọc công việc khách khác.', 403)
  const requests = (await rows<WorkRequest>('work-requests')).filter(t => staff ? !customer || t.customer === customer : t.customer === u.id).sort((a,b) => b.createdAt.localeCompare(a.createdAt))
  const fc = staff ? firecrawlConnection() : undefined
  const connections = staff ? [...await rows<McpConnection>('mcp-connections'), ...(fc ? [fc] : [])] : []
  return { requests: staff ? requests : requests.map(customerWorkView), connections, skills: staff ? await rows<AgentSkill>('agent-skills') : [], grants: staff ? await rows<ToolGrant>('agent-tool-grants') : [], calls: staff && hasStaffPermission(u, 'agents.manage') ? (await rows<ToolCall>('tool-calls')).filter(c => !customer || requests.some(t => t.run === c.run)).sort((a,b) => b.createdAt.localeCompare(a.createdAt)) : [], canManage: staff && hasStaffPermission(u, 'agents.manage'), canRun: staff && hasStaffPermission(u, 'work.manage'), canReview: staff && hasStaffPermission(u, 'approvals.manage') }
}
export async function createWorkRequest(input: unknown) {
  const u = await user(); if (u.role !== 'customer') throw new APIError('Chỉ khách hàng được gửi yêu cầu.', 403)
  const payload = await getPayloadClient()
  for (const collection of ['partner-memberships', 'shop-memberships']) if ((await payload.find({ collection, where: { userId: { equals: u.id }, active: { equals: true } }, overrideAccess: true, depth: 0, limit: 1 })).docs.length) throw new APIError('Dùng tài khoản chủ doanh nghiệp để giao việc.', 403)
  const data = z.object({ title: z.string().trim().min(3).max(160), brief: z.string().trim().min(5).max(8000), service: z.string().optional() }).parse(input)
  const service = data.service ? (await rows<{ id: string; name: string; active: boolean }>('services')).find(s => s.id === data.service && s.active) : undefined
  if (data.service && !service) throw new APIError('Dịch vụ không còn khả dụng.', 400)
  const conversation = (await payload.find({ collection: 'conversations', where: { customer: { equals: u.id } }, user: u, overrideAccess: false, limit: 1, depth: 0 })).docs[0] ?? await payload.create({ collection: 'conversations', data: { customer: u.id, subject: data.title, lastMessageAt: stamp() }, user: u, overrideAccess: false, depth: 0 })
  const t: WorkRequest = { ...data, serviceName: service?.name, id: crypto.randomUUID(), customer: u.id, conversation: conversation.id, status: 'requested', guidance: [], createdAt: stamp() }
  await payload.create({ collection: 'work-requests', data: t, overrideAccess: true })
  await payload.create({ collection: 'messages', data: { customer: u.id, conversation: conversation.id, sender: 'client', text: `Giao việc: ${data.title}\n${data.brief}` }, user: u, overrideAccess: false })
  return customerWorkView(t)
}
export async function assignWorkRequest(input: unknown) {
  await user('work.manage'); await user('agents.read')
  const data = z.object({ id: z.string(), agent: z.string() }).parse(input); const t = await task(data.id)
  if (!['requested','assigned','revision','failed'].includes(t.status)) throw new APIError('Công việc không thể đổi agent lúc này.', 409)
  const agent = (await (await getPayloadClient()).find({ collection: 'agent-configs', where: { id: { equals: data.agent } }, overrideAccess: true, depth: 0, limit: 1 })).docs[0]
  if (!agent?.enabled) throw new APIError('Chọn agent đang bật.', 400)
  return change(t, { agent: data.agent, status: 'assigned' })
}
export async function guideWorkRequest(input: unknown) {
  const u = await user('work.manage'); const data = z.object({ id: z.string(), text: z.string().trim().min(3).max(3000) }).parse(input); const t = await task(data.id)
  if (['approved','delivered'].includes(t.status)) throw new APIError('Công việc đã được chốt.', 409)
  return change(t, { guidance: [...t.guidance, { actor: u.id, text: data.text, at: stamp() }], ...(t.status === 'review' ? { status: 'revision' as const } : {}) })
}
export async function runWorkRequest(id: string) {
  await user('work.manage'); await user('agents.read'); const t = await task(id)
  if (!t.agent || !['assigned','revision','failed'].includes(t.status)) throw new APIError('Giao agent trước khi chạy.', 409)
  const kit = await quoteBrand(t.customer)
  const digest = kit ? await digestForKit(kit) : ''
  return (await import('./modules')).runAgent({ agent: t.agent, input: brandAgentInput(`${t.title}\n${t.brief}\nHướng dẫn Studio: ${JSON.stringify(t.guidance)}${t.output ? `\nBản trước cần sửa:\n${t.output}` : ''}`, digest), workRequest: t.id, background: true })
}
export async function reviewWorkRequest(input: unknown) {
  const u = await user('approvals.manage'); await user('agents.read')
  const data = z.object({ id: z.string(), output: z.string().trim().min(1).max(50000) }).parse(input); const t = await task(data.id)
  if (t.status !== 'review') throw new APIError('Chỉ duyệt bản đã hoàn tất.', 409)
  const runs = await rows<{ id: string; workRequest?: string }>('agent-runs')
  if ((await rows<ToolCall>('tool-calls')).some(c => runs.some(r => r.id === c.run && r.workRequest === t.id) && ['pending','approved','running'].includes(c.status))) throw new APIError('Công việc còn công cụ chờ duyệt hoặc thực thi. Xử lý nhật ký trước khi duyệt kết quả.', 409)
  if (data.output !== t.output && t.run && t.agent) {
    await (await getPayloadClient()).create({ collection: 'agent-memories', data: { id: crypto.randomUUID(), agent: t.agent, title: `Bản sửa: ${t.title}`.slice(0,160), body: `Áp dụng cách sửa đã duyệt trong công việc này:\n${data.output.slice(0,2600)}`, status: 'proposed', customer: t.customer, sourceRun: t.run, sourceWork: t.id, createdBy: u.id, createdAt: stamp() }, overrideAccess: true })
  }
  return change(t, { status: 'approved', output: data.output, approvedBy: u.id, approvedAt: stamp() })
}
export async function deliverWorkRequest(id: string) {
  const u = await user('approvals.manage'); await user('conversations.manage'); const t = await task(id)
  const supabaseAdmin = await (await import('../local-backend.server')).getBackendAdmin()
  const { data, error } = await supabaseAdmin.rpc('workos_deliver_work', { p_id: id, p_expected: JSON.parse(JSON.stringify(t)), p_actor: u.id })
  if (error || !data) throw new APIError('Chưa được duyệt hoặc đã bàn giao; tải lại để kiểm tra.', 409)
  return { ok: true }
}
export async function saveMcpConnection(input: unknown) {
  const u = await user('agents.manage'); const data = connectionInput.parse(input); const previous = data.id ? (await rows<McpConnection>('mcp-connections')).find(c => c.id === data.id) : undefined
  if (data.id && !previous) throw new APIError('Không tìm thấy kết nối.', 404)
  const id = previous?.id ?? crypto.randomUUID()
  if (previous?.url !== data.url && previous?.hasToken && !data.token) throw new APIError('Nhập khóa mới khi đổi máy chủ.', 400)
  const { probeMcp } = await import('../ai/workforce-tools.server')
  const tools = await probeMcp(data.url, data.token ?? (previous?.url === data.url ? await (await import('../ai/runtime-credentials.server')).storedRuntimeToken(`mcp-${id}`) : ''))
  if (data.token) await (await import('../ai/runtime-credentials.server')).storeRuntimeToken(`mcp-${id}`, data.token)
  const next: McpConnection = { id, ownerId: u.id, name: data.name, url: data.url, tools, state: 'ready', hasToken: Boolean(data.token || previous?.hasToken), createdAt: previous?.createdAt ?? stamp(), updatedAt: stamp() }
  if (previous) await compareDocument('mcp-connections', previous, next); else await (await getPayloadClient()).create({ collection: 'mcp-connections', data: next, overrideAccess: true })
  return next
}
export async function saveAgentSkill(input: unknown) {
  const u = await user('agents.manage'); const data = z.object({ id: z.string().optional(), name: z.string().trim().min(2).max(160), instructions: z.string().trim().min(5).max(10000), agents: z.array(z.string()).max(100), enabled: z.boolean() }).parse(input)
  const previous = data.id ? (await rows<AgentSkill>('agent-skills')).find(s => s.id === data.id) : undefined
  const next: AgentSkill = { ...data, id: previous?.id ?? crypto.randomUUID(), createdBy: previous?.createdBy ?? u.id, createdAt: previous?.createdAt ?? stamp() }
  if (previous) await compareDocument('agent-skills', previous, next); else await (await getPayloadClient()).create({ collection: 'agent-skills', data: next, overrideAccess: true })
  return next
}
export async function saveToolGrant(input: unknown) {
  const u = await user('agents.manage'); const data = z.object({ agent: z.string(), connection: z.string(), tool: z.string(), mode: z.enum(['read','approval']), enabled: z.boolean() }).parse(input)
  const c = data.connection === firecrawlId ? firecrawlConnection() : (await rows<McpConnection>('mcp-connections')).find(c => c.id === data.connection); const tool = c?.tools.find(t => t.name === data.tool)
  if (!tool || data.mode === 'read' && !tool.readOnly) throw new APIError('Công cụ thay đổi dữ liệu phải xin duyệt từng lần.', 400)
  const previous = (await rows<ToolGrant>('agent-tool-grants')).find(g => g.agent === data.agent && g.connection === data.connection && g.tool === data.tool)
  const next = { ...data, id: previous?.id ?? crypto.randomUUID(), createdBy: u.id }
  if (previous) await compareDocument('agent-tool-grants', previous, next); else await (await getPayloadClient()).create({ collection: 'agent-tool-grants', data: next, overrideAccess: true })
  return next
}
export async function reviewToolCall(input: unknown) {
  const u = await user('agents.manage'); const data = z.object({ id: z.string(), approve: z.boolean() }).parse(input); const call = (await rows<ToolCall>('tool-calls')).find(c => c.id === data.id)
  if (!call || call.status !== 'pending') throw new APIError('Yêu cầu công cụ đã thay đổi.', 409)
  await compareDocument('tool-calls', call, { ...call, status: data.approve ? 'approved' : 'denied', approvedBy: u.id, updatedAt: stamp() })
  return { ok: true }
}
export async function getAgentCostReport(workRequest?: string, agent?: string) {
  if (workRequest) { await user('agents.read'); await user('conversations.manage'); await task(workRequest) }
  else if (agent) await user('agents.read')
  else await user('finance.read')
  const runs = (await rows<AgentRun>('agent-runs')).filter(r => (!workRequest || r.workRequest === workRequest) && (!agent || r.agent === agent))
  const [calls, settings] = await Promise.all([rows<ToolCall>('tool-calls'), (await getPayloadClient()).findGlobal({ slug: 'studio-settings', overrideAccess: true, depth: 0 })])
  return { usdVndRate: aiBudgetSchema.parse(settings).usdVndRate, groups: serviceCosts(runs), apiGroups: apiCosts(runs, calls), runs: runs.map(r => ({ id: r.id, agentName: r.agentName, status: r.status, gatewayRunId: r.gatewayRunId, createdAt: r.createdAt, remoteCostUsd: r.remoteCostUsd, cost: r.cost, tokens: r.usage?.totalTokens ?? r.tokens })), balance: null, balanceMessage: 'Credit Lovable còn lại: chưa đồng bộ. Chủ workspace kiểm tra Settings → Plans & credits trước bàn giao.', moneyMessage: 'USD do runtime báo; VND quy đổi tham khảo, không phải số tiền trên chứng từ. Không quy đổi token hoặc credit thành tiền.' }
}
export async function getWorkServices() {
  await user()
  return (await rows<{ id: string; name: string; active: boolean }>('services')).filter(s => s.active).map(s => ({ id: s.id, name: s.name }))
}
