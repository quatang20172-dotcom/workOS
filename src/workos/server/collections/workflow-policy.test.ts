import { describe, expect, it } from 'vitest'
import { defaultWorkflow, workflowTemplateSchema, type WorkflowStepRun } from '@/workos/lib/workflow'
import { createWorkflowRun, latestStep, latestTemplates, nextTemplate, templateForService, transitionWorkflow, workflowDue, workflowOverdue, type WorkflowActor, type WorkflowCommand } from './workflow-policy'

const now = '2026-12-05T12:00:00.000Z'
const staff: WorkflowActor = { id: 'staff', manage: true, approve: true, customer: false }
const customer: WorkflowActor = { id: 'customer', manage: false, approve: false, customer: true }
const nobody: WorkflowActor = { id: 'x', manage: false, approve: false, customer: false }
function fixture(kind: 'agent' | 'human_review' | 'customer_review' | 'deliver' = 'agent', approvalRequired = false) {
  const template = defaultWorkflow()
  template.steps = template.steps.slice(0, 2).map((s, i) => ({ ...s, kind, approvalRequired, agentId: 'agent', onReject: i ? 'step-1' : s.id, inputs: i ? ['step-1'] : [] }))
  return createWorkflowRun(template)
}
describe('workflow template contracts and versions', () => {
  it('validates the seven default steps and isolates the run snapshot', () => {
    const template = defaultWorkflow()
    expect(workflowTemplateSchema.parse(template).steps).toHaveLength(7)
    const run = createWorkflowRun(template)
    template.steps[0].name = 'Changed'
    expect(run.template.steps[0].name).toBe('Brief')
    expect(run.templateVersion).toBe(1)
    expect(run.stepRuns.every(s => s.status === 'pending')).toBe(true)
  })
  it.each(['duplicate', 'future-input', 'future-reject', 'missing-input', 'bad-sla', 'empty', 'duplicate-service'])('rejects invalid template: %s', mode => {
    const t = defaultWorkflow()
    if (mode === 'duplicate') t.steps[1].id = t.steps[0].id
    if (mode === 'future-input') t.steps[0].inputs = [t.steps[1].id]
    if (mode === 'future-reject') t.steps[0].onReject = t.steps[1].id
    if (mode === 'missing-input') t.steps[1].inputs = ['missing']
    if (mode === 'bad-sla') t.steps[0].slaHours = NaN
    if (mode === 'empty') t.steps = []
    if (mode === 'duplicate-service') t.serviceIds = ['s', 's']
    expect(workflowTemplateSchema.safeParse(t).success).toBe(false)
  })
  it('creates immutable versions, checks expected version and prevents ambiguous assignments', () => {
    const t = { ...defaultWorkflow(), serviceIds: ['s'] }
    const versions = nextTemplate([], t, 0)
    const run = createWorkflowRun(versions[0])
    const next = nextTemplate(versions, { ...t, name: 'New name', version: 99 }, 1)
    expect(versions).toHaveLength(1)
    expect(next.map(v => v.version)).toEqual([1, 2])
    expect(latestTemplates(next)[0].name).toBe('New name')
    expect(templateForService(next, 's').version).toBe(2)
    expect(templateForService(next, 'missing').id).toBe('studio-default')
    expect(run.template.name).toBe(t.name)
    expect(() => nextTemplate(next, t, 1)).toThrow('thay đổi')
    expect(() => nextTemplate(next, { ...t, id: 'other' }, 0)).toThrow('gán')
  })
})
describe('pure workflow machine', () => {
  it('executes an agent, persists its evidence and advances exactly one step', () => {
    const source = fixture()
    const before = JSON.stringify(source)
    const started = transitionWorkflow(source, 'start', staff, now)
    expect(JSON.stringify(source)).toBe(before)
    expect(latestStep(started)).toMatchObject({ status: 'running', actor: 'staff', startedAt: now })
    const completed = transitionWorkflow(started, 'succeed', staff, now, { outputRef: 'real-run', cost: 2, costUnit: 'credits', costSource: 'estimated' }, true)
    expect(completed.currentStep).toBe('step-2')
    expect(completed.revision).toBe(2)
    expect(completed.stepRuns[0]).toMatchObject({ status: 'done', outputRef: 'real-run', cost: 2, finishedAt: now })
    expect(() => transitionWorkflow(started, 'advance', staff, now)).toThrow()
    expect(() => transitionWorkflow(started, 'succeed', staff, now, {}, true)).toThrow()
  })
  it('holds successful agent output for approval when configured', () => {
    let run = transitionWorkflow(fixture('agent', true), 'start', staff, now)
    run = transitionWorkflow(run, 'succeed', staff, now, { outputRef: 'run' }, true)
    expect(run.currentStep).toBe('step-1')
    expect(latestStep(run)?.status).toBe('waiting_approval')
    expect(transitionWorkflow(run, 'advance', staff, now).currentStep).toBe('step-2')
    expect(() => transitionWorkflow(run, 'advance', customer, now)).toThrow('quyền')
  })
  it('never advances a failed run and retries only with a new attempt', () => {
    const running = transitionWorkflow(fixture(), 'start', staff, now)
    const failed = transitionWorkflow(running, 'fail', staff, now, { error: 'Provider failed' }, true)
    expect(failed.currentStep).toBe('step-1')
    expect(latestStep(failed)?.status).toBe('failed')
    const retry = transitionWorkflow(failed, 'retry', staff, now)
    expect(retry.stepRuns.filter(s => s.stepId === 'step-1').map(s => s.status)).toEqual(['failed', 'pending'])
    expect(latestStep(retry)?.attempt).toBe(2)
    expect(() => transitionWorkflow(failed, 'advance', staff, now)).toThrow()
    expect(() => transitionWorkflow(running, 'retry', staff, now)).toThrow()
  })
  it('records rejection and resets dependent attempts without erasing history', () => {
    let run = transitionWorkflow(fixture('human_review'), 'start', staff, now)
    run = transitionWorkflow(run, 'advance', staff, now)
    run = transitionWorkflow(run, 'start', staff, now)
    run = transitionWorkflow(run, 'reject', staff, now)
    expect(run.currentStep).toBe('step-1')
    expect(run.stepRuns.slice(0, 2).map(s => s.status)).toEqual(['done', 'rejected'])
    expect(run.stepRuns.slice(2).map(s => [s.attempt, s.status])).toEqual([[2, 'pending'], [2, 'pending']])
  })
  it('allows only customer actors on customer review and staff on human steps', () => {
    const run = transitionWorkflow(fixture('customer_review'), 'start', customer, now)
    expect(transitionWorkflow(run, 'advance', customer, now).currentStep).toBe('step-2')
    expect(() => transitionWorkflow(run, 'advance', staff, now)).toThrow('quyền')
    expect(() => transitionWorkflow(run, 'reject', staff, now)).toThrow('quyền')
    expect(() => transitionWorkflow(fixture('human_review'), 'start', customer, now)).toThrow('quyền')
    expect(() => transitionWorkflow(fixture(), 'start', nobody, now)).toThrow('quyền')
  })
  it('supports delivery completion and prevents all transitions after the final step', () => {
    let run = fixture('deliver')
    for (let i = 0; i < 2; i++) {
      run = transitionWorkflow(run, 'start', staff, now)
      run = transitionWorkflow(run, 'advance', staff, now)
    }
    expect(run.currentStep).toBeNull()
    expect(workflowDue(run)).toBeNull()
    for (const command of ['start', 'advance', 'reject', 'retry', 'succeed', 'fail'] as WorkflowCommand[])
      expect(() => transitionWorkflow(run, command, staff, now)).toThrow('kết thúc')
  })
  it('requires an agent and blocks forged runtime completion', () => {
    const run = fixture()
    delete run.template.steps[0].agentId
    expect(() => transitionWorkflow(run, 'start', staff, now)).toThrow('agent')
    expect(() => transitionWorkflow(fixture(), 'succeed', staff, now, { outputRef: 'fake' })).toThrow('runtime')
    expect(() => transitionWorkflow(fixture('human_review'), 'succeed', staff, now, { outputRef: 'fake' }, true)).toThrow('runtime')
    expect(() => transitionWorkflow(fixture(), 'start', staff, now, {}, true)).toThrow('runtime')
  })
  const statuses: WorkflowStepRun['status'][] = ['pending', 'running', 'waiting_approval', 'done', 'rejected', 'failed']
  const commands: WorkflowCommand[] = ['start', 'advance', 'reject', 'retry', 'succeed', 'fail']
  for (const kind of ['agent', 'human_review', 'customer_review', 'deliver'] as const)
    for (const status of statuses)
      it(`checks every command from ${kind}/${status}`, () => {
        for (const command of commands) {
          const run = fixture(kind, true)
          run.stepRuns[0].status = status
          const runtime = command === 'succeed' || command === 'fail'
          const expected = runtime ? kind === 'agent' && status === 'running'
            : command === 'start' ? status === 'pending'
            : command === 'retry' ? status === 'failed'
            : command === 'reject' ? status === 'waiting_approval'
            : status === 'waiting_approval' || kind === 'deliver' && status === 'running'
          const apply = () => transitionWorkflow(run, command, kind === 'customer_review' ? customer : staff, now, { outputRef: 'run' }, runtime)
          if (expected) expect(apply).not.toThrow()
          else expect(apply).toThrow()
        }
      })
  it('flags SLA only after the deadline and preserves failure deadlines until retry', () => {
    const run = transitionWorkflow(fixture(), 'start', staff, now)
    const due = Date.parse(now) + 86400000
    expect(workflowDue(run)).toBe(new Date(due).toISOString())
    expect(workflowOverdue(run, due)).toBe(false)
    expect(workflowOverdue(run, due + 1)).toBe(true)
    expect(workflowOverdue(fixture(), due + 1)).toBe(false)
    const done = transitionWorkflow(run, 'succeed', staff, now, { outputRef: 'run' }, true)
    expect(workflowOverdue(done, due + 1)).toBe(false)
    const failed = transitionWorkflow(run, 'fail', staff, now, {}, true)
    expect(workflowOverdue(failed, due + 1)).toBe(true)
    expect(workflowOverdue(transitionWorkflow(failed, 'retry', staff, now), due + 1)).toBe(false)
  })
})

