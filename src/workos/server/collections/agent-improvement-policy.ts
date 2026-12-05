import type { AgentVersion, EvalResult, GoldenCase, ImprovementState } from '@/workos/lib/agent-improvement'

export function initialImprovement(instructions: string): ImprovementState {
  return { revision: 0, threshold: 80, current: 'v1', versions: [{ id: 'v1', version: 1, instructions, lessons: [], createdAt: new Date().toISOString() }], proposals: [], cases: [], evals: [], signals: [], history: [] }
}
export const suiteKey = (cases: GoldenCase[]) => JSON.stringify(cases)
export function meanScore(scores: number[]) {
  if (!scores.length || scores.some(s => !Number.isFinite(s) || s < 0 || s > 100)) throw new Error('Điểm kiểm tra không hợp lệ.')
  return scores.reduce((a, b) => a + b, 0) / scores.length
}
export function latestEval(state: ImprovementState, version: string): EvalResult {
  const result = state.evals.filter(e => e.version === version && e.suite === suiteKey(state.cases)).at(-1)
  if (!state.cases.length || !result || result.scores.length !== state.cases.length || state.cases.some(c => result.scores.filter(s => s.caseId === c.id).length !== 1)) throw new Error('Chưa có kết quả trên bộ test hiện tại, không thể kiểm ngưỡng.')
  if (meanScore(result.scores.map(s => s.score)) !== result.score) throw new Error('Điểm kiểm tra không hợp lệ.')
  return result
}
export function passingEval(state: ImprovementState, version: string): EvalResult {
  const result = latestEval(state, version)
  if (result.score < state.threshold) throw new Error('Chưa đạt ngưỡng kiểm tra trên bộ test hiện tại.')
  return result
}
export function approveProposal(state: ImprovementState, id: string, actor: string) {
  const next = structuredClone(state), proposal = next.proposals.find(p => p.id === id)
  if (!proposal || proposal.status !== 'proposed') throw new Error('Đề xuất đã được xử lý.')
  const current = next.versions.find(v => v.id === next.current)!
  const version = Math.max(...next.versions.map(v => v.version)) + 1
  proposal.status = 'approved'; proposal.reviewedBy = actor
  next.versions.push({ id: `v${version}`, version, instructions: proposal.instructions, lessons: [...current.lessons, proposal.lesson], proposal: id, createdAt: new Date().toISOString() })
  return next
}
export function publishVersion(state: ImprovementState, id: string, actor: string, rollback = false) {
  const next = structuredClone(state), version = next.versions.find(v => v.id === id)
  if (!version || id === next.current) throw new Error('Phiên bản không hợp lệ.')
  if (rollback) {
    if (id !== 'v1' && !next.history.some(h => h.version === id)) throw new Error('Chỉ quay lại phiên bản đã phát hành.')
  } else {
    const candidate = passingEval(next, id), baseline = latestEval(next, next.current)
    if (candidate.score < baseline.score) throw new Error('Điểm giảm so với phiên bản hiện tại.')
    version.evalScore = candidate.score
  }
  next.current = id
  next.history.push({ version: id, actor, at: new Date().toISOString(), action: rollback ? 'rollback' : 'publish' })
  return next
}
export async function evaluateCases(version: AgentVersion, cases: GoldenCase[], cap: number, runtime: (instructions: string, input: string, rubric: string, cap: number) => Promise<{ score: number; reason: string }>) {
  if (!cases.length || !Number.isFinite(cap) || cap < cases.length * 2 || cap > 20) throw new Error('Cần bộ test và trần ít nhất 2 USD mỗi test, tối đa 20 USD.')
  const scores: { caseId: string; score: number; reason: string }[] = []
  for (const item of cases) {
    const result = await runtime([version.instructions, ...version.lessons].join('\n'), item.input, item.rubric, cap / cases.length)
    meanScore([result.score]); scores.push({ caseId: item.id, ...result })
  }
  return { scores, score: meanScore(scores.map(s => s.score)) }
}
