import { defaultWorkflow, workflowTemplateSchema, type WorkflowRun, type WorkflowStepRun, type WorkflowTemplate } from '@/workos/lib/workflow'

export type WorkflowActor = { id: string; manage: boolean; approve: boolean; customer: boolean }
export type WorkflowCommand = 'start' | 'advance' | 'reject' | 'retry' | 'succeed' | 'fail'
export function latestStep(run: WorkflowRun, stepId = run.currentStep) {
  return run.stepRuns.filter(item => item.stepId === stepId).at(-1)
}
export function createWorkflowRun(template: WorkflowTemplate, now = new Date().toISOString()): WorkflowRun {
  const snapshot = workflowTemplateSchema.parse(structuredClone(template))
  return { template: snapshot, templateVersion: snapshot.version, currentStep: snapshot.steps[0].id, revision: 0,
    stepRuns: snapshot.steps.map(step => ({ stepId: step.id, attempt: 1, status: 'pending', ...(step.id === snapshot.steps[0].id ? { enteredAt: now } : {}) })) }
}
export function workflowDue(run: WorkflowRun): string | null {
  const step = run.template.steps.find(step => step.id === run.currentStep)
  const current = latestStep(run)
  return step && current?.startedAt && !['done', 'rejected'].includes(current.status)
    ? new Date(Date.parse(current.startedAt) + step.slaHours * 3600000).toISOString() : null
}
export function workflowOverdue(run: WorkflowRun, now: number) {
  const due = workflowDue(run)
  return !!due && Date.parse(due) < now
}
export function nextTemplate(versions: WorkflowTemplate[], input: WorkflowTemplate, expectedVersion: number): WorkflowTemplate[] {
  const current = versions.filter(v => v.id === input.id).sort((a, b) => b.version - a.version)[0]
  if ((current?.version ?? 0) !== expectedVersion) throw new Error('Quy trình đã thay đổi. Hãy tải lại.')
  const next = workflowTemplateSchema.parse({ ...input, version: expectedVersion + 1 })
  const latest = latestTemplates(versions)
  if (latest.some(t => t.id !== next.id && t.serviceIds.some(id => next.serviceIds.includes(id))))
    throw new Error('Dịch vụ đã được gán quy trình khác. Bỏ gán trước khi chuyển.')
  return [...versions, next]
}
export function latestTemplates(versions: WorkflowTemplate[]) {
  const map = new Map<string, WorkflowTemplate>()
  for (const template of versions) if (!map.has(template.id) || map.get(template.id)!.version < template.version) map.set(template.id, template)
  return [...map.values()]
}
export function templateForService(versions: WorkflowTemplate[], serviceId: string) {
  return latestTemplates(versions).find(t => t.serviceIds.includes(serviceId)) ?? defaultWorkflow()
}
export function transitionWorkflow(source: WorkflowRun, command: WorkflowCommand, actor: WorkflowActor, now: string,
  evidence: Pick<WorkflowStepRun, 'rejectionReason' | 'agentVersion' | 'executionKey' | 'outputRef' | 'cost' | 'costUnit' | 'costSource' | 'error'> = {}, runtime = false): WorkflowRun {
  const run = structuredClone(source)
  const index = run.template.steps.findIndex(step => step.id === run.currentStep)
  const step = run.template.steps[index]
  const current = latestStep(run)
  if (!step || !current) throw new Error('Quy trình đã kết thúc.')
  const canReview = step.kind === 'customer_review' ? actor.customer : (step.kind === 'deliver' ? actor.manage : actor.approve) && !actor.customer
  if (runtime ? !['succeed', 'fail'].includes(command) || step.kind !== 'agent' : ['succeed', 'fail'].includes(command))
    throw new Error('Lệnh runtime không hợp lệ.')
  if (!runtime) {
    const allowed = command === 'start' || command === 'retry'
      ? step.kind === 'customer_review' ? actor.customer : actor.manage && !actor.customer
      : canReview
    if (!allowed) throw new Error('Bạn không có quyền xử lý bước này.')
  }
  const finish = () => {
    current.status = 'done'; current.finishedAt = now
    run.currentStep = run.template.steps[index + 1]?.id ?? null
    const next = latestStep(run)
    if (next) next.enteredAt = now
  }
  switch (command) {
    case 'start':
      if (current.status !== 'pending') throw new Error('Bước không còn chờ thực hiện.')
      if (step.kind === 'agent' && !step.agentId) throw new Error('Bước chưa được chọn agent.')
      current.enteredAt = current.enteredAt && current.enteredAt <= now ? current.enteredAt : now
      current.startedAt = now; current.actor = actor.id
      if (evidence.executionKey) current.executionKey = evidence.executionKey
      current.status = step.kind === 'human_review' || step.kind === 'customer_review' ? 'waiting_approval' : 'running'
      break
    case 'succeed':
      if (current.status !== 'running' || !evidence.outputRef) throw new Error('Kết quả không khớp bước đang chạy.')
      Object.assign(current, evidence)
      delete current.error
      if (step.approvalRequired) current.status = 'waiting_approval'
      else finish()
      break
    case 'fail':
      if (current.status !== 'running') throw new Error('Bước không chạy.')
      current.status = 'failed'; current.finishedAt = now; current.error = evidence.error ?? 'Không chạy được agent.'
      break
    case 'advance':
      if (current.status !== 'waiting_approval' && !(step.kind === 'deliver' && current.status === 'running'))
        throw new Error('Bước chưa sẵn sàng duyệt.')
      current.actor = actor.id
      finish()
      break
    case 'reject': {
      if (current.status !== 'waiting_approval') throw new Error('Bước chưa chờ duyệt.')
      current.rejectionReason = evidence.rejectionReason
      current.status = 'rejected'; current.finishedAt = now; current.actor = actor.id
      const target = run.template.steps.findIndex(item => item.id === step.onReject)
      if (target < 0 || target > index) throw new Error('Bước quay lại không hợp lệ.')
      for (const item of run.template.steps.slice(target)) {
        run.stepRuns.push({ stepId: item.id, attempt: (latestStep(run, item.id)?.attempt ?? 0) + 1, status: 'pending' })
      }
      run.currentStep = step.onReject
      latestStep(run)!.enteredAt = now
      break
    }
    case 'retry':
      if (current.status !== 'failed') throw new Error('Chỉ thử lại bước thất bại đã xác nhận.')
      run.stepRuns.push({ stepId: step.id, attempt: current.attempt + 1, status: 'pending', enteredAt: now })
      break
    default: {
      const exhaustive: never = command
      throw new Error(String(exhaustive))
    }
  }
  run.revision++
  return run
}

