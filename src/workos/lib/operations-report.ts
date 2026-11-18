export const saigonDay = (value: string) => {
  const ms = Date.parse(value)
  return Number.isFinite(ms) ? new Date(ms + 7 * 3600000).toISOString().slice(0, 10) : ''
}
export function operationsReport(
  tasks: { id: string; status: string; deliveredAt?: string; title?: string; serviceName?: string; agent?: string; deliveryVerified?: boolean }[],
  orders: { id: string; deliveredAt?: string; code?: string; brand?: string; deliveryVerified?: boolean }[],
  runs: { id: string; createdAt: string; background?: boolean; status: string }[],
  credits: { customer: string; amount: number }[],
  at = new Date(),
) {
  const today = saigonDay(at.toISOString()), month = today.slice(0, 7)
  const deliveries = [
    ...tasks.filter(t => t.status === 'delivered' && t.deliveryVerified && saigonDay(t.deliveredAt ?? '')).map(t => ({ id: t.id, kind: 'chat' as const, title: t.title || t.id, service: t.serviceName || 'Chưa gắn dịch vụ', agent: t.agent, deliveredAt: t.deliveredAt ?? '' })),
    ...orders.filter(o => o.deliveryVerified && saigonDay(o.deliveredAt ?? '')).map(o => ({ id: o.id, kind: 'order' as const, title: [o.code || o.id, o.brand].filter(Boolean).join(' · '), service: 'Đơn báo giá', agent: undefined, deliveredAt: o.deliveredAt ?? '' })),
  ].filter((d, i, all) => all.findIndex(x => x.kind === d.kind && x.id === d.id) === i).sort((a,b) => b.deliveredAt.localeCompare(a.deliveredAt))
  const months = Array.from({ length: 12 }, (_, i) => {
    const key = new Date(Date.UTC(Number(month.slice(0,4)), Number(month.slice(5)) - 1 - i, 1)).toISOString().slice(0,7)
    const items = deliveries.filter(d => saigonDay(d.deliveredAt).startsWith(key))
    return { month: key, delivered: items.length, orders: items.filter(d => d.kind === 'order').length, chat: items.filter(d => d.kind === 'chat').length, agent: items.filter(d => d.agent).length }
  })
  const balances = new Map<string, number>()
  for (const c of credits) balances.set(c.customer, (balances.get(c.customer) ?? 0) + Number(c.amount))
  const days = Array.from({ length: 14 }, (_, i) => {
    const day = saigonDay(new Date(at.getTime() - (13 - i) * 86400000).toISOString())
    const dailyRuns = runs.filter(r => r.background === true && saigonDay(r.createdAt) === day)
    return { day, delivered: deliveries.filter(d => saigonDay(d.deliveredAt) === day).length, backgroundRuns: dailyRuns.length, completed: dailyRuns.filter(r => r.status === 'completed').length, failed: dailyRuns.filter(r => r.status === 'failed').length }
  })
  return { month, months, deliveries, unverifiedDeliveries: tasks.filter(t => t.status === 'delivered' && (!t.deliveryVerified || !saigonDay(t.deliveredAt ?? ''))).length + orders.filter(o => o.deliveredAt && !o.deliveryVerified).length, deliveredMonth: months[0]?.delivered ?? 0, deliveredToday: deliveries.filter(d => saigonDay(d.deliveredAt) === today).length, creditBalanceVnd: [...balances.values()].reduce((s, n) => s + Math.max(0, n), 0), negativeBalances: [...balances.values()].filter(n => n < 0).length, backgroundToday: days.at(-1)?.backgroundRuns ?? 0, running: runs.filter(r => r.background === true && r.status === 'running').length, unclassifiedRuns: runs.filter(r => r.background === undefined).length, days, updatedAt: at.toISOString() }
}