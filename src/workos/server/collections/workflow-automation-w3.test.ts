import { beforeEach, expect, it, vi } from 'vitest'
import { defaultWorkflow, type WorkflowRun } from '@/workos/lib/workflow'
import { createWorkflowRun, transitionWorkflow } from './workflow-policy'
import { applyWorkflowAutomations } from './workflow-automation-policy'
import { workflowNotificationCandidates } from './workflow-notification-policy'
const storage = vi.hoisted(() => ({ read: vi.fn(), write: vi.fn() }))
vi.mock('./workflow-storage.server', () => ({ readWorkflowDocument: storage.read, writeWorkflowDocument: storage.write, serializeWorkflow: (work: () => Promise<unknown>) => work() }))
import { reconcileWorkflowAutomations } from './workflow-automation.server'

const stamp = '2026-12-01T00:00:00.000Z'
const actor = { id: 'u', manage: true, approve: true, customer: false }
const users = [{ id: 'reviewer', role: 'admin' }, { id: 'inactive', role: 'admin', active: false }]
const orders = [{ id: 'o', status: 'active', code: 'AIS-1', customer: 'c' }]
const completed = () => {
  const template = defaultWorkflow()
  template.rules = [
    { id: 'assign', stepId: 'step-1', event: 'completed', action: 'assign_reviewer', reviewerId: 'reviewer' },
    { id: 'notify', stepId: 'step-1', event: 'completed', action: 'notify_customer_template', templateEvent: 'workflow_waiting' },
  ]
  return transitionWorkflow(transitionWorkflow(createWorkflowRun(template, stamp), 'start', actor, stamp), 'advance', actor, stamp)
}
beforeEach(() => vi.resetAllMocks())
it('assigns only eligible reviewers, appends timeline activity once and does not mutate the source', () => {
  const source = completed(), before = JSON.stringify(source)
  const next = applyWorkflowAutomations(source, Date.parse(stamp), ['reviewer'])
  expect(next.reviewer).toBe('reviewer')
  expect(next.activity).toHaveLength(2)
  expect(next.revision).toBe(source.revision + 1)
  expect(applyWorkflowAutomations(next, Date.parse(stamp) + 1000, ['reviewer'])).toEqual(next)
  expect(JSON.stringify(source)).toBe(before)
  expect(applyWorkflowAutomations(source, Date.parse(stamp), []).reviewer).toBeUndefined()
  const candidates = workflowNotificationCandidates([{ order: 'o', run: next }], orders, users, Date.parse(stamp))
  expect(candidates).toEqual([expect.objectContaining({ event: 'workflow_waiting', recipient: 'c', job: 'workflow-rule:o:1:notify:step-1:1' })])
})
it('persists fresh worker state once and leaves paused orders untouched', async () => {
  let current = { order: 'o', run: completed() }
  storage.read.mockImplementation(async () => structuredClone(current))
  storage.write.mockImplementation(async (_id, _expected, next) => { current = structuredClone(next) })
  const stale = structuredClone(current)
  const result = await reconcileWorkflowAutomations([stale], orders, users, Date.parse(stamp))
  expect(result[0]).toMatchObject({ run: { reviewer: 'reviewer', activity: expect.any(Array) } })
  expect(storage.write).toHaveBeenCalledTimes(1)
  await reconcileWorkflowAutomations([stale], orders, users, Date.parse(stamp))
  expect(storage.write).toHaveBeenCalledTimes(1)
  storage.read.mockClear()
  await reconcileWorkflowAutomations([stale], [{ ...orders[0], jobState: 'on_hold' }], users, Date.parse(stamp))
  expect(storage.read).not.toHaveBeenCalled()
})
it('propagates CAS failure so a worker cannot claim persistence of lost activity', async () => {
  const current = { order: 'o', run: completed() }
  storage.read.mockResolvedValue(current)
  storage.write.mockRejectedValue(new Error('Conflict'))
  await expect(reconcileWorkflowAutomations([current], orders, users, Date.parse(stamp))).rejects.toThrow('Conflict')
})
it('records overdue escalation once per attempt and routes it to staff', () => {
  const template = defaultWorkflow()
  template.rules = [{ id: 'sla', stepId: 'step-1', event: 'overdue', action: 'escalate' }]
  const source: WorkflowRun = transitionWorkflow(createWorkflowRun(template, stamp), 'start', actor, stamp)
  const now = Date.parse(stamp) + 25 * 3600000
  const next = applyWorkflowAutomations(source, now, [])
  expect(next.activity?.[0]).toMatchObject({ stepId: 'step-1', attempt: 1, text: expect.stringContaining('quá SLA') })
  expect(applyWorkflowAutomations(next, now + 1000, [])).toEqual(next)
  const candidates = workflowNotificationCandidates([{ order: 'o', run: next }], orders, users, now)
  expect(candidates.every(c => c.recipient === 'reviewer')).toBe(true)
  expect(candidates.some(c => c.event === 'workflow_overdue')).toBe(true)
  expect(candidates.length).toBeGreaterThan(0)
})
