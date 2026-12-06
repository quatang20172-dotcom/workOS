import { describe, expect, it } from 'vitest'
import { commercialStage, commercialHistory, creditOrderStage, agingDays, buildPipeline, pipelineTotals } from './pipeline-policy'
import { createWorkflowRun, transitionWorkflow } from './workflow-policy'
import { defaultWorkflow } from '@/workos/lib/workflow'

const now = Date.parse('2026-12-05T12:00:00.000Z')
const order = { id: 'o', code: 'AIS-1', quote: 'q', total: 1000000, paid: 500000, status: 'active', jobState: 'running', service: 's', createdAt: now - 86400000 * 3, updatedAt: now - 86400000 }
const build = (orders = [order], quotes: Record<string, unknown>[] = [], workflows: Record<string, unknown>[] = []) => buildPipeline(orders, quotes, workflows, [{ id: 's', name: 'Logo' }], [], now)
describe('commercial pipeline', () => {
  it.each([
    [{ status: 'draft' }, true, 'new'], [{ status: 'sent' }, true, 'quoted'], [{ status: 'accepted' }, true, 'deposit'],
    [{ status: 'awaiting_deposit' }, false, 'deposit'], [{ status: 'active', jobState: 'running' }, false, 'production'],
    [{ status: 'active', jobState: 'client_review' }, false, 'review'], [{ status: 'awaiting_final' }, false, 'final'],
    [{ status: 'completed' }, false, 'delivered'], [{ status: 'active', deliveredAt: '2026-12-05' }, false, 'delivered'],
    [{ status: 'canceled' }, false, null], [{ status: 'expired' }, true, null], [{ status: 'rejected' }, true, null],
  ] as [Record<string, unknown>, boolean, string | null][])('derives %o', (row, quote, stage) => expect(commercialStage(row, quote)).toBe(stage))
  it('clamps future ages and does not invent a timestamp for missing/invalid data', () => {
    expect(agingDays(now - 2.8 * 86400000, now)).toBe(2)
    expect(agingDays(new Date(now - 86400000).toISOString(), now)).toBe(1)
    expect(agingDays(now + 86400000, now)).toBe(0)
    expect(agingDays(undefined, now)).toBeNull()
    expect(agingDays('not-a-date', now)).toBeNull()
  })
  it('counts a quote/order pair once, even if the quote back-reference is missing', () => {
    const cards = build([order], [{ id: 'q', status: 'accepted', total: 1000000 }, { id: 'q2', code: 'BG-2', status: 'sent', total: 300000, expiresAt: now + 1000 }])
    expect(cards).toHaveLength(2)
    expect(pipelineTotals(cards).production).toEqual({ count: 1, value: 1000000 })
    expect(pipelineTotals(cards).quoted).toEqual({ count: 1, value: 300000 })
    expect(pipelineTotals(cards).new).toEqual({ count: 0, value: 0 })
    expect(cards[0].href).toContain('BG-2')
    expect(cards[1]).toMatchObject({ ageDays: 1, ageEstimated: true })
  })
  it('ignores expired sent quotes and never revives a canceled order through its quote', () => {
    expect(build([{ ...order, status: 'canceled' }], [{ id: 'q', status: 'sent' }, { id: 'expired', status: 'sent', expiresAt: now - 1 }])).toEqual([])
  })
})
describe('production step grouping', () => {
  it('uses workflow step identity, exact age, owner and SLA when available', () => {
    const template = defaultWorkflow()
    template.steps[0] = { ...template.steps[0], kind: 'agent', agentId: 'a' }
    const run = transitionWorkflow(createWorkflowRun(template), 'start', { id: 'u', manage: true, approve: true, customer: false }, new Date(now - 3600000).toISOString())
    const cards = buildPipeline([order, { ...order, id: 'o2', code: 'AIS-2' }], [], [{ order: 'o', run }], [], [{ id: 'a', name: 'Mai' }], now)
    expect(cards[0]).toMatchObject({ group: 'step:studio-default:v1:step-1', ageEstimated: false, ageDays: 0, workflow: { owner: 'Mai', status: 'running' } })
    expect(cards[0].dueAt).toBe(new Date(now + 23 * 3600000).toISOString())
    expect(cards[1]).toMatchObject({ group: 'status:running', workflow: null })
  })
  it('fails safely to status grouping for malformed stored runs', () => {
    expect(build([order], [], [{ order: 'o', run: { steps: 'bad' } }])[0].group).toBe('status:running')
  })
})
it('projects verified AgentRun failure without advancing a workflow during reads', () => {
  const template = defaultWorkflow()
  template.steps[0] = { ...template.steps[0], kind: 'agent', agentId: 'a' }
  const executionKey = '11111111-1111-4111-8111-111111111111'
  const run = transitionWorkflow(createWorkflowRun(template), 'start', { id: 'u', manage: true, approve: true, customer: false }, new Date(now).toISOString(), { executionKey })
  const before = JSON.stringify(run)
  const cards = buildPipeline([order], [], [{ order: 'o', run }], [], [], now, [{ order: 'o', agent: 'a', status: 'failed', input: `[workflow:o:step-1:1:${executionKey}]\nprivate-prompt`, error: 'private-error' }])
  expect(cards[0].workflow).toMatchObject({ status: 'running', agentState: 'failed' })
  expect(JSON.stringify(cards)).not.toContain('private-')
  expect(JSON.stringify(run)).toBe(before)
})

it('records deposit and final credit stages without removing business events', () => {
  const stamp = '2026-12-06T17:04:00.000Z'
  const business = { id: 'payment', kind: 'payment' }
  const production = creditOrderStage({ status: 'awaiting_deposit', events: [business] }, { status: 'active', paid: 50 }, stamp)
  const delivered = creditOrderStage({ ...production, status: 'awaiting_final' }, { status: 'completed', paid: 100 }, stamp)
  expect(commercialHistory(delivered)).toEqual([{ stage: 'production', enteredAt: stamp }, { stage: 'delivered', enteredAt: stamp }])
  expect(delivered.events).toContainEqual(business)
  expect(creditOrderStage(delivered, { updatedAt: stamp }, stamp).events).toEqual(delivered.events)
})
