import type { WorkflowRun } from '@/workos/lib/workflow'
import { latestStep, workflowOverdue } from './workflow-policy'

export function evaluateWorkflowRules(run: WorkflowRun, now: number) {
  return (run.template.rules ?? []).flatMap(rule => {
    const attempt = latestStep(run, rule.stepId)
    const matches = rule.event === 'completed' ? attempt?.status === 'done' : run.currentStep === rule.stepId && workflowOverdue(run, now)
    return matches && attempt ? [{ ...rule, attempt: attempt.attempt }] : []
  })
}
export function autoStartNext(before: WorkflowRun, after: WorkflowRun): boolean {
  if (before.currentStep === after.currentStep || !before.currentStep || !after.currentStep) return false
  if (before.template.id !== after.template.id || before.templateVersion !== after.templateVersion) return false
  const completedIndex = before.template.steps.findIndex(s => s.id === before.currentStep)
  if (before.template.steps[completedIndex + 1]?.id !== after.currentStep) return false
  const next = after.template.steps.find(s => s.id === after.currentStep)
  return next?.kind === 'agent' && !!next.agentId && latestStep(after)?.status === 'pending' &&
    (after.template.rules ?? []).some(rule => rule.stepId === before.currentStep && rule.event === 'completed' && rule.action === 'auto_start_next') &&
    latestStep(before)?.status !== 'done' && latestStep(after, before.currentStep)?.status === 'done'
}

/** Idempotent activity evidence for the worker; no provider calls or order writes. */
export function applyWorkflowAutomations(source: WorkflowRun, now: number, reviewers: string[]): WorkflowRun {
  const run = structuredClone(source)
  const labels = { assign_reviewer: 'Đã phân công người duyệt', notify_customer_template: 'Đã ghi nhận yêu cầu thông báo khách theo mẫu',
    notify_customer: 'Đã ghi nhận yêu cầu thông báo khách', notify_assignee: 'Đã ghi nhận yêu cầu thông báo người phụ trách',
    escalate: 'Bước quá SLA: đã ghi nhận yêu cầu báo quản trị viên và người phụ trách', auto_start_next: '' }
  for (const rule of evaluateWorkflowRules(run, now)) {
    if (rule.action === 'auto_start_next') continue
    const id = `${run.templateVersion}:${rule.id}:${rule.stepId}:${rule.attempt}`
    if (run.activity?.some(item => item.id === id)) continue
    if (rule.action === 'assign_reviewer') {
      if (!rule.reviewerId || !reviewers.includes(rule.reviewerId)) continue
      run.reviewer = rule.reviewerId
    }
    run.activity = [...run.activity ?? [], { id, at: new Date(now).toISOString(), stepId: rule.stepId, attempt: rule.attempt,
      text: labels[rule.action] + (rule.action === 'assign_reviewer' ? `: ${rule.reviewerId}` : '') }]
  }
  if ((run.activity?.length ?? 0) !== (source.activity?.length ?? 0)) run.revision++
  return run
}
