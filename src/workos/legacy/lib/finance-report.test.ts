import { describe, expect, it } from 'vitest'
import { financeTicks, financeWindowStart, reportsCsv, type FinanceRange } from './finance-report'

describe('Finance axis ticks', () => {
  it.each([7, 30, 90] satisfies FinanceRange[])('keeps %i days readable with at most eight ordered ticks', days => {
    const ticks = financeTicks(days)
    expect(ticks.length).toBeLessThanOrEqual(8)
    expect(ticks[0]).toBe(0)
    expect(new Set(ticks).size).toBe(ticks.length)
    expect(ticks.every(index => index >= 0 && index < days)).toBe(true)
    const step = days === 7 ? 1 : days === 30 ? 5 : 14
    expect(ticks.slice(1).every((value, index) => value - ticks[index] === step)).toBe(true)
  })
  it('starts at Vietnam midnight and includes today across UTC midnight', () => {
    const now = Date.parse('2026-12-04T18:30:00Z')
    expect(new Date(financeWindowStart(7, now)).toISOString()).toBe('2026-11-28T17:00:00.000Z')
    expect(now - financeWindowStart(30, now)).toBeLessThan(30 * 86_400_000)
  })
})

describe('Report CSV', () => {
  it('quotes commas, embedded quotes, Vietnamese, line breaks, empty values and numbers', () => {
    expect(reportsCsv([
      ['Dịch vụ', 'Ghi chú', 'Giá trị'],
      ['Logo, bộ nhận diện', 'Khách nói "đẹp"\r\nxuống dòng', 1200000],
      ['', 'Một\nhai', 0],
    ])).toBe('"Dịch vụ","Ghi chú","Giá trị"\r\n"Logo, bộ nhận diện","Khách nói ""đẹp""\r\nxuống dòng","1200000"\r\n"","Một\nhai","0"')
  })
  it('handles an empty export', () => { expect(reportsCsv([])).toBe('') })
})
