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