/** The client round approval (Duyệt tab or review link) that the workflow's "Khách duyệt" step mirrors. */
export type ClientApproval = { version: number; actor: string }
/**
 * True when the run still has its customer-review step ahead of or at the current step, i.e. a client
 * approval recorded in the review rounds may need to be reflected on the workflow.
 */
export function awaitsClientApproval(run: WorkflowRun): boolean {
  const reviewIndex = run.template.steps.findIndex(step => step.kind === 'customer_review')
  const currentIndex = run.template.steps.findIndex(step => step.id === run.currentStep)
  return reviewIndex >= 0 && currentIndex >= 0 && currentIndex <= reviewIndex
}
/**
 * A customer approval of the current version is the decision the "Khách duyệt" step waits for, so the
 * workflow follows it: every open step up to and including the customer-review step is closed, and the
 * next step (normally "Giao") is entered; a deliver step starts and waits for final payment and handover.
 * Returns null when nothing should change: no customer-review step ahead, or an AI run still in flight
 * (its runtime result is synced first so the run is never orphaned).
 */
export function applyClientApproval(source: WorkflowRun, approval: ClientApproval, now: string): WorkflowRun | null {
  if (!awaitsClientApproval(source)) return null
  const run = structuredClone(source)
  const steps = run.template.steps
  const reviewIndex = steps.findIndex(step => step.kind === 'customer_review')
  const currentIndex = steps.findIndex(step => step.id === run.currentStep)
  const closing = steps.slice(currentIndex, reviewIndex + 1)
  if (closing.some(step => latestStep(run, step.id)?.status === 'running')) return null
  const skipped: string[] = []
  for (const step of closing) {
    const item = latestStep(run, step.id)
    if (!item || item.status === 'done') continue
    if (step.kind !== 'customer_review' && !item.startedAt) skipped.push(step.name)
    item.enteredAt = item.enteredAt && item.enteredAt <= now ? item.enteredAt : now
    if (step.kind === 'customer_review') { item.startedAt ??= now; item.actor = approval.actor }
    item.status = 'done'; item.finishedAt = now
    delete item.error
  }
  const review = steps[reviewIndex]
  const next = steps[reviewIndex + 1]
  run.currentStep = next?.id ?? null
  const entered = next && latestStep(run, next.id)
  if (next && entered && entered.status === 'pending') {
    entered.enteredAt = now
    if (next.kind === 'deliver') { entered.status = 'running'; entered.startedAt = now }
  }
  const attempt = latestStep(run, review.id)?.attempt ?? 1
  run.activity = [...run.activity ?? [], {
    id: `client-approval:${review.id}:${attempt}:v${approval.version}`, at: now, stepId: review.id, attempt,
    text: `Khách đã duyệt bản ${approval.version} trong mục Duyệt; bước “${review.name}” hoàn tất${next ? `, chuyển sang “${next.name}”` : ''}.` +
      (skipped.length ? ` Các bước chưa chạy được đóng theo quyết định của khách: ${skipped.join(', ')}.` : ''),
  }]
  run.revision++
  return run
}
