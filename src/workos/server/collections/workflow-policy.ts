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
