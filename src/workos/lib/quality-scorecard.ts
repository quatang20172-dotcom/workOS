// Review & AI-agent quality scorecard (research #3). Pure: the server action gathers facts from existing
// collections (orders, review-rounds, payments, agent-runs, users, settings); this module turns them into rows.

export type ScoreOrder = { id: string; code: string; brand: string; serviceName: string; reviewer: string; reviewerName: string; status: string; job: string; createdAt: number; startedAt: number | null }
export type ScoreRound = { order: string; version: number; stage: 'internal_qc' | 'client'; status: 'pending' | 'approved' | 'approved_with_changes' | 'changes_requested'; createdAt: number; decidedAt: number | null }
export type ScoreRun = { order: string | null; agent: string; agentName: string; status: 'running' | 'completed' | 'failed' | 'canceled'; createdAt: number; costUsd: number | null }
export type ScorecardFacts = { generatedAt: number; usdVndRate: number; orders: ScoreOrder[]; rounds: ScoreRound[]; runs: ScoreRun[] }

export type ScorePeriod = 7 | 30 | 90 | 0
export const SCORE_PERIODS: { id: ScorePeriod; label: string }[] = [{ id: 7, label: '7 ngày' }, { id: 30, label: '30 ngày' }, { id: 90, label: '90 ngày' }, { id: 0, label: 'Tất cả' }]

/** One order as the scorecard sees it (the drill-down row). */
export type ScoredOrder = {
  code: string; brand: string; serviceName: string; at: number; approved: boolean; firstPass: boolean | null
  clientRounds: number; qcRejections: number; roundsToApproval: number | null
  production: number | null; qc: number | null; client: number | null; costUsd: number
}
export type StageTimes = { production: number | null; qc: number | null; client: number | null }
export type ScoreRow = {
  id: string; name: string; kind: 'agent' | 'person'
  orders: number; approved: number; firstPassRate: number | null; avgRoundsToApproval: number | null; qcRejections: number
  avgStage: StageTimes; costUsd: number; costPerApprovedUsd: number | null; runs: number; failedRuns: number
  items: ScoredOrder[]
}

const APPROVED = new Set(['approved', 'approved_with_changes'])
const avg = (xs: number[]) => xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null
const span = (a: number | null | undefined, b: number | null | undefined) => a != null && b != null && b >= a ? b - a : null

/** Per-order quality facts: first-pass, rounds to approval, time in production / internal QC / client review, AI spend. */
export function scoreOrder(order: ScoreOrder, rounds: ScoreRound[], runs: ScoreRun[]): ScoredOrder {
  const mine = rounds.filter(r => r.order === order.id).sort((a, b) => a.version - b.version || a.createdAt - b.createdAt)
  const client = mine.filter(r => r.stage === 'client')
  const qc = mine.filter(r => r.stage === 'internal_qc')
  const approvalIndex = client.findIndex(r => APPROVED.has(r.status))
  const approvedRound = approvalIndex >= 0 ? client[approvalIndex] : null
  const firstDecided = client.find(r => r.status !== 'pending')
  const firstRound = mine[0]
  const qcTimes = qc.flatMap(r => { const d = span(r.createdAt, r.decidedAt); return d === null ? [] : [d] })
  const clientTimes = client.flatMap(r => { const d = span(r.createdAt, r.decidedAt); return d === null ? [] : [d] })
  const lastActivity = Math.max(order.createdAt, ...mine.map(r => r.decidedAt ?? r.createdAt))
  return {
    code: order.code, brand: order.brand, serviceName: order.serviceName,
    at: approvedRound?.decidedAt ?? lastActivity,
    approved: Boolean(approvedRound),
    firstPass: firstDecided ? APPROVED.has(firstDecided.status) && client.indexOf(firstDecided) === 0 && !qc.some(r => r.status === 'changes_requested' && r.version === firstDecided.version) : null,
    clientRounds: client.filter(r => r.status !== 'pending').length,
    qcRejections: qc.filter(r => r.status === 'changes_requested').length,
    roundsToApproval: approvedRound ? approvalIndex + 1 : null,
    production: span(order.startedAt ?? order.createdAt, firstRound?.createdAt),
    qc: qcTimes.length ? qcTimes.reduce((s, x) => s + x, 0) : null,
    client: clientTimes.length ? clientTimes.reduce((s, x) => s + x, 0) : null,
    costUsd: runs.filter(r => r.order === order.id && r.costUsd !== null).reduce((s, r) => s + (r.costUsd ?? 0), 0),
  }
}

