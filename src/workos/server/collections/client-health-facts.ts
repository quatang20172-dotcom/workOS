// Maps raw collections to client-health facts. Shared by insights (Khách hàng) and growth (Nhóm khách); not an RPC module.
import type { ClientHealthFacts } from '@/workos/lib/client-health'
import { planningRef, type PlanningRow } from './production-planning-policy'

type Row = PlanningRow
export const docTime = (value: unknown): number | null => { const t = typeof value === 'number' ? value : typeof value === 'string' ? Date.parse(value) : NaN; return Number.isFinite(t) ? t : null }

export function clientHealthFacts(users: Row[], orders: Row[], payments: Row[], rounds: Row[], now = Date.now()): ClientHealthFacts {
  const ms = docTime
  const customerOf = new Map(orders.map(o => [String(o.id), planningRef(o.customer)]))
  const feedback = (o: Row) => (o.feedback && typeof o.feedback === 'object' ? o.feedback as Record<string, unknown> : null)
  return {
    generatedAt: now,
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
