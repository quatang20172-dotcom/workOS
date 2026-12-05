import { commercialLabels, type CommercialStage, type PipelineCard } from '@/workos/lib/pipeline'
import { workflowRunSchema } from '@/workos/lib/workflow'
import { latestStep, workflowDue } from './workflow-policy'

type Row = Record<string, unknown>
const ref = (value: unknown): string => typeof value === 'string' ? value : value && typeof value === 'object' && 'id' in value ? String(value.id) : ''
export function pipelineTime(value: unknown): number | null {
  const time = typeof value === 'number' ? value : typeof value === 'string' ? Date.parse(value) : NaN
  return Number.isFinite(time) ? time : null
}
export function agingDays(value: unknown, now: number): number | null {
  const time = pipelineTime(value)
  return time === null ? null : Math.max(0, Math.floor((now - time) / 86400000))
}
export function commercialStage(row: Row, quote = false): CommercialStage | null {
  if (['canceled', 'rejected', 'expired'].includes(String(row.status))) return null
  if (quote) return row.status === 'sent' ? 'quoted' : row.status === 'accepted' ? 'deposit' : row.status === 'draft' ? 'new' : null
  if (row.deliveredAt) return 'delivered'
  if (row.status === 'completed') return 'delivered'
  if (row.status === 'awaiting_deposit') return 'deposit'
  if (row.status === 'awaiting_final') return 'final'
  if (row.jobState === 'client_review') return 'review'
  if (['accepted', 'completed'].includes(String(row.jobState)) && Number(row.paid) < Number(row.total)) return 'final'
  return row.status === 'active' ? 'production' : null
}
export function pipelineTotals(cards: Pick<PipelineCard, 'stage' | 'value'>[]) {
  return Object.fromEntries(Object.keys(commercialLabels).map(stage => {
    const list = cards.filter(card => card.stage === stage)
    return [stage, { count: list.length, value: list.reduce((sum, card) => sum + card.value, 0) }]
  })) as Record<CommercialStage, { count: number; value: number }>
}
export function buildPipeline(orders: Row[], quotes: Row[], documents: Row[], services: Row[], staff: Row[], now: number, agentRuns: Row[] = []): PipelineCard[] {
  const result: PipelineCard[] = []
  const orderedQuotes = new Set(orders.map(o => ref(o.quote)).filter(Boolean))
  const orderIds = new Set(orders.map(o => String(o.id)))
  const base = (row: Row, stage: CommercialStage, quote: boolean): PipelineCard => {
    const service = services.find(s => s.id === ref(row.service))
    const assignee = ref(row.reviewer)
    return { id: `${quote ? 'quote' : 'order'}:${row.id}`, code: String(row.code), brand: String(row.brand ?? ''),
      service: ref(row.service), serviceName: String(service?.name ?? service?.code ?? 'Dịch vụ'), assignee,
      assigneeName: String(staff.find(s => s.id === assignee)?.name ?? 'Chưa phân công'),
      createdAt: pipelineTime(row.createdAt), ageDays: agingDays(quote ? row.createdAt : row.deliveredAt ?? row.updatedAt ?? row.createdAt, now),
      ageEstimated: !quote && !row.deliveredAt, value: Math.max(0, Number.isFinite(Number(row.total)) ? Number(row.total) : 0), stage,
      href: `#/admin/${quote ? 'bao-gia' : 'viec'}/${encodeURIComponent(String(row.code))}`,
      production: !quote && !['awaiting_deposit', 'canceled', 'completed'].includes(String(row.status)) && !row.deliveredAt,
      group: `status:${row.jobState}`, groupLabel: String(row.jobState ?? 'Chưa khởi tạo'), dueAt: null,
      workflow: null, blocked: row.jobState === 'on_hold' || row.status !== 'active' && row.status !== 'awaiting_final' }
  }
  for (const quote of quotes) {
    if (orderedQuotes.has(String(quote.id)) || orderIds.has(ref(quote.order))) continue
    const stage = commercialStage(quote, true)
    if (!stage || quote.status === 'sent' && (pipelineTime(quote.expiresAt) ?? Infinity) <= now) continue
    result.push(base(quote, stage, true))
  }
  for (const order of orders) {
    const stage = commercialStage(order)
    if (!stage) continue
    const card = base(order, stage, false)
    const document = documents.find(doc => ref(doc.order) === String(order.id))
    const parsed = workflowRunSchema.safeParse(document?.run)
    if (parsed.success) {
      const run = parsed.data
      const step = run.template.steps.find(s => s.id === run.currentStep)
      const attempt = latestStep(run)
      if (step && attempt) {
        card.group = `step:${run.template.id}:v${run.templateVersion}:${step.id}`; card.groupLabel = step.name
        card.dueAt = workflowDue(run)
        card.ageDays = agingDays(attempt.startedAt, now); card.ageEstimated = false
        const marker = attempt.executionKey ? `[workflow:${order.id}:${step.id}:${attempt.attempt}:${attempt.executionKey}]\n` : null
        const evidence = marker ? agentRuns.filter(item => ref(item.order) === String(order.id) && ref(item.agent) === step.agentId && String(item.input).includes(marker)) : []
        const agentStatus = evidence.length === 1 ? evidence[0].status : null
        card.workflow = { revision: run.revision, kind: step.kind, status: attempt.status,
          owner: step.kind === 'agent' ? String(staff.find(s => s.id === step.agentId)?.name ?? 'Trợ lý AI') : step.kind === 'customer_review' ? 'Khách hàng' : card.assigneeName,
          approval: attempt.status === 'waiting_approval',
          agentState: agentStatus === 'running' ? 'running' : agentStatus === 'completed' ? 'completed' : ['failed', 'stopped', 'canceled'].includes(String(agentStatus)) ? 'failed' : undefined }
      } else if (!run.currentStep) {
        card.group = 'workflow:done'; card.groupLabel = 'Quy trình hoàn tất'
      }
    }
    result.push(card)
  }
  return result
}
