import type { AgentConfig, AgentRun } from '@/workos/lib/modules'
import type { Order, Payment } from '../store'

const fold = (value: string) => value.trim().toLocaleLowerCase('vi-VN')
export function secondaryName(primary: string, secondary?: string) {
  return secondary?.trim() && fold(primary) !== fold(secondary) ? secondary.trim() : ''
}

export const ACTIVE_ORDER_LABEL = 'Đang vận hành (gồm xếp hàng)'
export const isActiveOrder = (o: Pick<Order, 'status' | 'job'>) => o.status === 'active' && o.job !== 'completed'
export const MANUAL_DEPOSIT_HINT = 'Đơn được kích hoạt và xếp hàng chờ điều phối; chưa bắt đầu sản xuất.'

export function manualDepositEntries(order: Order | undefined, payments: Payment[]) {
  if (!order) return []
  return payments.filter(p => p.orderCode === order.code && p.kind === 'deposit' && p.status === 'paid' && p.ref.startsWith('THU-CONG-'))
    .map(payment => ({ payment, event: order.events.find(e => e.id === `manual-deposit-${payment.id}`) }))
}

export function vietnameseRole(role: string) {
  return role.replace(/Landing page/gi, 'Trang đích').replace(/Copywriter/gi, 'Viết nội dung').replace(/\b(?:QA|QC)\b/gi, 'Kiểm tra chất lượng').replace(/Agent/gi, 'Trợ lý AI')
}

/** Prefer the stage purpose, then service expertise. Never default a draft to quality. */
export function defaultJobAgent(agents: AgentConfig[], job: Order['job'], service: string): string {
  const active = agents.filter(a => a.enabled)
  const quality = ['submitted', 'qc_review', 'pending_approval'].includes(job)
  const eligible = active.filter(a => quality ? a.purpose === 'quality' : a.purpose !== 'quality')
  const keywords = service.includes('landing') ? /landing|web|trang đích/i : service.includes('video') ? /video|kịch bản/i : /thiết kế|social|nội dung|content|copywriter/i
  return (eligible.find(a => keywords.test(`${a.name} ${a.role ?? ''} ${(a.skills ?? []).join(' ')}`))
    ?? eligible.find(a => a.purpose === (quality ? 'quality' : 'planning')) ?? eligible[0])?.id ?? ''
}

/** Historical provider-credit estimate, never a cash price or a balance. */
export function jobRunEstimate(runs: AgentRun[], agent: string): string {
  const costs = runs.filter(r => r.agent === agent && r.status === 'completed' && r.cost && Number.isFinite(r.cost.credits) && r.cost.credits >= 0).map(r => r.cost!.credits)
  return costs.length ? `Ước tính theo lịch sử: ${(costs.reduce((a, b) => a + b, 0) / costs.length).toLocaleString('vi-VN', { maximumFractionDigits: 4 })} credit nhà cung cấp/lượt; chi phí thực tế có thể khác.` : 'Ước tính chi phí: chưa có dữ liệu giá cho trợ lý này.'
}
