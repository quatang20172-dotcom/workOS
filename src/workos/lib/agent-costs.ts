import type { AgentRun } from './modules'
import type { ToolCall } from './workforce'
export type AgentCost = { credits: number; source: 'estimated' | 'confirmed'; model: string; at: string }
export function serviceCosts(runs: AgentRun[]) {
  const groups = new Map<string, { service: string; runs: number; tokens: number; estimatedCredits: number; confirmedCredits: number; unknown: number }>()
  for (const run of runs) {
    const service = run.serviceName || 'Chưa gắn dịch vụ'
    const group = groups.get(service) ?? { service, runs: 0, tokens: 0, estimatedCredits: 0, confirmedCredits: 0, unknown: 0 }
    group.runs++; group.tokens += run.usage?.totalTokens ?? run.tokens ?? 0
    if (!run.cost) group.unknown++
    else if (run.cost.source === 'confirmed') group.confirmedCredits += run.cost.credits
    else group.estimatedCredits += run.cost.credits
    groups.set(service, group)
  }
  return [...groups.values()]
}
export function apiCosts(runs: AgentRun[], calls: ToolCall[]) {
  const groups = new Map<string, { service: string; calls: number; firecrawlCredits: number; standardEstimate: number; businessEstimate: number; unknown: number }>()
  for (const call of calls) {
    const run = runs.find(r => r.id === call.run)
    if (!run || call.connection !== 'api-firecrawl' || call.status !== 'completed') continue
    const service = run.serviceName || 'Chưa gắn dịch vụ'
    const group = groups.get(service) ?? { service, calls: 0, firecrawlCredits: 0, standardEstimate: 0, businessEstimate: 0, unknown: 0 }
    group.calls++
    let units: unknown
    try { const result = JSON.parse(call.result || '{}'); units = JSON.parse(result.content?.[0]?.text || '{}').firecrawlCreditsUsed } catch { /* Unavailable usage remains unknown. */ }
    if (typeof units === 'number' && Number.isFinite(units) && units >= 0) {
      group.firecrawlCredits += units; group.standardEstimate += units * .004; group.businessEstimate += units * .002
    } else group.unknown++
    groups.set(service, group)
  }
  return [...groups.values()]
}
export function estimatedCreditCost(steps: { input: number; output: number; cached: number }[], inputRate: number, outputRate: number, cacheRate: number) {
  return steps.reduce((sum, s) => sum + Math.max(0, s.input - s.cached) * inputRate + s.cached * cacheRate + s.output * outputRate, 0)
}