function row(id: string, name: string, kind: ScoreRow['kind'], items: ScoredOrder[], costUsd: number, runs: ScoreRun[]): ScoreRow {
  const decided = items.filter(i => i.firstPass !== null)
  const approved = items.filter(i => i.approved)
  return {
    id, name, kind, orders: items.length, approved: approved.length,
    firstPassRate: decided.length ? Math.round(decided.filter(i => i.firstPass).length / decided.length * 100) : null,
    avgRoundsToApproval: avg(approved.flatMap(i => i.roundsToApproval === null ? [] : [i.roundsToApproval])),
    qcRejections: items.reduce((s, i) => s + i.qcRejections, 0),
    avgStage: {
      production: avg(items.flatMap(i => i.production === null ? [] : [i.production])),
      qc: avg(items.flatMap(i => i.qc === null ? [] : [i.qc])),
      client: avg(items.flatMap(i => i.client === null ? [] : [i.client])),
    },
    costUsd, costPerApprovedUsd: approved.length && costUsd > 0 ? costUsd / approved.length : null,
    runs: runs.length, failedRuns: runs.filter(r => r.status === 'failed').length,
    items: items.slice().sort((a, b) => b.at - a.at),
  }
}

/** Builds agent and specialist rows for the chosen period (0 = all time). Orders count when their approval (or latest activity) falls in the period. */
export function qualityScorecard(facts: ScorecardFacts, period: ScorePeriod, now = facts.generatedAt) {
  const from = period ? now - period * 86_400_000 : -Infinity
  const live = facts.orders.filter(o => o.status !== 'canceled')
  const scored = new Map(live.map(o => [o.id, scoreOrder(o, facts.rounds, facts.runs)]))
  const inPeriod = (id: string) => { const s = scored.get(id); return Boolean(s && s.at >= from && s.at <= now) }
  const periodRuns = facts.runs.filter(r => r.status !== 'canceled' && r.createdAt >= from && r.createdAt <= now)

  const agents = new Map<string, { name: string; orders: Set<string>; runs: ScoreRun[] }>()
  for (const r of periodRuns) {
    const a = agents.get(r.agent) ?? { name: r.agentName || r.agent, orders: new Set<string>(), runs: [] }
    a.runs.push(r); if (r.order && scored.has(r.order)) a.orders.add(r.order)
    agents.set(r.agent, a)
  }
  // An agent that worked on an order earlier still owns its outcome when the approval lands in this period.
  for (const r of facts.runs) if (r.order && inPeriod(r.order) && r.status !== 'canceled') {
    const a = agents.get(r.agent) ?? { name: r.agentName || r.agent, orders: new Set<string>(), runs: [] }
    a.orders.add(r.order); agents.set(r.agent, a)
  }
  const agentRows = [...agents].map(([id, a]) => {
    const items = [...a.orders].filter(inPeriod).map(o => scored.get(o)!)
    const cost = a.runs.reduce((s, r) => s + (r.costUsd ?? 0), 0)
    return row(id, a.name, 'agent', items, cost, a.runs)
  }).filter(r => r.orders || r.runs)

  const people = new Map<string, { name: string; orders: string[] }>()
  for (const o of live) if (o.reviewer && inPeriod(o.id)) {
    const p = people.get(o.reviewer) ?? { name: o.reviewerName || 'Chuyên viên', orders: [] }
    p.orders.push(o.id); people.set(o.reviewer, p)
  }
  const personRows = [...people].map(([id, p]) => {
    const items = p.orders.map(o => scored.get(o)!)
    const runs = periodRuns.filter(r => r.order && p.orders.includes(r.order))
    return row(id, p.name, 'person', items, items.reduce((s, i) => s + i.costUsd, 0), runs)
  })
  const all = live.filter(o => inPeriod(o.id)).map(o => scored.get(o.id)!)
  return { agents: agentRows, people: personRows, total: row('all', 'Toàn studio', 'person', all, periodRuns.reduce((s, r) => s + (r.costUsd ?? 0), 0), periodRuns), usdVndRate: facts.usdVndRate }
}

export type ScoreSortKey = 'name' | 'orders' | 'firstPassRate' | 'avgRoundsToApproval' | 'production' | 'qc' | 'client' | 'costUsd' | 'costPerApprovedUsd'
const sortValue = (r: ScoreRow, key: ScoreSortKey): number | string | null =>
  key === 'name' ? r.name : key === 'production' || key === 'qc' || key === 'client' ? r.avgStage[key] : r[key]
/** Sort with empty values (no data yet) always last, whatever the direction. */
export function sortScoreRows(rows: ScoreRow[], key: ScoreSortKey, dir: 'asc' | 'desc') {
  return rows.slice().sort((a, b) => {
    const x = sortValue(a, key), y = sortValue(b, key)
    if (x === null && y === null) return a.name.localeCompare(b.name, 'vi')
    if (x === null) return 1
    if (y === null) return -1
    const c = typeof x === 'string' ? x.localeCompare(String(y), 'vi') : x - (y as number)
    return dir === 'asc' ? c : -c
  })
}

export const usdText = (usd: number | null) => usd === null ? '—' : `$${usd.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
export const vndFromUsd = (usd: number | null, rate: number) => usd === null || !rate ? '—' : `${(Math.round(usd * rate / 1000) * 1000).toLocaleString('vi-VN')} ₫`
