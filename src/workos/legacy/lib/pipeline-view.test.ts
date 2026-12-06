import { expect, it } from 'vitest'
import type { PipelineCard } from '@/workos/lib/pipeline'
import { pipelineCalendar, pipelineCsv, pipelineDay } from './pipeline-view'

const card = (id: string, dueAt: string | null) => ({ id, dueAt, code: '=SUM(1,2)', brand: 'Tên, "bạn"', serviceName: 'Logo', stage: 'new', groupLabel: 'Brief', assigneeName: ' @formula', value: 0 }) as unknown as PipelineCard
it('groups due dates in Vietnam time, with missing or invalid dates last', () => {
  const a = card('a', '2026-12-01T18:00:00Z'), b = card('b', '2026-12-01T01:00:00Z'), c = card('c', null)
  expect(pipelineDay(a.dueAt)).toBe('2026-12-02')
  expect(pipelineDay('bad')).toBe('Chưa đặt hạn')
  expect(pipelineCalendar([c, a, b]).map(([day, list]) => [day, list.map(c => c.id)])).toEqual([
    ['2026-12-01', ['b']], ['2026-12-02', ['a']], ['Chưa đặt hạn', ['c']],
  ])
})
it('exports only supplied visible cards, quotes CSV and neutralizes spreadsheet formulas', () => {
  const csv = pipelineCsv([card('a', null)])
  expect(csv).toContain("'=SUM(1,2)")
  expect(csv).toContain('Tên, ""bạn""')
  expect(csv).toContain("' @formula")
  expect(csv).toContain('Yêu cầu mới')
  expect(csv.split('\n')).toHaveLength(2)
})

it.each(['=1', '+1', '-1', '@formula', ' \t=1', '\r@formula'])('neutralizes formula prefix %j in pipeline exports', value => {
  const row = { ...card('a', null), code: value, brand: value, serviceName: value, groupLabel: value, assigneeName: value }
  const csv = pipelineCsv([row])
  expect(csv.split(`'${value}`)).toHaveLength(6)
})
