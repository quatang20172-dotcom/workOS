import { describe, expect, it } from 'vitest'
import { defaultWorkflow, workflowRunSchema, type WorkflowRun } from '@/workos/lib/workflow'
import { applyClientApproval, awaitsClientApproval, createWorkflowRun, latestStep, transitionWorkflow, type WorkflowActor } from './workflow-policy'

const t0 = '2026-12-09T01:00:00.000Z'
const now = '2026-12-09T02:00:00.000Z'
const staff: WorkflowActor = { id: 'staff', manage: true, approve: true, customer: false }
function template() {
  const t = defaultWorkflow()
  t.steps = t.steps.map(s => s.kind === 'agent' ? { ...s, agentId: 'agent' } : s)
  return t
}
/** Default 7-step run with steps 1–5 done (AI steps ran, Studio approved): current step is 6 "Khách duyệt". */
function atCustomerReview(): WorkflowRun {
  let run = createWorkflowRun(template(), t0)
  for (let i = 0; i < 5; i++) {
    const step = run.template.steps[i]
    run = transitionWorkflow(run, 'start', staff, t0, step.kind === 'agent' ? { executionKey: '00000000-0000-4000-8000-000000000000' } : {})
    if (step.kind === 'agent') run = transitionWorkflow(run, 'succeed', staff, t0, { outputRef: 'run-' + i }, true)
    if (latestStep(run)?.status === 'waiting_approval') run = transitionWorkflow(run, 'advance', staff, t0)
  }
  return run
}
const status = (run: WorkflowRun, id: string) => latestStep(run, id)?.status

describe('client approval advances the workflow (Khách duyệt → Giao)', () => {
  it('closes a pending "Khách duyệt" step and starts "Giao" waiting for final payment', () => {
    const before = atCustomerReview()
    expect(before.currentStep).toBe('step-6')
    expect(status(before, 'step-6')).toBe('pending')
    const next = applyClientApproval(before, { version: 1, actor: 'customer-1' }, now)!
    expect(next).not.toBeNull()
    expect(status(next, 'step-6')).toBe('done')
    expect(latestStep(next, 'step-6')).toMatchObject({ actor: 'customer-1', finishedAt: now, startedAt: now })
    expect(next.currentStep).toBe('step-7')
    expect(latestStep(next, 'step-7')).toMatchObject({ status: 'running', enteredAt: now, startedAt: now })
    expect(next.revision).toBe(before.revision + 1)
    expect(next.activity?.at(-1)?.text).toContain('Khách đã duyệt bản 1')
    expect(() => workflowRunSchema.parse(next)).not.toThrow()
    // the source run is not mutated
    expect(before.currentStep).toBe('step-6')
  })
  it('closes a "Khách duyệt" step that the customer had opened (waiting_approval)', () => {
    let run = atCustomerReview()
    run = transitionWorkflow(run, 'start', { id: 'c', manage: false, approve: false, customer: true }, t0)
    expect(status(run, 'step-6')).toBe('waiting_approval')
    const next = applyClientApproval(run, { version: 1, actor: 'c' }, now)!
    expect(status(next, 'step-6')).toBe('done')
    expect(latestStep(next, 'step-6')?.startedAt).toBe(t0)
    expect(next.currentStep).toBe('step-7')
  })
  it('lets "Giao" finish with the existing deliver advance once payment and files are in place', () => {
    const next = applyClientApproval(atCustomerReview(), { version: 1, actor: 'c' }, now)!
    const done = transitionWorkflow(next, 'advance', staff, now)
    expect(done.currentStep).toBeNull()
    expect(status(done, 'step-7')).toBe('done')
  })
  it('also closes a Studio review left open before the customer approved, and names steps that never ran', () => {
    let run = createWorkflowRun(template(), t0)
    run = transitionWorkflow(run, 'start', staff, t0)
    run = transitionWorkflow(run, 'advance', staff, t0) // step-1 Brief done; step-2 (AI) pending, never run
    const next = applyClientApproval(run, { version: 2, actor: 'c' }, now)!
    for (const id of ['step-1', 'step-2', 'step-3', 'step-4', 'step-5', 'step-6']) expect(status(next, id)).toBe('done')
    expect(latestStep(next, 'step-2')?.startedAt).toBeUndefined()
    expect(next.currentStep).toBe('step-7')
    expect(next.activity?.at(-1)?.text).toContain('Lập kế hoạch')
  })
  it('waits while an AI run is in flight so its result is never orphaned', () => {
    let run = createWorkflowRun(template(), t0)
    run = transitionWorkflow(transitionWorkflow(run, 'start', staff, t0), 'advance', staff, t0)
    run = transitionWorkflow(run, 'start', staff, t0, { executionKey: '00000000-0000-4000-8000-000000000000' })
    expect(status(run, 'step-2')).toBe('running')
    expect(applyClientApproval(run, { version: 1, actor: 'c' }, now)).toBeNull()
  })
  it('is idempotent: nothing to do once "Khách duyệt" is done', () => {
    const next = applyClientApproval(atCustomerReview(), { version: 1, actor: 'c' }, now)!
    expect(awaitsClientApproval(next)).toBe(false)
    expect(applyClientApproval(next, { version: 1, actor: 'c' }, now)).toBeNull()
  })
  it('does nothing for a template without a customer-review step or a finished run', () => {
    const t = template(); t.steps = t.steps.slice(0, 2)
    expect(applyClientApproval(createWorkflowRun(t, t0), { version: 1, actor: 'c' }, now)).toBeNull()
    const finished = { ...atCustomerReview(), currentStep: null }
    expect(applyClientApproval(finished, { version: 1, actor: 'c' }, now)).toBeNull()
  })
  it('after a revision loop, closes the newest "Khách duyệt" attempt', () => {
    let run = atCustomerReview()
    run = transitionWorkflow(run, 'start', { id: 'c', manage: false, approve: false, customer: true }, t0)
    run = transitionWorkflow(run, 'reject', { id: 'c', manage: false, approve: false, customer: true }, t0, { rejectionReason: 'sửa' })
    expect(run.currentStep).toBe('step-2')
    // Studio produced v2 manually; customer approved v2 without the AI steps being re-run
    const next = applyClientApproval(run, { version: 2, actor: 'c' }, now)!
    expect(latestStep(next, 'step-6')).toMatchObject({ attempt: 2, status: 'done' })
    expect(next.stepRuns.filter(s => s.stepId === 'step-6').map(s => s.status)).toEqual(['rejected', 'done'])
    expect(next.currentStep).toBe('step-7')
  })
})
