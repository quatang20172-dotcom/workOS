import type { AgentConfig, AgentRun } from './modules'
export type AgentSummary = { lastRun?: string; runs: number; usd: number; credits: number; unknown: number }
export function agentSummary(runs: AgentRun[], agent: string, now = Date.now()): AgentSummary {
  const own = runs.filter(r => r.agent === agent)
  const recent = own.filter(r => { const at = Date.parse(r.createdAt); return at >= now - 30 * 86400000 && at <= now })
  return { lastRun: own.map(r => r.createdAt).sort().at(-1), runs: recent.length,
    usd: recent.reduce((sum, r) => sum + (typeof r.remoteCostUsd === 'number' && Number.isFinite(r.remoteCostUsd) ? r.remoteCostUsd : 0), 0),
    credits: recent.reduce((sum, r) => sum + (r.cost?.credits ?? 0), 0),
    unknown: recent.filter(r => r.remoteCostUsd === undefined && !r.cost).length }
}
export function duplicateAgentRole(agents: AgentConfig[], agent: AgentConfig) {
  const role = agent.role?.trim().toLocaleLowerCase('vi-VN')
  return Boolean(role && agents.some(a => a.id !== agent.id && a.role?.trim().toLocaleLowerCase('vi-VN') === role))
}
export function agentStage(job: string) { return ['submitted', 'qc_review', 'pending_approval'].includes(job) ? 'quality' : 'production' }
export function renderAgentVariables(instructions: string, values: { brand_kit: string; brief: string; service: string }) {
  return instructions.replace(/\{(brand_kit|brief|service)\}/g, (_, key: keyof typeof values) => values[key])
}
