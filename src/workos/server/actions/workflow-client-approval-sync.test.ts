import { beforeEach, expect, it, vi } from 'vitest'
import { defaultWorkflow, type WorkflowRun } from '@/workos/lib/workflow'
import { createWorkflowRun, latestStep, transitionWorkflow, type WorkflowActor } from '../collections/workflow-policy'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findByID: vi.fn(), read: vi.fn(), write: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
vi.mock('../collections/workflow-storage.server', () => ({
  readWorkflowDocument: m.read, writeWorkflowDocument: m.write, serializeWorkflow: (work: () => Promise<unknown>) => work(),
}))
import { getOrderWorkflow } from './workflow'
import { syncWorkflowWithClientApproval } from '../collections/workflow-review-sync.server'

const t0 = '2026-12-09T01:00:00.000Z'
const staff: WorkflowActor = { id: 'staff', manage: true, approve: true, customer: false }
function atCustomerReview(): WorkflowRun {
  const t = defaultWorkflow(); t.steps = t.steps.map(s => s.kind === 'agent' ? { ...s, agentId: 'agent' } : s)
  let run = createWorkflowRun(t, t0)
  for (let i = 0; i < 5; i++) {
    const kind = run.template.steps[i].kind
    run = transitionWorkflow(run, 'start', staff, t0, kind === 'agent' ? { executionKey: '00000000-0000-4000-8000-000000000000' } : {})
    if (kind === 'agent') run = transitionWorkflow(run, 'succeed', staff, t0, { outputRef: 'r' + i }, true)
    if (latestStep(run)?.status === 'waiting_approval') run = transitionWorkflow(run, 'advance', staff, t0)
  }
  return run
}
const order = { id: 'o', code: 'AIS-1', customer: 'c', version: 1, status: 'active' }
let doc: Record<string, unknown> | null
let rounds: Record<string, unknown>[]
beforeEach(() => {
  vi.resetAllMocks()
  doc = { order: 'o', run: atCustomerReview() }
  rounds = []
  m.currentUser.mockResolvedValue({ id: 'u', collection: 'users', role: 'specialist', permissions: ['work.read'] })
  m.read.mockImplementation(async () => structuredClone(doc))
  m.write.mockImplementation(async (_id: string, _expected: unknown, next: Record<string, unknown>) => { doc = structuredClone(next) })
  m.findByID.mockResolvedValue(order)
  m.find.mockImplementation(async ({ collection }: { collection: string }) => ({ docs: collection === 'orders' ? [order] : collection === 'review-rounds' ? rounds : [] }))
})
const run = () => (doc as { run: WorkflowRun }).run

it('moves "Khách duyệt" to done and "Giao" to running once the client round of the current version is approved', async () => {
  rounds = [{ id: 'r', order: 'o', stage: 'client', version: 1, status: 'approved', decidedBy: 'c' }]
  expect(await syncWorkflowWithClientApproval('o')).toBe(true)
  expect(latestStep(run(), 'step-6')).toMatchObject({ status: 'done', actor: 'c' })
  expect(run().currentStep).toBe('step-7')
  expect(latestStep(run(), 'step-7')?.status).toBe('running')
  expect(m.write).toHaveBeenCalledTimes(1)
  // idempotent
  expect(await syncWorkflowWithClientApproval('o')).toBe(false)
  expect(m.write).toHaveBeenCalledTimes(1)
})
it('ignores pending, changes-requested, other-version and unaccepted minor-change rounds', async () => {
  for (const r of [{ status: 'pending' }, { status: 'changes_requested' }, { status: 'approved', version: 0 }, { status: 'approved_with_changes', minorChangesStatus: 'pending' }]) {
    rounds = [{ id: 'r', order: 'o', stage: 'client', version: 1, ...r }]
    expect(await syncWorkflowWithClientApproval('o')).toBe(false)
  }
  rounds = [{ id: 'r', order: 'o', stage: 'internal_qc', version: 1, status: 'approved' }]
  expect(await syncWorkflowWithClientApproval('o')).toBe(false)
  expect(m.write).not.toHaveBeenCalled()
})
it('accepts approved-with-changes once Studio accepted the minor changes', async () => {
  rounds = [{ id: 'r', order: 'o', stage: 'client', version: 1, status: 'approved_with_changes', minorChangesStatus: 'accepted' }]
  expect(await syncWorkflowWithClientApproval('o')).toBe(true)
  expect(run().currentStep).toBe('step-7')
})
it('heals an order approved before the sync existed when Studio opens the workflow panel', async () => {
  rounds = [{ id: 'r', order: 'o', stage: 'client', version: 1, status: 'approved', decidedBy: 'c' }]
  const view = await getOrderWorkflow('AIS-1')
  expect(view.run?.currentStep).toBe('step-7')
  expect(view.run?.stepRuns.filter(s => s.stepId === 'step-6').at(-1)?.status).toBe('done')
  expect(view.run?.stepRuns.filter(s => s.stepId === 'step-7').at(-1)?.status).toBe('running')
})
it('does not touch a canceled order', async () => {
  m.findByID.mockResolvedValue({ ...order, status: 'canceled' })
  rounds = [{ id: 'r', order: 'o', stage: 'client', version: 1, status: 'approved' }]
  expect(await syncWorkflowWithClientApproval('o')).toBe(false)
  expect(m.write).not.toHaveBeenCalled()
})
