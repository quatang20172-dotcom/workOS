import { agentStage } from '@/workos/lib/agent-settings'
import type { AgentConfig, AgentRun } from '@/workos/lib/modules'
import type { Order, Payment } from '../store'
import { JOB_STAGE_LABELS } from './job-machine'

const fold = (value: string) => value.trim().toLocaleLowerCase('vi-VN')
export function secondaryName(primary: string, secondary?: string) {
  return secondary?.trim() && fold(primary) !== fold(secondary) ? secondary.trim() : ''
}

export const ACTIVE_ORDER_LABEL = 'Đang vận hành (gồm xếp hàng)'
export const isActiveOrder = (o: Pick<Order, 'status' | 'job'>) => o.status === 'active' && o.job !== 'completed'
/** After a confirmed deposit the server activates the order with job state `queued`; copy names that exact status so dialog, toast and job agree. */
export const DEPOSIT_RESULT_STATUS = JOB_STAGE_LABELS.queued
export const MANUAL_DEPOSIT_HINT = `Đơn được kích hoạt ở trạng thái “${DEPOSIT_RESULT_STATUS}” chờ điều phối; chưa bắt đầu sản xuất.`
export const MANUAL_DEPOSIT_DONE = `Đã xác nhận nhận cọc. Đơn ở trạng thái “${DEPOSIT_RESULT_STATUS}” chờ điều phối.`

export function manualDepositEntries(order: Order | undefined, payments: Payment[]) {
  if (!order) return []
  return payments.filter(p => p.orderCode === order.code && p.kind === 'deposit' && p.status === 'paid' && p.ref.startsWith('THU-CONG-'))
    .map(payment => ({ payment, event: order.events.find(e => e.id === `manual-deposit-${payment.id}`) }))
}

export function vietnameseRole(role: string) {
  return role.replace(/Landing page/gi, 'Trang đích').replace(/Copywriter/gi, 'Viết nội dung').replace(/\b(?:QA|QC)\b/gi, 'Kiểm tra chất lượng').replace(/Agent/gi, 'Trợ lý AI')
}

/** Translate each label part once and retain only distinct parts. */
export function jobAgentLabel(agent: AgentConfig) {
  const role = agent.role?.trim() || (agent.purpose === 'quality' ? 'Kiểm tra chất lượng' : agent.purpose === 'writing' ? 'Viết nội dung' : 'Lập kế hoạch')
  const parts = `${agent.name} · ${role}`.split('·').map(p => vietnameseRole(p).trim()).filter(Boolean)
  return parts.filter((part, index) => parts.findIndex(p => fold(p) === fold(part)) === index).join(' · ')
}

/** Prefer the configured assignment; otherwise use stage purpose and service expertise. */
export function defaultJobAgent(agents: AgentConfig[], job: Order['job'], service: string, assigned?: { id: string; name: string }, defaults: Record<string, string> = {}): string {
  const active = agents.filter(a => a.enabled)
  const stage = agentStage(job)
  const preferred = defaults[`${service}:${stage}`] || defaults[`*:${stage}`]
  if (preferred && active.some(a => a.id === preferred)) return preferred
  const configured = assigned && (active.find(a => a.id === assigned.id) ?? active.find(a => fold(a.name) === fold(assigned.name)))
  if (configured) return configured.id
  const quality = ['submitted', 'qc_review', 'pending_approval'].includes(job)
  const eligible = active.filter(a => quality ? a.purpose === 'quality' : a.purpose !== 'quality')
  const keywords = service.includes('landing') ? /landing|web|trang đích/i : service.includes('video') ? /video|kịch bản/i : /thiết kế|social|nội dung|content|copywriter/i
  return (eligible.find(a => keywords.test(`${a.name} ${a.role ?? ''} ${(a.skills ?? []).join(' ')}`))
    ?? eligible.find(a => a.purpose === (quality ? 'quality' : 'planning')) ?? eligible[0])?.id ?? ''
}

/** Preserve provider units; neither credits nor USD imply a VND charge. */
/** VND equivalent of the per-run USD estimate (cap or history range) at the studio's reference rate; null when no USD figure exists. */
export function jobRunEstimateVnd(runs: AgentRun[], agent: string, capUsd: number | undefined, usdVndRate: number | undefined): string | null {
  if (!usdVndRate || !Number.isFinite(usdVndRate) || usdVndRate <= 0) return null
  const vnd = (usd: number) => (Math.round(usd * usdVndRate / 100) * 100).toLocaleString('vi-VN') + ' ₫'
  if (typeof capUsd === 'number' && Number.isFinite(capUsd) && capUsd > 0) return `≤ ${vnd(capUsd)}`
  const dollars = runs.filter(r => r.agent === agent && ['completed', 'failed'].includes(r.status)).flatMap(r => typeof r.remoteCostUsd === 'number' && Number.isFinite(r.remoteCostUsd) && r.remoteCostUsd >= 0 ? [r.remoteCostUsd] : [])
  if (!dollars.length) return null
  const lo = Math.min(...dollars), hi = Math.max(...dollars)
  return lo === hi ? `≈ ${vnd(lo)}` : `≈ ${vnd(lo)}–${vnd(hi)}`
}

export function jobRunEstimate(runs: AgentRun[], agent: string, capUsd?: number): string {
  const number = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 6 })
  if (typeof capUsd === 'number' && Number.isFinite(capUsd) && capUsd > 0) return `Trần chi phí mỗi lượt: ≤ $${number(capUsd)} (USD).`
  const history = runs.filter(r => r.agent === agent && ['completed', 'failed'].includes(r.status))
  const dollars = history.flatMap(r => typeof r.remoteCostUsd === 'number' && Number.isFinite(r.remoteCostUsd) && r.remoteCostUsd >= 0 ? [r.remoteCostUsd] : [])
  if (dollars.length) return `Ước tính theo lịch sử: ~$${number(Math.min(...dollars))}–$${number(Math.max(...dollars))} (USD)/lượt; chi phí thực tế có thể khác.`
  const costs = history.flatMap(r => r.cost && Number.isFinite(r.cost.credits) && r.cost.credits >= 0 ? [r.cost.credits] : [])
  return costs.length ? `Ước tính theo lịch sử: ~${number(Math.min(...costs))}–${number(Math.max(...costs))} credit nhà cung cấp/lượt; chi phí thực tế có thể khác.` : 'Ước tính chi phí: chưa có dữ liệu giá cho trợ lý này.'
}
