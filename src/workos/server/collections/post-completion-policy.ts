import { z } from 'zod'
import { smePackage } from '@/workos/lib/sme-packages'
import { canReadOriginal } from '@/workos/lib/order-delivery'

export const feedbackInput = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(4000),
  portfolioConsent: z.boolean(),
})
export type OrderFeedback = z.infer<typeof feedbackInput> & { submittedAt: string; resolvedAt?: string; resolvedBy?: string }
export const needsFeedbackAttention = (feedback?: OrderFeedback | null) => !!feedback && feedback.rating <= 3 && !feedback.resolvedAt

type Row = Record<string, any>
export function reorderBrief(order: Row, serviceCode: string) {
  return { serviceCode, brand: String(order.brand ?? ''), brief: String(order.brief ?? ''),
    brandKit: String(order.brandKit ?? ''), briefAnswers: structuredClone(order.briefAnswers ?? {}) }
}
export function nextPackages(source: string, services: Row[]) {
  const codes = source === 'logo' ? ['sme-weekly', 'sme-sales'] : ['landing', 'sme-landing'].includes(source) ? ['sme-sales'] : []
  return services.filter(s => s.active && codes.includes(s.code) && smePackage(s.code))
    .map(s => ({ code: String(s.code), name: String(s.name), price: Number(s.basePrice) }))
}
export function finalLibraryAsset(order: Row, asset: Row) {
  return canReadOriginal(order as { status: string; paid: number; total: number }) &&
    ['accepted', 'completed'].includes(order.jobState) && asset.order === order.id &&
    asset.kind === 'original' && asset.version === order.version
}
export function csatGroups(orders: Row[], key: 'service' | 'reviewer') {
  const groups = new Map<string, { key: string; count: number; total: number }>()
  for (const order of orders) {
    if (!order.feedback) continue
    const id = String(order[key] || 'unassigned')
    const group = groups.get(id) ?? { key: id, count: 0, total: 0 }
    group.count++; group.total += order.feedback.rating; groups.set(id, group)
  }
  return [...groups.values()].map(g => ({ key: g.key, count: g.count, average: g.total / g.count }))
}
