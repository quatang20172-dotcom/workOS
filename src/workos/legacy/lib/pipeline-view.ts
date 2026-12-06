import { commercialLabels, type PipelineCard } from '@/workos/lib/pipeline'
import { reportsCsv } from './finance-report'

export type PipelineMode = 'board' | 'list' | 'calendar'
export function pipelineDay(dueAt: string | null) {
  const time = dueAt ? Date.parse(dueAt) : NaN
  return Number.isFinite(time) ? new Date(time + 7 * 3600000).toISOString().slice(0, 10) : 'Chưa đặt hạn'
}
export function pipelineCalendar(cards: PipelineCard[]) {
  const days = new Map<string, PipelineCard[]>()
  for (const card of cards) {
    const day = pipelineDay(card.dueAt)
    days.set(day, [...days.get(day) ?? [], card])
  }
  return [...days].sort(([a], [b]) => a.localeCompare(b))
}
export function pipelineCsv(cards: PipelineCard[]) {
  const safe = (value: string | number) => typeof value === 'string' && /^[\s]*[=+@-]/.test(value) ? `'${value}` : value
  return reportsCsv([
    ['Mã / yêu cầu', 'Thương hiệu', 'Dịch vụ', 'Giai đoạn', 'Bước sản xuất', 'Phụ trách', 'Giá trị', 'Hạn (giờ Việt Nam)'],
    ...cards.map(c => [c.code, c.brand, c.serviceName, commercialLabels[c.stage], c.groupLabel, c.assigneeName, c.value, pipelineDay(c.dueAt)].map(safe)),
  ])
}
