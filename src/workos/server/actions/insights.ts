// Read-only studio insights computed from existing collections (no new storage, no SQL).
import { aiBudgetSchema } from '@/workos/lib/ai-budget'
import { knownUsd } from '@/workos/lib/agent-costs'
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission, type StaffPermission } from '@/workos/lib/staffPermissions'
import type { AgentRun } from '@/workos/lib/modules'
import type { ScorecardFacts, ScoreRound } from '@/workos/lib/quality-scorecard'
import type { ClientHealthFacts } from '@/workos/lib/client-health'
import { APIError } from '../payload-lite'
import { planningRef, type PlanningRow } from '../collections/production-planning-policy'

type Row = PlanningRow
const ms = (value: unknown): number | null => { const t = typeof value === 'number' ? value : typeof value === 'string' ? Date.parse(value) : NaN; return Number.isFinite(t) ? t : null }

async function staff(...allowed: StaffPermission[]) {
  const user = await appAuth.currentUser()
  if (!user || user.collection !== 'users' || user.active === false) throw new APIError('Vui lòng đăng nhập.', 401)
  if (!allowed.some(p => hasStaffPermission(user, p))) throw new APIError('Bạn không có quyền xem báo cáo này.', 403)
  return user
}
async function rows(collection: string): Promise<Row[]> {
  const payload = await getPayloadClient()
  return (await payload.find({ collection, overrideAccess: true, depth: 0, limit: 0 })).docs as Row[]
}

/** Facts for the quality scorecard: orders with their assignee, review rounds with timing, AI runs with USD cost. */
export async function getQualityScorecard(): Promise<ScorecardFacts> {
  await staff('reports.read', 'agents.read', 'team.manage')
  const payload = await getPayloadClient()
  const [orders, rounds, payments, runs, users, services, settings] = await Promise.all([
    rows('orders'), rows('review-rounds'), rows('payments'), rows('agent-runs'), rows('users'), rows('services'),
    payload.findGlobal({ slug: 'studio-settings', overrideAccess: true, depth: 0 }),
  ])
  const name = (id: string) => String(users.find(u => String(u.id) === id)?.name ?? '')
  const service = (id: string) => services.find(s => String(s.id) === id)
  const depositAt = (orderId: string) => {
    const paid = payments.filter(p => planningRef(p.order) === orderId && p.status === 'paid' && p.kind === 'deposit').map(p => ms(p.paidAt)).filter((t): t is number => t !== null)
    return paid.length ? Math.min(...paid) : null
  }
  return {
    generatedAt: Date.now(),
    usdVndRate: aiBudgetSchema.parse(settings ?? {}).usdVndRate,
    orders: orders.map(o => {
      const reviewer = planningRef(o.reviewer), svc = service(planningRef(o.service))
      return { id: String(o.id), code: String(o.code ?? o.id), brand: String(o.brand ?? ''), serviceName: String(svc?.name ?? svc?.code ?? ''), reviewer, reviewerName: reviewer ? name(reviewer) : '', status: String(o.status ?? ''), job: String(o.jobState ?? ''), createdAt: ms(o.createdAt) ?? 0, startedAt: depositAt(String(o.id)) }
    }),
    rounds: rounds.flatMap(r => {
      const createdAt = ms(r.createdAt)
      if (createdAt === null || (r.stage !== 'internal_qc' && r.stage !== 'client')) return []
      return [{ order: planningRef(r.order), version: Number(r.version) || 1, stage: r.stage, status: (['approved', 'approved_with_changes', 'changes_requested'].includes(String(r.status)) ? r.status : 'pending') as ScoreRound['status'], createdAt, decidedAt: ms(r.decidedAt) }]
    }),
    runs: (runs as unknown as AgentRun[]).map(r => ({
      order: r.order ? String(r.order) : null, agent: r.agent, agentName: r.agentName, status: r.status, createdAt: ms(r.createdAt) ?? 0,
      costUsd: knownUsd(r.remoteCostUsd) ? r.remoteCostUsd : null,
    })),
  }
}

/** Facts for client health: customers, their orders (with rating), deposit/final payments and client review rounds. */
export async function getClientHealth(): Promise<ClientHealthFacts> {
  await staff('customers.read')
  const [users, orders, payments, rounds] = await Promise.all([rows('users'), rows('orders'), rows('payments'), rows('review-rounds')])
  const customerOf = new Map(orders.map(o => [String(o.id), planningRef(o.customer)]))
  const feedback = (o: Row) => (o.feedback && typeof o.feedback === 'object' ? o.feedback as Record<string, unknown> : null)
  return {
    generatedAt: Date.now(),
    customers: users.filter(u => u.role === 'customer').map(u => ({ id: String(u.id), name: String(u.businessName || u.name || u.email || 'Khách') })),
    orders: orders.map(o => {
      const rating = Number(feedback(o)?.rating)
      return { customer: planningRef(o.customer), code: String(o.code ?? o.id), status: String(o.status ?? ''), createdAt: ms(o.createdAt) ?? 0, completedAt: ms(o.completedAt), rating: Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : null, ratedAt: ms(feedback(o)?.submittedAt) }
    }),
    payments: payments.flatMap(p => {
      const createdAt = ms(p.createdAt)
      if (createdAt === null || !['deposit', 'final'].includes(String(p.kind))) return []
      return [{ customer: planningRef(p.customer), kind: String(p.kind), status: String(p.status ?? ''), createdAt, paidAt: ms(p.paidAt), expiresAt: ms(p.expiresAt) }]
    }),
    rounds: rounds.flatMap(r => {
      const createdAt = ms(r.createdAt), customer = customerOf.get(planningRef(r.order))
      if (createdAt === null || r.stage !== 'client' || !customer) return []
      return [{ customer, status: String(r.status ?? 'pending'), createdAt, decidedAt: ms(r.decidedAt) }]
    }),
  }
}
