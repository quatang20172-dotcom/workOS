import { describe, expect, it, vi } from 'vitest'
import type { EvalResult, ImprovementState } from '@/workos/lib/agent-improvement'
import { approveProposal, evaluateCases, initialImprovement, meanScore, publishVersion, suiteKey } from './agent-improvement-policy'
function fixture() {
  const state = initialImprovement('Original instructions')
  state.cases = [{ id: 'case', input: 'Brief', rubric: 'Do not invent prices' }]
  state.proposals.push({ id: 'proposal', status: 'proposed', instructions: 'Improved instructions', lesson: 'Verify prices', sourceSignals: ['signal'], createdAt: '2026-12-05T00:00:00Z' })
  return state
}
function result(state: ImprovementState, version: string, score: number): EvalResult {
  return { id: version, version, score, scores: [{ caseId: 'case', score, reason: 'Reviewed' }], suite: suiteKey(state.cases), costCapUsd: 2, createdAt: '2026-12-05T00:00:00Z' }
}
describe('human reviewed improvement transitions', () => {
  it('creates an immutable candidate and never publishes on approval', () => {
    const state = fixture(), next = approveProposal(state, 'proposal', 'admin')
    expect(state.proposals[0].status).toBe('proposed')
    expect(next.proposals[0]).toMatchObject({ status: 'approved', reviewedBy: 'admin' })
    expect(next.current).toBe('v1')
    expect(next.versions[1]).toMatchObject({ id: 'v2', instructions: 'Improved instructions', lessons: ['Verify prices'] })
    expect(() => approveProposal(next, 'proposal', 'admin')).toThrow()
  })
  it('blocks missing, stale, below threshold and regressing evaluations', () => {
    const next = approveProposal(fixture(), 'proposal', 'admin')
    expect(() => publishVersion(next, 'v2', 'admin')).toThrow('ngưỡng')
    next.evals = [result(next, 'v1', 90), result(next, 'v2', 79)]
    expect(() => publishVersion(next, 'v2', 'admin')).toThrow('ngưỡng')
    next.evals[1] = result(next, 'v2', 85)
    expect(() => publishVersion(next, 'v2', 'admin')).toThrow('giảm')
    next.evals[1] = result(next, 'v2', 95)
    next.cases.push({ id: 'new', input: 'Changed', rubric: 'New criteria' })
    expect(() => publishVersion(next, 'v2', 'admin')).toThrow('ngưỡng')
  })
  it('allows equal scores at threshold and rollback only to a previously live version', () => {
    const candidate = approveProposal(fixture(), 'proposal', 'admin')
    candidate.evals = [result(candidate, 'v1', 80), result(candidate, 'v2', 80)]
    const live = publishVersion(candidate, 'v2', 'admin')
    expect(live.current).toBe('v2')
    expect(live.versions[1].evalScore).toBe(80)
    expect(publishVersion(live, 'v1', 'admin', true)).toMatchObject({ current: 'v1' })
    expect(() => publishVersion(candidate, 'v2', 'admin', true)).toThrow('đã phát hành')
    expect(candidate.current).toBe('v1')
  })
  it('respects a configurable threshold', () => {
    const next = approveProposal(fixture(), 'proposal', 'admin'); next.threshold = 95
    next.evals = [result(next, 'v1', 90), result(next, 'v2', 94)]
    expect(() => publishVersion(next, 'v2', 'admin')).toThrow('ngưỡng')
  })
})
describe('capped evaluation with a mocked runtime', () => {
  it('scores every case and divides the total cap', async () => {
    const state = fixture(); state.cases.push({ id: 'two', input: 'Second', rubric: 'Be precise' })
    const runtime = vi.fn().mockResolvedValueOnce({ score: 80, reason: 'Good' }).mockResolvedValueOnce({ score: 90, reason: 'Better' })
    const result = await evaluateCases(state.versions[0], state.cases, 4, runtime)
    expect(result.score).toBe(85)
    expect(result.scores.map(s => s.caseId)).toEqual(['case', 'two'])
    expect(runtime).toHaveBeenNthCalledWith(1, 'Original instructions', 'Brief', 'Do not invent prices', 2)
  })
  it('rejects insufficient caps before calling the runtime and fails closed on bad scores', async () => {
    const state = fixture(), runtime = vi.fn().mockResolvedValue({ score: NaN, reason: 'Invalid' })
    await expect(evaluateCases(state.versions[0], state.cases, 1, runtime)).rejects.toThrow('trần')
    expect(runtime).not.toHaveBeenCalled()
    await expect(evaluateCases(state.versions[0], state.cases, 2, runtime)).rejects.toThrow('Điểm')
    for (const scores of [[], [Infinity], [-1], [101]]) expect(() => meanScore(scores)).toThrow()
  })
})
