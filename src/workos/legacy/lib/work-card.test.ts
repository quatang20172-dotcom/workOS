import { describe, expect, it } from 'vitest'
import { dueBadge, hoursLabel, inDateRange, orderTotals, quoteExpiry, quoteTotals, slaRiskBadge, spanLabel, vnDayBound } from './work-card'

const H = 3_600_000
const now = Date.parse('2026-12-07T10:00:00+07:00')

describe('work-card helpers', () => {
  it('formats spans and working hours without decimals', () => {
    expect(spanLabel(28 * H + 54 * 60_000)).toBe('1 ngày 4 giờ')
    expect(spanLabel(3 * H + 20 * 60_000)).toBe('3 giờ 20 phút')
    expect(spanLabel(-12 * 60_000)).toBe('12 phút')
    expect(hoursLabel(28.9)).toBe('28 giờ 54 phút')
    expect(hoursLabel(0.5)).toBe('30 phút')
    expect(hoursLabel(0)).toBe('0 giờ')
  })
  it('turns deadlines into badges', () => {
    expect(dueBadge(now - 3 * H, now)).toEqual({ label: 'Trễ 3 giờ', tone: 'danger' })
    expect(dueBadge(now + 5 * H, now)).toEqual({ label: 'Còn 5 giờ', tone: 'warn' })
    expect(dueBadge(now + 50 * H, now)).toEqual({ label: 'Còn 2 ngày 2 giờ', tone: 'neutral' })
    expect(dueBadge(now - H, now, true)?.tone).toBe('neutral')
    expect(dueBadge(null, now)).toBeNull()
  })
  it('maps SLA risk to badges and hides closed', () => {
    expect(slaRiskBadge('late')).toEqual({ label: 'Nguy cơ trễ', tone: 'danger' })
    expect(slaRiskBadge('tight')?.tone).toBe('warn')
    expect(slaRiskBadge('closed')).toBeNull()
    expect(slaRiskBadge(undefined)).toBeNull()
  })
  it('filters by inclusive Vietnam calendar days', () => {
    expect(vnDayBound('2026-12-07')).toBe(Date.parse('2026-12-07T00:00:00+07:00'))
    expect(vnDayBound('bad')).toBeNull()
    expect(inDateRange(now, '2026-12-07', '2026-12-07')).toBe(true)
    expect(inDateRange(Date.parse('2026-12-06T23:59:00+07:00'), '2026-12-07', '')).toBe(false)
    expect(inDateRange(Date.parse('2026-12-07T23:59:00+07:00'), '', '2026-12-07')).toBe(true)
    expect(inDateRange(now, '', '')).toBe(true)
  })
  it('shows quote validity', () => {
    expect(quoteExpiry(now + 23 * H, now, 'sent')).toEqual({ label: 'Còn 23 giờ', tone: 'warn' })
    expect(quoteExpiry(now + 72 * H, now, 'sent').tone).toBe('neutral')
    expect(quoteExpiry(Date.parse('2026-12-06T09:00:00+07:00'), now, 'expired').label).toBe('Hết hạn 06/12')
    expect(quoteExpiry(now, now, 'accepted').label).toMatch(/^Hạn /)
  })
  it('totals orders without canceled ones', () => {
    const t = orderTotals([
      { status: 'active', price: { total: 1000 }, paid: 500 },
      { status: 'awaiting_final', price: { total: 2000 }, paid: 1000 },
      { status: 'canceled', price: { total: 9000 }, paid: 0 },
    ])
    expect(t).toEqual({ count: 2, total: 3000, paid: 1500, outstanding: 1500, awaitingFinal: 1, awaitingFinalAmount: 1000 })
  })
  it('totals quotes with win rate and expiring soon', () => {
    const qs = [
      { s: 'sent', price: { total: 100 }, expiresAt: now + H },
      { s: 'sent', price: { total: 200 }, expiresAt: now + 5 * 24 * H },
      { s: 'accepted', price: { total: 300 }, expiresAt: now },
      { s: 'rejected', price: { total: 50 }, expiresAt: now },
    ] as const
    const t = quoteTotals([...qs], q => q.s, now)
    expect(t).toEqual({ openCount: 2, openValue: 300, acceptedCount: 1, acceptedValue: 300, winRate: 50, expiringSoon: 1 })
    expect(quoteTotals([], () => 'sent', now).winRate).toBeNull()
  })
})
