import { describe, expect, it } from 'vitest'
import { defaultWorkflow, workflowTemplateSchema } from '@/workos/lib/workflow'
import { workflowFromPreset, workflowPresets } from '@/workos/lib/workflow-presets'
import { createWorkflowRun, transitionWorkflow } from './workflow-policy'
import { autoStartNext, evaluateWorkflowRules } from './workflow-automation-policy'
import { workflowNotificationCandidates } from './workflow-notification-policy'

const now = '2026-12-05T12:00:00.000Z'
const actor = { id: 'staff', manage: true, approve: true, customer: false }
function fixture() {
  const template = defaultWorkflow()
  template.steps[1].agentId = 'agent'
  template.rules = [
    { id: 'auto', stepId: 'step-1', event: 'completed', action: 'auto_start_next' },
    { id: 'notify', stepId: 'step-1', event: 'completed', action: 'notify_customer' },
    { id: 'owner', stepId: 'step-1', event: 'completed', action: 'notify_assignee' },
    { id: 'sla', stepId: 'step-1', event: 'overdue', action: 'escalate' },
  ]
  return transitionWorkflow(createWorkflowRun(template), 'start', actor, now)
}
describe('template rule evaluation', () => {
  it('only starts a configured next AgentRun after completion and an explicit rule', () => {
    const before = fixture()
    const after = transitionWorkflow(before, 'advance', actor, now)
    expect(autoStartNext(before, before)).toBe(false)
    expect(autoStartNext(before, after)).toBe(true)
    expect(evaluateWorkflowRules(before, Date.parse(now))).toEqual([])
    expect(evaluateWorkflowRules(after, Date.parse(now)).map(r => r.id)).toEqual(['auto', 'notify', 'owner'])
    after.template.rules = []
    expect(autoStartNext(before, after)).toBe(false)
  })
  it('never starts a review gate, missing agent or unapproved output', () => {
    const before = fixture(), after = transitionWorkflow(before, 'advance', actor, now)
    after.template.steps[1].kind = 'human_review'
    expect(autoStartNext(before, after)).toBe(false)
    after.template.steps[1].kind = 'agent'; delete after.template.steps[1].agentId
    expect(autoStartNext(before, after)).toBe(false)
    expect(autoStartNext(before, before)).toBe(false)
  })
  it('escalates only the current overdue step and uses stable per-attempt outbox identities', () => {
    const before = fixture()
    const late = Date.parse(now) + 25 * 3600000
    expect(evaluateWorkflowRules(before, late).map(rule => rule.action)).toEqual(['escalate'])
    const documents = [{ order: 'o', run: before }], orders = [{ id: 'o', code: 'AIS-1', customer: 'c', reviewer: 'u', status: 'active' }]
    const users = [{ id: 'u', role: 'specialist' }, { id: 'a', role: 'admin' }]
    const candidates = workflowNotificationCandidates(documents, orders, users, late).filter(c => c.job.startsWith('workflow-rule:'))
    expect(candidates.map(c => c.recipient)).toEqual(['u', 'a'])
    expect(workflowNotificationCandidates(documents, orders, users, late)).toEqual(workflowNotificationCandidates(documents, orders, users, late))
    const after = transitionWorkflow(before, 'advance', actor, now)
    const completed = workflowNotificationCandidates([{ order: 'o', run: after }], orders, users, late).filter(c => c.job.startsWith('workflow-rule:'))
    expect(completed.map(c => c.recipient)).toEqual(['c', 'u'])
    expect(completed[0].payload.text).not.toContain('Brief')
    expect(completed[0].payload.href).toContain('/app/')
  })
  it('validates rule references and event/action combinations without breaking old JSON', () => {
    expect(workflowTemplateSchema.safeParse(defaultWorkflow()).success).toBe(true)
    const t = fixture().template
    t.rules![0].stepId = 'missing'
    expect(workflowTemplateSchema.safeParse(t).success).toBe(false)
    t.rules![0].stepId = 'step-1'; t.rules![0].event = 'overdue'
    expect(workflowTemplateSchema.safeParse(t).success).toBe(false)
  })
})
describe('opt-in workflow presets', () => {
  it('provides four independent valid drafts without assigning a service or writing data', () => {
    expect(workflowPresets).toHaveLength(4)
    for (const preset of workflowPresets) {
      const a = workflowFromPreset(preset.id, 'draft-a'), b = workflowFromPreset(preset.id, 'draft-b')
      expect(workflowTemplateSchema.safeParse(a).success).toBe(true)
      expect(a.steps.map(s => s.kind)).toEqual(['human_review', 'agent', 'agent', 'human_review', 'customer_review', 'deliver'])
      expect(a.serviceIds).toEqual([])
      a.steps[0].name = 'Changed'
      expect(b.steps[0].name).toBe('Tiếp nhận yêu cầu')
    }
    expect(() => workflowFromPreset('unknown', 'id')).toThrow()
  })
})
