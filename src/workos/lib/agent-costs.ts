import type { AgentRun } from './modules'
import type { ToolCall } from './workforce'
import { periodOf } from './billing'
export type AgentCost = { credits: number; source: 'estimated' | 'confirmed'; model: string; at: string }
export type AiUsageSource = 'sales-chat' | 'public-chat' | 'knowledge-test' | 'memory' | 'other'
export type AiUsageEvent = { id: string; at: string; source: AiUsageSource; provider: 'agentrun' | 'lovable' | 'openai' | 'gemini' | 'other'; remoteRunId?: string; costUsd?: number; credits?: number; tokens?: number; customer?: string; ok: boolean; error?: string }
export const knownUsd = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0

export function aiSpend(runs: AgentRun[], events: AiUsageEvent[], period: string) {
  const total = { usd: 0, unknown: 0 }
  const byAgent = new Map<string, { id: string; name: string; usd: number; unknown: number }>()
  const bySource = new Map<AiUsageSource | 'agent-run', { source: AiUsageSource | 'agent-run'; usd: number; unknown: number }>()
  function add(bucket: { usd: number; unknown: number }, value: unknown) {
    if (knownUsd(value)) bucket.usd += value
    else bucket.unknown++
  }
  function addSource(source: AiUsageSource | 'agent-run', value: unknown) {
    const bucket = bySource.get(source) ?? { source, usd: 0, unknown: 0 }
    add(bucket, value)
    bySource.set(source, bucket)
    add(total, value)
  }
  for (const run of runs) {
    if (periodOf(run.createdAt) !== period) continue
    const bucket = byAgent.get(run.agent) ?? { id: run.agent, name: run.agentName, usd: 0, unknown: 0 }
    add(bucket, run.remoteCostUsd)
    byAgent.set(run.agent, bucket)
    addSource('agent-run', run.remoteCostUsd)
  }
  for (const event of events) if (periodOf(event.at) === period) addSource(event.source, event.costUsd)
  return { period, ...total, byAgent: [...byAgent.values()], bySource: [...bySource.values()] }
}

export function serviceCosts(runs: AgentRun[]) {
  const groups = new Map<string, { service: string; runs: number; tokens: number; estimatedCredits: number; confirmedCredits: number; remoteUsd: number; unknown: number }>()
  for (const run of runs) {
    const service = run.serviceName || 'Chưa gắn dịch vụ'
    const group = groups.get(service) ?? { service, runs: 0, tokens: 0, estimatedCredits: 0, confirmedCredits: 0, remoteUsd: 0, unknown: 0 }
    group.runs++; group.tokens += run.usage?.totalTokens ?? run.tokens ?? 0
    if (knownUsd(run.remoteCostUsd)) group.remoteUsd += run.remoteCostUsd
    if (!run.cost) { if (!knownUsd(run.remoteCostUsd)) group.unknown++ }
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
