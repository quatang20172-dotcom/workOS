import { autoStartNext } from '../collections/workflow-automation-policy'
import { z } from 'zod'
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import { defaultWorkflow, workflowRunSchema, workflowTemplateSchema, type WorkflowRun } from '@/workos/lib/workflow'
import { awaitsClientApproval, createWorkflowRun, latestStep, latestTemplates, nextTemplate, templateForService, transitionWorkflow, workflowDue, workflowOverdue, type WorkflowActor } from '../collections/workflow-policy'
import { readWorkflowDocument, serializeWorkflow, writeWorkflowDocument } from '../collections/workflow-storage.server'
import { APIError } from '../payload-lite'
import { syncWorkflowWithClientApproval } from '../collections/workflow-review-sync.server'

type Row = Record<string, unknown>
const ref = (value: unknown): string => typeof value === 'string' ? value : value && typeof value === 'object' && 'id' in value ? String(value.id) : ''
async function identity() {
  const user = await appAuth.currentUser()
  if (!user || user.collection !== 'users' || user.active === false) throw new APIError('Vui lòng đăng nhập.', 401)
  return user
}
const canManage = (user: Parameters<typeof hasStaffPermission>[0]) => hasStaffPermission(user, 'work.manage')
const canApprove = (user: Parameters<typeof hasStaffPermission>[0]) => hasStaffPermission(user, 'approvals.manage')
const canConfigure = (user: Parameters<typeof hasStaffPermission>[0]) => hasStaffPermission(user, 'settings.manage')
const rows = async (collection: string, where?: Record<string, unknown>): Promise<Row[]> =>
  (await (await getPayloadClient()).find({ collection, where, depth: 0, limit: 0, overrideAccess: true })).docs
