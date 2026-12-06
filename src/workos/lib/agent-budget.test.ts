import { describe, expect, it } from 'vitest'
import { agentUsage, budgetBlock, uptime, type AgentRun } from './modules'
const run = (o: Partial<AgentRun>): AgentRun => ({ id: 'r', agent: 'a', agentName: 'A', actor: 'u', input: '', status: 'completed', output: '', error: '', gatewayRunId: '', createdAt: '2026-11-05T00:00:00Z', ...o })
describe('agent budgets', () => {
  const at = new Date('2026-11-12T00:00:00Z')
  it('counts only this month, ignores canceled', () => {
    const u = agentUsage([run({ tokens: 100 }), run({ status: 'canceled', tokens: 50 }), run({ createdAt: '2026-10-20T00:00:00Z', tokens: 999 })], 'a', at)
    expect(u.runs).toBe(1); expect(u.tokens).toBe(100)
  })
  it('blocks at run limit', () => { expect(budgetBlock({ monthlyRunLimit: 2 }, { runs: 2, tokens: 0 })).not.toBe(''); expect(budgetBlock({ monthlyRunLimit: 2 }, { runs: 1, tokens: 0 })).toBe('') })
  it('blocks at token limit; 0 is unlimited', () => { expect(budgetBlock({ monthlyTokenLimit: 1000 }, { runs: 0, tokens: 1000 })).not.toBe(''); expect(budgetBlock({ monthlyTokenLimit: 0 }, { runs: 99, tokens: 1e9 })).toBe('') })
  it('uptime', () => { expect(uptime([{ ok: true }, { ok: false }])).toBe(0.5); expect(uptime([])).toBeNull() })
})

it('blocks when recorded USD reaches the limit or the next reservation would exceed it', () => {
  const agent = { monthlyCostLimitUsd: 2 }
  const usage = { runs: 0, tokens: 0 }
  expect(budgetBlock(agent, { ...usage, costUsd: 2 })).toContain('hạn mức chi phí USD')
  expect(budgetBlock(agent, { ...usage, costUsd: 1.01, reservationUsd: 1 })).toContain('hạn mức chi phí USD')
  expect(budgetBlock(agent, { ...usage, costUsd: 1, reservationUsd: 1 })).toBe('')
  expect(budgetBlock({ monthlyCostLimitUsd: 0 }, { ...usage, costUsd: 1000, reservationUsd: 5 })).toBe('')
  expect(budgetBlock({ monthlyCostLimitUsd: .3 }, { ...usage, costUsd: .1, reservationUsd: .2 })).toBe('')
})
