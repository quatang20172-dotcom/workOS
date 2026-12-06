import { expect, it } from 'vitest'
import { aiSpend, apiCosts, estimatedCreditCost, serviceCosts, type AiUsageEvent } from './agent-costs'
import type { ToolCall } from './workforce'
import type { AgentRun } from './modules'
it('keeps unknown charges separate from zero', () => {
  const runs = [{ serviceName: 'Logo' }, { serviceName: 'Logo', remoteCostUsd: 0 }, { serviceName: 'Logo', remoteCostUsd: .25 }, { serviceName: 'Logo', cost: { source: 'confirmed', credits: 2 } }, { serviceName: 'Post', cost: { source: 'estimated', credits: 3 } }] as AgentRun[]
  expect(serviceCosts(runs)).toEqual([{ service: 'Logo', runs: 4, tokens: 0, estimatedCredits: 0, confirmedCredits: 2, remoteUsd: .25, unknown: 1 }, { service: 'Post', runs: 1, tokens: 0, estimatedCredits: 3, confirmedCredits: 0, remoteUsd: 0, unknown: 0 }])
})
it('includes continuation steps and discounts cached tokens', () => {
  expect(estimatedCreditCost([{ input: 100, output: 10, cached: 20 }, { input: 200, output: 20, cached: 0 }], .01, .02, .001)).toBeCloseTo(3.42)
})
it('attributes external API credits only to matching runs and separates missing usage', () => {
  const runs = [{ id: 'r1', serviceName: 'Landing page' }] as AgentRun[]
  const calls = [{ run: 'r1', connection: 'api-firecrawl', status: 'completed', result: JSON.stringify({ content: [{ text: JSON.stringify({ firecrawlCreditsUsed: 2 }) }] }) }, { run: 'r1', connection: 'api-firecrawl', status: 'completed' }, { run: 'other', connection: 'api-firecrawl', status: 'completed' }] as ToolCall[]
  expect(apiCosts(runs, calls)).toEqual([{ service: 'Landing page', calls: 2, firecrawlCredits: 2, standardEstimate: .008, businessEstimate: .004, unknown: 1 }])
})
import { isStaleRun } from '../server/actions/modules'
it('releases running jobs only after 15 minutes without a result', () => {
  const at = Date.parse('2026-11-14T12:00:00Z')
  expect(isStaleRun({ status: 'running', createdAt: '2026-11-14T11:50:00Z' }, at)).toBe(false)
  expect(isStaleRun({ status: 'running', createdAt: '2026-11-14T11:40:00Z' }, at)).toBe(true)
  expect(isStaleRun({ status: 'completed', createdAt: '2026-11-14T10:00:00Z' }, at)).toBe(false)
})

it('sums a UTC month by agent and source without treating credits or missing USD as cash', () => {
  const createdAt = '2026-12-01T00:00:00.000Z'
  const runs = [
    { agent: 'a', agentName: 'Mai', createdAt, status: 'canceled', remoteCostUsd: .25 },
    { agent: 'a', agentName: 'Mai', createdAt, remoteCostUsd: 0 },
    { agent: 'b', agentName: 'Lan', createdAt, remoteCostUsd: -1 },
    { agent: 'a', agentName: 'Mai', createdAt: '2026-11-30T23:59:59.999Z', remoteCostUsd: 50 },
  ] as unknown as AgentRun[]
  const events: AiUsageEvent[] = [
    { id: 'fail', at: createdAt, source: 'public-chat', provider: 'agentrun', costUsd: .125, ok: false },
    { id: 'credit', at: createdAt, source: 'sales-chat', provider: 'lovable', credits: 10, ok: true },
    { id: 'bad', at: createdAt, source: 'sales-chat', provider: 'agentrun', costUsd: NaN, ok: true },
    { id: 'older', at: '2026-11-30T23:59:59.999Z', source: 'memory', provider: 'agentrun', costUsd: 2, ok: true },
  ]
  expect(aiSpend(runs, events, '2026-12')).toEqual({ period: '2026-12', usd: .375, unknown: 3,
    byAgent: [{ id: 'a', name: 'Mai', usd: .25, unknown: 0 }, { id: 'b', name: 'Lan', usd: 0, unknown: 1 }],
    bySource: [{ source: 'agent-run', usd: .25, unknown: 1 }, { source: 'public-chat', usd: .125, unknown: 0 }, { source: 'sales-chat', usd: 0, unknown: 2 }],
  })
})