async function templates() {
  const doc = await readWorkflowDocument('templates')
  return { doc, versions: z.array(workflowTemplateSchema).parse(doc?.versions ?? []) }
}
export async function getWorkflowTemplates() {
  const user = await identity()
  if (!canConfigure(user) && !hasStaffPermission(user, 'work.read')) throw new APIError('Bạn không có quyền xem quy trình.', 403)
  const [stored, services, agents, users] = await Promise.all([templates(), rows('services'), rows('agent-configs'), rows('users')])
  return {
    reviewers: users.filter(u => u.active !== false && hasStaffPermission({ ...u, collection: 'users' }, 'approvals.manage')).map(u => ({ id: String(u.id), name: String(u.name ?? u.id) })),
    canConfigure: canConfigure(user), templates: latestTemplates(stored.versions), defaultTemplate: defaultWorkflow(),
    services: services.map(row => ({ id: String(row.id), name: String(row.name ?? row.code) })),
    agents: agents.filter(row => row.enabled).map(row => ({ id: String(row.id), name: String(row.name) })),
  }
}
export async function saveWorkflowTemplate(input: unknown) {
  const data = z.object({ template: workflowTemplateSchema, expectedVersion: z.number().int().nonnegative() }).strict().parse(input)
  const user = await identity()
  if (!canConfigure(user)) throw new APIError('Bạn không có quyền cấu hình quy trình.', 403)
  await serializeWorkflow(async () => {
    const { doc, versions } = await templates()
    const services = await rows('services'), agents = await rows('agent-configs')
    if (data.template.serviceIds.some(id => !services.some(row => row.id === id)) ||
      data.template.steps.some(step => step.agentId && !agents.some(row => row.id === step.agentId && row.enabled)))
      throw new APIError('Dịch vụ hoặc agent không hoạt động.', 400)
    const users = await rows('users')
    if (data.template.rules?.some(rule => rule.action === 'assign_reviewer' && !users.some(u => u.id === rule.reviewerId && u.active !== false && hasStaffPermission({ ...u, collection: 'users' }, 'approvals.manage'))))
      throw new APIError('Người duyệt không hoạt động hoặc chưa có quyền duyệt.', 400)
    const next = nextTemplate(versions, data.template, data.expectedVersion)
    await writeWorkflowDocument('templates', doc, { versions: next })
  })
  return getWorkflowTemplates()
}
async function orderContext(code: string) {
  z.string().trim().min(1).max(100).parse(code)
  const user = await identity()
  const staff = hasStaffPermission(user, 'work.read') || canManage(user) || canApprove(user)
  const customer = !staff && user.role === 'customer'
  if (!staff && !customer) throw new APIError('Bạn không có quyền xem quy trình.', 403)
  if (customer) for (const collection of ['partner-memberships', 'shop-memberships', 'agent-memberships']) {
    if ((await rows(collection, { userId: { equals: user.id }, active: { equals: true } })).length) throw new APIError('Dùng tài khoản khách hàng.', 403)
  }
  const payload = await getPayloadClient()
  const order = (await payload.find({ collection: 'orders', where: { code: { equals: code } }, user, overrideAccess: false, depth: 0, limit: 1 })).docs[0]
  if (!order || (!staff && ref(order.customer) !== user.id)) throw new APIError('Không tìm thấy đơn hàng.', 404)
  const actor: WorkflowActor = { id: user.id, manage: canManage(user), approve: canApprove(user), customer }
  return { user, order, staff, actor }
}
async function storedRun(orderId: string) {
  const doc = await readWorkflowDocument('order:' + orderId)
  return { doc, run: doc ? workflowRunSchema.parse(doc.run) : null }
}
export async function getOrderWorkflow(code: string) {
  const { order, staff, actor } = await orderContext(code)
  let { run } = await storedRun(String(order.id))
  // A customer approval recorded in the review rounds closes "Khách duyệt" here too (heals runs decided before this sync existed).
  if (run && awaitsClientApproval(run) && await syncWorkflowWithClientApproval(String(order.id), order, run).catch(() => false)) run = (await storedRun(String(order.id))).run
  if (!run) return { run: null, canStart: actor.manage, staff, canManage: actor.manage, canApprove: actor.approve }
  const agents = staff ? await rows('agent-configs') : []
  const runs = staff ? await rows('agent-runs', { order: { equals: order.id } }) : []
  return {
    staff, canStart: actor.manage, canManage: actor.manage, canApprove: actor.approve,
    run: {
      activity: staff ? run.activity ?? [] : [], reviewer: staff ? run.reviewer : undefined,
      templateName: staff ? run.template.name : 'Tiến độ của bạn', templateVersion: run.templateVersion, revision: run.revision, currentStep: run.currentStep,
      dueAt: workflowDue(run), overdue: workflowOverdue(run, Date.now()),
      steps: run.template.steps.map(step => ({
        id: step.id, name: staff ? step.name : ({ agent: 'Studio đang thực hiện', human_review: 'Studio kiểm tra', customer_review: 'Bạn duyệt kết quả', deliver: 'Bàn giao cho bạn' }[step.kind]), kind: step.kind, slaHours: step.slaHours, approvalRequired: step.approvalRequired,
        owner: step.kind === 'agent' ? String(agents.find(a => a.id === step.agentId)?.name ?? 'Trợ lý AI') : step.kind === 'customer_review' ? 'Khách hàng' : 'Studio',
      })),
      stepRuns: run.stepRuns.map(item => ({
        agentVersion: staff ? item.agentVersion : undefined, rejectionReason: staff ? item.rejectionReason : undefined, stepId: item.stepId, attempt: item.attempt, status: item.status, enteredAt: item.enteredAt, startedAt: item.startedAt, finishedAt: item.finishedAt, actor: staff ? item.actor : undefined, cost: staff ? item.cost : undefined, costUnit: staff ? item.costUnit : undefined, costSource: staff ? item.costSource : undefined,
        outputRef: staff ? item.outputRef : undefined, error: item.error ? 'Bước thất bại; Studio cần kiểm tra lượt chạy.' : undefined,
        output: staff && item.outputRef ? String(runs.find(r => r.id === item.outputRef)?.output ?? '').slice(0, 20000) : '',
      })),
    },
  }
}
export type OrderWorkflowView = Awaited<ReturnType<typeof getOrderWorkflow>>
export async function initializeOrderWorkflow(code: string) {
  const { actor, order } = await orderContext(code)
  if (!actor.manage) throw new APIError('Bạn không có quyền khởi tạo quy trình.', 403)
  if (order.status !== 'active') throw new APIError('Chỉ khởi tạo cho đơn đang hoạt động đã nhận cọc.', 409)
  await serializeWorkflow(async () => {
    const { doc } = await storedRun(String(order.id))
    if (doc) throw new APIError('Đơn đã có quy trình.', 409)
    const run = createWorkflowRun(templateForService((await templates()).versions, ref(order.service)))
    await writeWorkflowDocument('order:' + order.id, null, { order: order.id, run })
  })
  return getOrderWorkflow(code)
}
const commandInput = z.object({
  code: z.string().trim().min(1).max(100), revision: z.number().int().nonnegative(),
  reason: z.string().trim().max(2000).optional(),
  command: z.enum(['start', 'advance', 'reject', 'retry', 'sync']),
}).strict()
function marker(orderId: string, run: WorkflowRun) {
  return `[workflow:${orderId}:${run.currentStep}:${latestStep(run)?.attempt}:${latestStep(run)?.executionKey}]`
}
async function runtimeEvidence(orderId: string, run: WorkflowRun) {
  const step = run.template.steps.find(step => step.id === run.currentStep)
  const matches = (await rows('agent-runs', { order: { equals: orderId } }))
    .filter(row => ref(row.order) === orderId && row.agent === step?.agentId && !!latestStep(run)?.executionKey && String(row.input).includes(marker(orderId, run) + '\n'))
  if (matches.length > 1) throw new APIError('Có nhiều lượt chạy; cần đối soát trước khi tiếp tục.', 409)
  return matches[0]
}
async function syncAgent(orderId: string, actor: WorkflowActor) {
  await serializeWorkflow(async () => {
    const { doc, run } = await storedRun(orderId)
    if (!doc || !run || latestStep(run)?.status !== 'running') return
    const evidence = await runtimeEvidence(orderId, run)
    if (!evidence || evidence.status === 'running') return
    const credits = evidence.cost as { credits?: number; source?: 'estimated' | 'confirmed' } | undefined
    const cost = credits?.credits ?? (typeof evidence.remoteCostUsd === 'number' ? evidence.remoteCostUsd : undefined)
    const next = transitionWorkflow(run, evidence.status === 'completed' ? 'succeed' : 'fail', actor, new Date().toISOString(),
      { agentVersion: typeof evidence.agentVersion === 'string' ? evidence.agentVersion : undefined, outputRef: String(evidence.id), ...(typeof cost === 'number' && Number.isFinite(cost) && cost >= 0 ? { cost, costUnit: credits?.credits !== undefined ? 'credits' as const : 'usd' as const, costSource: credits?.source ?? 'provider' as const } : {}), error: 'Lượt chạy thất bại hoặc bị dừng.' }, true)
    await writeWorkflowDocument('order:' + orderId, doc, { order: orderId, run: next })
  })
}
async function executeWorkflow(input: unknown, automationDepth = 0): Promise<OrderWorkflowView> {
  const data = commandInput.parse(input)
  const { actor, order, user } = await orderContext(data.code)
  if (['canceled', 'awaiting_deposit'].includes(String(order.status)) || order.jobState === 'on_hold')
    throw new APIError('Đơn chưa được phép chạy quy trình.', 409)
  let before: WorkflowRun | null = null
  const execution = await serializeWorkflow(async () => {
    let execution: { run: WorkflowRun; agentId: string; prompt: string } | undefined
    const { doc, run } = await storedRun(String(order.id))
    if (!doc || !run || run.revision !== data.revision) throw new APIError('Quy trình đã thay đổi. Hãy tải lại.', 409)
    before = structuredClone(run)
    const step = run.template.steps.find(step => step.id === run.currentStep)
    if (!step) throw new APIError('Quy trình đã kết thúc.', 409)
    if (data.command === 'sync' && step.kind === 'agent') {
      if (!actor.manage || !hasStaffPermission(user, 'agents.read')) throw new APIError('Bạn không có quyền đồng bộ lượt chạy.', 403)
      return
    }
    let command = data.command
    if (step.kind === 'customer_review') {
      if (!actor.customer || !['start', 'sync', 'advance', 'reject'].includes(command)) throw new APIError('Chỉ khách hàng của đơn được quyết định bước khách duyệt.', 403)
      const rounds = await rows('review-rounds', { order: { equals: order.id }, stage: { equals: 'client' }, version: { equals: order.version } })
      const round = rounds.find(r => ref(r.order) === String(order.id) && r.stage === 'client' && r.version === order.version)
      if (!round) throw new APIError('Studio cần mở vòng khách duyệt trong mục Duyệt trước.', 409)
      if (command !== 'start') {
        if (round.status === 'changes_requested') command = 'reject'
        else if (round.status === 'approved' || round.status === 'approved_with_changes') {
          if (round.status === 'approved_with_changes' && round.minorChangesStatus !== 'accepted') throw new APIError('Chờ Studio chấp thuận sửa nhỏ.', 409)
          command = 'advance'
        } else throw new APIError('Hãy duyệt hoặc yêu cầu sửa trong mục Duyệt trước.', 409)
      }
    }
    if (command === 'sync') throw new APIError('Bước này không cần đồng bộ runtime.', 400)
    if (step.kind === 'deliver' && command === 'advance') {
      const assets = await rows('order-assets', { order: { equals: order.id }, kind: { equals: 'original' } })
      if (Number(order.paid) < Number(order.total) || !['accepted', 'completed'].includes(String(order.jobState)) ||
        !assets.some(a => ref(a.order) === String(order.id) && a.kind === 'original'))
        throw new APIError('Cần duyệt bản cuối, thanh toán đủ và tải tệp gốc trước khi xác nhận giao.', 409)
    }
    const executionKey = step.kind === 'agent' && command === 'start' ? crypto.randomUUID() : undefined
    if (executionKey) {
      if (!hasStaffPermission(user, 'agents.read')) throw new APIError('Bạn chưa có quyền chạy agent.', 403)
      const prior = await rows('agent-runs', { order: { equals: order.id } })
      // An unassigned agent step (built-in Studio workflow) is bound to a runnable agent once, on start,
      // so the run record and later runtime evidence agree on which agent owns the step.
      let assignedAgent = step.agentId
      if (!assignedAgent) {
        const [agents, runtimes] = await Promise.all([rows('agent-configs'), rows('runtime-configs')])
        assignedAgent = (await import('@/workos/lib/agent-availability')).workflowStepAgent(step, agents as never, runtimes as never)?.id
        if (assignedAgent) run.template.steps = run.template.steps.map(s => s.id === step.id ? { ...s, agentId: assignedAgent } : s)
      }
      const sources = step.inputs.map(id => {
        const item = latestStep(run, id)
        if (item?.status !== 'done') throw new APIError('Đầu vào chưa hoàn tất.', 409)
        return item.outputRef ? String(prior.find(r => r.id === item.outputRef && ref(r.order) === String(order.id))?.output ?? '') : ''
      })
      const tagged = structuredClone(run)
      latestStep(tagged)!.executionKey = executionKey
      const prompt = [marker(String(order.id), tagged), step.instructions, ...sources].join('\n')
      if (prompt.length > 8000) throw new APIError('Đầu vào vượt 8.000 ký tự của AgentRun; rút gọn hướng dẫn hoặc đầu ra trước.', 400)
      execution = { run: tagged, agentId: assignedAgent ?? '', prompt }
    }
    const next = transitionWorkflow(run, command, actor, new Date().toISOString(), { executionKey, rejectionReason: command === 'reject' ? data.reason : undefined })
    await writeWorkflowDocument('order:' + order.id, doc, { order: order.id, run: next })
    return execution
  })
  if (execution) {
    try {
      await (await import('./modules')).runAgent({ agent: execution.agentId, input: execution.prompt, orderCode: data.code })
    } catch (error) {
      const evidence = await runtimeEvidence(String(order.id), execution.run)
      if (!evidence) await serializeWorkflow(async () => {
        const { doc, run } = await storedRun(String(order.id))
        if (!doc || !run || latestStep(run)?.status !== 'running') return
        const next = transitionWorkflow(run, 'fail', actor, new Date().toISOString(), { error: 'Agent chưa nhận lượt chạy. Kiểm tra cấu hình trước khi thử lại.' }, true)
        await writeWorkflowDocument('order:' + order.id, doc, { order: order.id, run: next })
      })
      await syncAgent(String(order.id), actor)
      throw error
    }
    await syncAgent(String(order.id), actor)
  } else if (data.command === 'sync') {
    // Customer decisions were reconciled above; only agent steps need runtime evidence.
    const { run } = await storedRun(String(order.id))
    if (run?.template.steps.find(s => s.id === run.currentStep)?.kind === 'agent' && actor.manage) await syncAgent(String(order.id), actor)
  }
  const after = (await storedRun(String(order.id))).run
  if (before && after && automationDepth < 49 && actor.manage && hasStaffPermission(user, 'agents.read') && autoStartNext(before, after)) {
    // The next command rechecks order state, identity, inputs and revision before dispatch.
    try { return await executeWorkflow({ code: data.code, revision: after.revision, command: 'start' }, automationDepth + 1) }
    catch { console.error('[workos] Workflow auto-start stopped; inspect the current step before retrying.') }
  }
  return getOrderWorkflow(data.code)
}
export async function commandOrderWorkflow(input: unknown): Promise<OrderWorkflowView> {
  return executeWorkflow(input)
}
