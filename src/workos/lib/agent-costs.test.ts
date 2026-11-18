import { expect, it } from 'vitest'
import { apiCosts, estimatedCreditCost, serviceCosts } from './agent-costs'
import type { ToolCall } from './workforce'
import type { AgentRun } from './modules'
it('keeps unknown charges separate from zero', () => {
  const runs = [{ serviceName: 'Logo' }, { serviceName: 'Logo', cost: { source: 'confirmed', credits: 2 } }, { serviceName: 'Post', cost: { source: 'estimated', credits: 3 } }] as AgentRun[]
  expect(serviceCosts(runs)).toEqual([{ service: 'Logo', runs: 2, tokens: 0, estimatedCredits: 0, confirmedCredits: 2, unknown: 1 }, { service: 'Post', runs: 1, tokens: 0, estimatedCredits: 3, confirmedCredits: 0, unknown: 0 }])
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
