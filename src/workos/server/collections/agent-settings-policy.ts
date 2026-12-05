import type { AgentConfig, AgentRun } from '@/workos/lib/modules'
import { APIError } from '../payload-lite'
/** USD budgets require a provider that accepts a hard per-run maximum. */
export function agentDollarCap(agent: AgentConfig, runs: AgentRun[], kind: string, at = new Date()): number | undefined {
  const month = agent.monthlyBudgetUsd ?? 0
  const run = agent.runBudgetUsd ?? 0
  if (!month && !run) return undefined
  if (kind !== 'agentrun') throw new APIError('Trần USD chỉ được hỗ trợ bởi AgentRun. Runtime này chưa thể cưỡng chế trần; bỏ trần hoặc đổi runtime.', 400)
  let remaining = Infinity
  if (month) {
    const recent = runs.filter(r => r.agent === agent.id && r.createdAt.slice(0, 7) === at.toISOString().slice(0, 7))
    if (recent.some(r => typeof r.remoteCostUsd !== 'number' || !Number.isFinite(r.remoteCostUsd) || r.remoteCostUsd < 0)) throw new APIError('Có lượt chưa xác nhận chi phí USD; cần đối chiếu trước khi chạy tiếp.', 409)
    remaining = month - recent.reduce((sum, r) => sum + (r.remoteCostUsd ?? 0), 0)
    if (remaining <= 0) throw new APIError('Đã đạt trần chi phí tháng của trợ lý.', 429)
  }
  const cap = Math.min(run || Infinity, remaining)
  if (cap < 1) throw new APIError('Ngân sách còn lại thấp hơn mức tối thiểu 1 USD của AgentRun.', 429)
  return cap
}
