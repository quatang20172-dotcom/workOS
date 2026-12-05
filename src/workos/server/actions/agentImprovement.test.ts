import { beforeEach, expect, it, vi } from 'vitest'
import { initialImprovement, suiteKey } from '../collections/agent-improvement-policy'
import type { ImprovementState } from '@/workos/lib/agent-improvement'
const m = vi.hoisted(() => ({ user: vi.fn(), find: vi.fn(), read: vi.fn(), write: vi.fn(), execute: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.user } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => ({ find: m.find }) }))
vi.mock('../collections/agent-improvement-storage.server', () => ({ readImprovementDocument: m.read, writeImprovementDocument: m.write, serializeImprovement: async (work: () => Promise<unknown>) => work() }))
vi.mock('../ai/external-runtime.server', () => ({ executeExternalRuntime: m.execute }))
import { collectAgentSignals, getAgentImprovement, proposeAgentImprovement, runAgentImprovementEval, updateAgentImprovement } from './agentImprovement'
let state: ImprovementState
let records: Record<string, Record<string, any>[]>
beforeEach(() => {
  vi.resetAllMocks()
  state = initialImprovement('Original')
  records = { 'agent-configs': [{ id: 'a', runtime: 'r', remoteAgentId: 'studio', instructions: 'Original', enabled: true }], 'runtime-configs': [{ id: 'r', kind: 'agentrun', status: 'connected' }], 'agent-runs': [], orders: [], 'review-rounds': [], workflows: [] }
  m.user.mockResolvedValue({ id: 'admin', collection: 'users', active: true, role: 'admin' })
  m.find.mockImplementation(async ({ collection }) => ({ docs: records[collection] || [] }))
  m.read.mockImplementation(async () => ({ state: structuredClone(state) }))
  m.write.mockImplementation(async (_id, _expected, next) => { state = structuredClone(next.state) })
})
it('rejects anonymous, inactive, customer and unrelated membership roles before reading data', async () => {
  for (const user of [null, { role: 'customer' }, { role: 'partner' }, { role: 'admin', active: false, collection: 'users' }]) {
    m.user.mockResolvedValue(user)
    await expect(getAgentImprovement('a')).rejects.toThrow('quyền')
  }
  expect(m.find).not.toHaveBeenCalled(); expect(m.write).not.toHaveBeenCalled()
})
it('allows staff reads, requires manage permission for proposals and admin for publishing', async () => {
  m.user.mockResolvedValue({ id: 'staff', role: 'specialist', collection: 'users', active: true })
  await expect(getAgentImprovement('a')).resolves.toMatchObject({ current: 'v1' })
  await expect(proposeAgentImprovement('a')).rejects.toThrow('quyền')
  m.user.mockResolvedValue({ id: 'manager', role: 'manager', collection: 'users', active: true })
  await expect(updateAgentImprovement({ agent: 'a', revision: 0, command: 'publish', target: 'v2' })).rejects.toThrow('quản trị viên')
  await expect(runAgentImprovementEval('a', 'v1', 2)).rejects.toThrow('quản trị viên')
  expect(m.execute).not.toHaveBeenCalled()
})
it('normalizes real reviews and usage idempotently and scopes them to this agent', async () => {
  records['agent-runs'] = [{ id: 'run', agent: 'a', agentVersion: 'v1', order: 'order', status: 'completed', createdAt: '2026-12-05T01:00:00Z', completedAt: '2026-12-05T01:01:00Z', remoteCostUsd: 0.25 }, { id: 'other', agent: 'b', order: 'order', status: 'completed', completedAt: '2026-12-05T01:02:00Z' }]
  records['review-rounds'] = [{ id: 'round', order: 'order', stage: 'client', status: 'changes_requested', decidedAt: '2026-12-05T02:00:00Z', note: 'Wrong colors' }]
  records.orders = [{ id: 'order', feedback: { rating: 2, comment: 'Late', submittedAt: '2026-12-05T03:00:00Z' } }]
  await collectAgentSignals('a'); await collectAgentSignals('a')
  expect(state.signals).toHaveLength(3)
  expect(state.signals.find(s => s.kind === 'revision')).toMatchObject({ reason: 'Wrong colors', run: 'run', version: 'v1' })
  expect(state.signals.find(s => s.kind === 'usage')).toMatchObject({ costUsd: 0.25, durationMs: 60000 })
  expect(state.signals.find(s => s.kind === 'rating')?.score).toBe(25)
})
it('stores runtime suggestions as proposed and refuses stale approvals', async () => {
  state.signals.push({ id: 'signal', run: 'run', agent: 'a', kind: 'revision', reason: 'Bad', createdAt: '2026-12-05T00:00:00Z' })
  m.execute.mockResolvedValue({ text: JSON.stringify({ lesson: 'Verify', instructions: 'New instructions' }) })
  await proposeAgentImprovement('a')
  expect(state.current).toBe('v1'); expect(state.proposals[0].status).toBe('proposed')
  await expect(updateAgentImprovement({ agent: 'a', revision: 0, command: 'approve', target: state.proposals[0].id })).rejects.toThrow('đã đổi')
  await updateAgentImprovement({ agent: 'a', revision: state.revision, command: 'approve', target: state.proposals[0].id })
  expect(state.versions).toHaveLength(2); expect(state.current).toBe('v1')
})
it('generates and judges separately with two capped runtime calls, then persists scores', async () => {
  state.cases.push({ id: 'case', input: 'Task', rubric: 'No invented facts' })
  m.execute.mockResolvedValueOnce({ text: 'An answer' }).mockResolvedValueOnce({ text: '{"score":88,"reason":"Verified"}' })
  await runAgentImprovementEval('a', 'v1', 2)
  expect(m.execute).toHaveBeenCalledTimes(2)
  const generation = m.execute.mock.calls[0][1], judge = m.execute.mock.calls[1][1]
  expect(generation).toMatchObject({ prompt: 'Task', maxCostUsd: 1 })
  expect(generation.instructions).not.toContain('No invented facts')
  expect(judge.maxCostUsd).toBe(1); expect(judge.prompt).toContain('An answer')
  expect(state.evals[0]).toMatchObject({ score: 88, suite: suiteKey(state.cases), version: 'v1' })
})
it('creates a test from an authorized source signal and rejects missing criteria', async () => {
  state.signals.push({ id: 's', agent: 'a', run: 'run', kind: 'revision', reason: 'Use approved palette', createdAt: '2026-12-05T00:00:00Z' })
  records['agent-runs'] = [{ id: 'run', agent: 'a', input: 'Make a banner' }]
  await updateAgentImprovement({ agent: 'a', revision: 0, command: 'case', target: 's' })
  expect(state.cases[0]).toMatchObject({ input: 'Make a banner', rubric: 'Use approved palette', sourceSignal: 's' })
  await expect(updateAgentImprovement({ agent: 'a', revision: state.revision, command: 'case', input: 'Task' })).rejects.toThrow('tiêu chí')
})
