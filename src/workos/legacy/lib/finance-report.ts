export type FinanceRange = 7 | 30 | 90

/** Tick indices keep daily bars independent from sparse axis labels. */
export function financeTicks(days: FinanceRange): number[] {
  const step = days === 7 ? 1 : days === 30 ? 5 : 14
  return Array.from({ length: Math.ceil(days / step) }, (_, index) => index * step)
}

/** Start of the current reporting window in Vietnam, including today. */
export function financeWindowStart(days: FinanceRange, now: number): number {
  const day = 86_400_000, offset = 7 * 3_600_000
  return Math.floor((now + offset) / day) * day - offset - (days - 1) * day
}

export function reportsCsv(rows: readonly (readonly (string | number)[])[]): string {
  return rows.map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\r\n')
}