it('preserves entry time through start and approval, and stamps each new visit or retry', () => {
  const entered = '2026-12-01T00:00:00.000Z'
  const started = '2026-12-02T00:00:00.000Z'
  const approved = '2026-12-03T00:00:00.000Z'
  const rejected = '2026-12-04T00:00:00.000Z'
  const source = createWorkflowRun({ ...fixture('human_review').template }, entered)
  expect(latestStep(source)?.enteredAt).toBe(entered)
  const running = transitionWorkflow(source, 'start', staff, started)
  expect(latestStep(running)?.enteredAt).toBe(entered)
  const next = transitionWorkflow(running, 'advance', staff, approved)
  expect(latestStep(next)?.enteredAt).toBe(approved)
  const waiting = transitionWorkflow(next, 'start', staff, approved)
  const rework = transitionWorkflow(waiting, 'reject', staff, rejected)
  expect(latestStep(rework)).toMatchObject({ stepId: 'step-1', attempt: 2, enteredAt: rejected })
  expect(rework.stepRuns[0].enteredAt).toBe(entered)
  const failed = transitionWorkflow(transitionWorkflow(fixture(), 'start', staff, started), 'fail', staff, approved, {}, true)
  expect(latestStep(transitionWorkflow(failed, 'retry', staff, rejected))).toMatchObject({ attempt: 2, enteredAt: rejected })
})
