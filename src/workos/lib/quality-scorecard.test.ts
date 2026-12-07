import { describe, expect, it } from 'vitest'
import { qualityScorecard, scoreOrder, sortScoreRows, usdText, vndFromUsd, type ScoreOrder, type ScoreRound, type ScoreRun, type ScorecardFacts } from './quality-scorecard'

const H = 3_600_000, D = 24 * H
const now = Date.parse('2026-12-07T12:00:00+07:00')
const order = (id: string, reviewer = 's1', extra: Partial<ScoreOrder> = {}): ScoreOrder => ({ id, code: `AIS-${id}`, brand: 'B', serviceName: 'Logo', reviewer, reviewerName: reviewer === 's1' ? 'Lan' : 'Minh', status: 'active', job: 'client_review', createdAt: now - 10 * D, startedAt: now - 9 * D, ...extra })
const round = (o: string, version: number, stage: ScoreRound['stage'], status: ScoreRound['status'], createdAt: number, decidedAt: number | null): ScoreRound => ({ order: o, version, stage, status, createdAt, decidedAt })
const run = (o: string | null, agent: string, costUsd: number | null, createdAt = now - 8 * D, status: ScoreRun['status'] = 'completed'): ScoreRun => ({ order: o, agent, agentName: agent === 'mai' ? 'Mai' : 'Lan AI', status, createdAt, costUsd })

describe('scoreOrder', () => {
  it('counts a first-pass approval with stage times and AI cost', () => {
    const s = scoreOrder(order('1'), [
      round('1', 1, 'internal_qc', 'approved', now - 8 * D, now - 8 * D + 2 * H),
      round('1', 1, 'client', 'approved', now - 8 * D + 3 * H, now - 7 * D),
    ], [run('1', 'mai', 0.5), run('1', 'mai', null), run('2', 'mai', 9)])
    expect(s).toMatchObject({ approved: true, firstPass: true, clientRounds: 1, roundsToApproval: 1, qcRejections: 0, qc: 2 * H, production: D, costUsd: 0.5 })
    expect(s.client).toBe(D - 3 * H)
    expect(s.at).toBe(now - 7 * D)
  })
  it('marks revisions and QC rejections as not first pass', () => {
    const s = scoreOrder(order('1'), [
      round('1', 1, 'client', 'changes_requested', now - 6 * D, now - 5 * D),
      round('1', 2, 'internal_qc', 'changes_requested', now - 4 * D, now - 4 * D + H),
      round('1', 2, 'client', 'approved_with_changes', now - 3 * D, now - 2 * D),
    ], [])
    expect(s).toMatchObject({ approved: true, firstPass: false, clientRounds: 2, roundsToApproval: 2, qcRejections: 1 })
  })
  it('leaves first pass unknown while the client has not decided', () => {
    const s = scoreOrder(order('1'), [round('1', 1, 'client', 'pending', now - D, null)], [])
    expect(s).toMatchObject({ approved: false, firstPass: null, roundsToApproval: null, client: null })
  })
})

describe('qualityScorecard', () => {
  const facts: ScorecardFacts = {
    generatedAt: now, usdVndRate: 25_500,
    orders: [order('1'), order('2', 's2'), order('3', 's1', { status: 'canceled' }), order('4', 's1', { createdAt: now - 200 * D, startedAt: null })],
    rounds: [
      round('1', 1, 'client', 'approved', now - 5 * D, now - 4 * D),
      round('2', 1, 'client', 'changes_requested', now - 5 * D, now - 4 * D),
      round('2', 2, 'client', 'approved', now - 3 * D, now - 2 * D),
      round('4', 1, 'client', 'approved', now - 190 * D, now - 180 * D),
    ],
    runs: [run('1', 'mai', 1), run('2', 'mai', 2), run('2', 'lan', 0.4, now - 8 * D, 'failed'), run('4', 'mai', 5, now - 195 * D), run(null, 'lan', 0.1, now - 100 * D)],
  }
  it('builds per-agent rows with cost per approved deliverable for the period', () => {
    const card = qualityScorecard(facts, 30)
    const mai = card.agents.find(a => a.id === 'mai')!
    expect(mai).toMatchObject({ orders: 2, approved: 2, firstPassRate: 50, avgRoundsToApproval: 1.5, costUsd: 3, costPerApprovedUsd: 1.5, runs: 2 })
    const lan = card.agents.find(a => a.id === 'lan')!
    expect(lan).toMatchObject({ orders: 1, failedRuns: 1, runs: 1 })
    expect(mai.items.map(i => i.code)).toEqual(['AIS-2', 'AIS-1'])
  })
  it('builds per-specialist rows, skips canceled orders and respects the period', () => {
    const card = qualityScorecard(facts, 30)
    expect(card.people.map(p => [p.name, p.orders])).toEqual(expect.arrayContaining([['Lan', 1], ['Minh', 1]]))
    expect(card.people.find(p => p.id === 's2')).toMatchObject({ firstPassRate: 0, costUsd: 2.4 })
    expect(card.total.orders).toBe(2)
    const all = qualityScorecard(facts, 0)
    expect(all.total.orders).toBe(3)
    expect(all.people.find(p => p.id === 's1')?.orders).toBe(2)
  })
  it('sorts with empty values last in both directions', () => {
    const card = qualityScorecard(facts, 0)
    const rows = [...card.agents, { ...card.agents[0], id: 'x', name: 'Zero', costPerApprovedUsd: null }]
    expect(sortScoreRows(rows, 'costPerApprovedUsd', 'desc').at(-1)?.id).toBe('x')
    expect(sortScoreRows(rows, 'costPerApprovedUsd', 'asc').at(-1)?.id).toBe('x')
    expect(sortScoreRows(rows, 'name', 'asc')[0].name).toBe('Lan AI')
  })
  it('formats USD with 2 decimals and VND at the reference rate', () => {
    expect(usdText(1.5)).toBe('$1.50')
    expect(usdText(null)).toBe('—')
    expect(vndFromUsd(1.5, 25_500)).toBe('38.000 ₫')
    expect(vndFromUsd(null, 25_500)).toBe('—')
  })
})
