import { beforeEach, expect, it, vi } from 'vitest'
import { defaultWorkflow, type WorkflowRun } from '@/workos/lib/workflow'
import { createWorkflowRun, transitionWorkflow } from '../collections/workflow-policy'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), read: vi.fn(), write: vi.fn(), runAgent: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
vi.mock('../collections/workflow-storage.server', () => ({
  readWorkflowDocument: m.read, writeWorkflowDocument: m.write, serializeWorkflow: (work: () => Promise<unknown>) => work(),
}))
vi.mock('./modules', () => ({ runAgent: m.runAgent }))
import { commandOrderWorkflow } from './workflow'

let run: WorkflowRun
let evidence: Record<string, unknown>[]
beforeEach(() => {
  vi.resetAllMocks(); evidence = []
  m.currentUser.mockResolvedValue({ id: 'u', collection: 'users', role: 'specialist', permissions: ['work.read', 'work.manage', 'approvals.manage', 'agents.read'] })
  const template = defaultWorkflow(); template.steps[1].agentId = 'a'; template.steps[1].approvalRequired = true
  template.rules = [{ id: 'auto', stepId: 'step-1', event: 'completed', action: 'auto_start_next' }]
  run = transitionWorkflow(createWorkflowRun(template), 'start', { id: 'u', manage: true, approve: true, customer: false }, '2026-12-05T00:00:00.000Z')
  m.read.mockImplementation(async () => ({ run: structuredClone(run) }))
  m.write.mockImplementation(async (_id, _expected, next) => { run = structuredClone(next.run) })
  m.find.mockImplementation(async ({ collection }) => ({ docs: collection === 'orders' ? [{ id: 'o', code: 'AIS-1', status: 'active', customer: 'c' }] : collection === 'agent-runs' ? evidence : collection === 'agent-configs' ? [{ id: 'a', name: 'Mai' }] : [] }))
  m.runAgent.mockImplementation(async (input) => {
    evidence.push({ id: 'evidence', order: 'o', agent: input.agent, input: input.input, status: 'completed', output: 'real-action-mock-evidence' })
    return { ok: true }
  })
})
it('auto-starts through the existing AgentRun action and stops at the next approval gate', async () => {
  const result = await commandOrderWorkflow({ code: 'AIS-1', command: 'advance', revision: 1 })
  expect(m.runAgent).toHaveBeenCalledTimes(1)
  expect(m.runAgent).toHaveBeenCalledWith(expect.objectContaining({ agent: 'a', orderCode: 'AIS-1' }))
  expect(result.run?.currentStep).toBe('step-2')
  expect(result.run?.stepRuns.find(s => s.stepId === 'step-2')).toMatchObject({ status: 'waiting_approval', outputRef: 'evidence' })
  expect(run.revision).toBe(4)
})
it('does not dispatch without an explicit template rule', async () => {
  run.template.rules = []
  await commandOrderWorkflow({ code: 'AIS-1', command: 'advance', revision: 1 })
  expect(m.runAgent).not.toHaveBeenCalled()
  expect(run.currentStep).toBe('step-2')
  expect(run.stepRuns.find(s => s.stepId === 'step-2')?.status).toBe('pending')
})
it('never borrows agent permissions for a staff member who can only approve', async () => {
  m.currentUser.mockResolvedValue({ id: 'u', collection: 'users', role: 'specialist', permissions: ['work.read', 'work.manage', 'approvals.manage'] })
  await commandOrderWorkflow({ code: 'AIS-1', command: 'advance', revision: 1 })
  expect(m.runAgent).not.toHaveBeenCalled()
})
it('rejects stale transitions before any dispatch or write', async () => {
  await expect(commandOrderWorkflow({ code: 'AIS-1', command: 'advance', revision: 0 })).rejects.toThrow('thay đổi')
  expect(m.runAgent).not.toHaveBeenCalled()
  expect(m.write).not.toHaveBeenCalled()
})

it('does not auto-start for an approver with agents.read but without work.manage', async () => {
  m.currentUser.mockResolvedValue({ id: 'u', collection: 'users', role: 'specialist', permissions: ['work.read', 'approvals.manage', 'agents.read'] })
  await commandOrderWorkflow({ code: 'AIS-1', command: 'advance', revision: 1 })
  expect(m.runAgent).not.toHaveBeenCalled()
  expect(run.currentStep).toBe('step-2')
  expect(run.stepRuns.find(s => s.stepId === 'step-2')?.status).toBe('pending')
})
