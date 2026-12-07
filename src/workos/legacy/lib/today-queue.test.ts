import { describe, expect, it } from 'vitest'
import { groupRows, periodStart, sortQueue, type QueueRow } from './today-queue'
import { isLate } from './attention'

const row = (over: Partial<QueueRow>): QueueRow => ({ key: 'k', type: 'Cảnh báo', tone: 'danger', title: 'Tạm dừng', count: 1, refs: [{ label: 'AIS-1', href: '#/a' }], overdue: false, action: { label: 'Mở', href: '#/a' }, ...over })

describe('today queue', () => {
  it('merges the same alert on several orders into one row that links to the list', () => {
    const merged = groupRows([row({ key: 'a', listHref: '#/list' }), row({ key: 'b', refs: [{ label: 'AIS-2', href: '#/b' }], listHref: '#/list' })])
    expect(merged).toHaveLength(1)
    expect(merged[0]).toMatchObject({ count: 2, action: { label: 'Mở 2 việc', href: '#/list' } })
    expect(merged[0].refs.map(r => r.label)).toEqual(['AIS-1', 'AIS-2'])
  })
  it('puts overdue rows first', () => {
    expect(sortQueue([row({ key: 'x', tone: 'neutral' }), row({ key: 'y', tone: 'neutral', overdue: true })])[0].key).toBe('y')
  })
  it('starts "Hôm nay" at Vietnam midnight and 7 ngày as a rolling window', () => {
    const now = Date.parse('2026-12-07T04:30:00Z') // 11:30 in Vietnam
    expect(new Date(periodStart(1, now)).toISOString()).toBe('2026-12-06T17:00:00.000Z')
    expect(now - periodStart(7, now)).toBe(7 * 24 * 3600_000)
  })
  it('counts an order as late by its due time or a late customer-review round, never when finished', () => {
    const now = 1_000_000
    expect(isLate({ code: 'A', status: 'active', job: 'running', dueAt: now - 1 }, now)).toBe(true)
    expect(isLate({ code: 'B', status: 'active', job: 'completed', dueAt: now - 1 }, now)).toBe(false)
    expect(isLate({ code: 'C', status: 'active', job: 'client_review', dueAt: now + 1, version: 2, reviewRounds: [{ version: 2, status: 'pending', dueAt: new Date(now - 1).toISOString() }] }, now)).toBe(true)
  })
})
