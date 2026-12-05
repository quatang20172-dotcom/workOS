import { expect, it } from 'vitest'
import type { AgentConfig, AgentRun } from './modules'
import { agentSummary, duplicateAgentRole, renderAgentVariables } from './agent-settings'
import { defaultJobAgent } from '../legacy/lib/admin-presentation'
import { agentDollarCap } from '../server/collections/agent-settings-policy'
const agent = { id: 'a', role: 'Viết nội dung', purpose: 'writing', enabled: true } as unknown as AgentConfig
const run = (value: Partial<AgentRun>) => ({ agent: 'a', createdAt: '2026-12-04T00:00:00Z', status: 'completed', ...value }) as unknown as AgentRun
it('projects a full 30 days, retains unknown cost and separates USD and credits', () => {
  const result = agentSummary([run({ remoteCostUsd: 2 }), run({ cost: { credits: 3, source: 'estimated', model: 'm', at: '' } }), run({}), run({ agent: 'other', remoteCostUsd: 999 }), run({ createdAt: '2026-10-01', remoteCostUsd: 999 })], 'a', Date.parse('2026-12-05T00:00:00Z'))
  expect(result).toMatchObject({ runs: 3, usd: 2, credits: 3, unknown: 1, lastRun: '2026-12-04T00:00:00Z' })
})
it('flags normalized duplicate roles including disabled agents without merging them', () => {
  expect(duplicateAgentRole([agent, { ...agent, id: 'b', role: ' viết nội dung ', enabled: false }], agent)).toBe(true)
  expect(duplicateAgentRole([agent], agent)).toBe(false)
  expect(duplicateAgentRole([{ ...agent, role: '' }, { ...agent, id: 'b', role: '' }], { ...agent, role: '' })).toBe(false)
})
it('service and stage defaults drive JobDetail selection before legacy assignment and ignore disabled agents', () => {
  const quality = { ...agent, id: 'q', purpose: 'quality' as const }
  const defaults = { 'post:production': 'a', 'post:quality': 'q' }
  expect(defaultJobAgent([agent, quality], 'queued', 'post', { id: 'q', name: '' }, defaults)).toBe('a')
  expect(defaultJobAgent([agent, quality], 'qc_review', 'post', undefined, defaults)).toBe('q')
  expect(defaultJobAgent([{ ...agent, enabled: false }, quality], 'queued', 'post', undefined, defaults)).not.toBe('a')
  expect(defaultJobAgent([agent, quality], 'queued', 'new-service', undefined, { '*:production': 'a' })).toBe('a')
})
it('substitutes only supported variables in one pass', () => {
  expect(renderAgentVariables('{brief} {service} {brand_kit} {unknown}', { brief: '{service}', service: 'Logo', brand_kit: 'Brand' })).toBe('{service} Logo Brand {unknown}')
})
it('enforces USD remaining cap only where the provider supports a maximum', () => {
  const limited = { ...agent, monthlyBudgetUsd: 3, runBudgetUsd: 2 }
  const date = new Date('2026-12-05T00:00:00Z')
  expect(agentDollarCap(limited, [run({ remoteCostUsd: 2 })], 'agentrun', date)).toBe(1)
  expect(() => agentDollarCap(limited, [run({ remoteCostUsd: 3 })], 'agentrun', date)).toThrow('Đã đạt trần')
  expect(() => agentDollarCap(limited, [run({})], 'agentrun', date)).toThrow('chưa xác nhận')
  expect(() => agentDollarCap(limited, [], 'lovable', date)).toThrow('chỉ được hỗ trợ')
  expect(agentDollarCap(agent, [], 'lovable', date)).toBeUndefined()
})
