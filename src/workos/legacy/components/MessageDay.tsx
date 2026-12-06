const day = (timestamp: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(timestamp)
export function startsMessageDay(timestamp: number, previous?: number) { return previous === undefined || day(timestamp) !== day(previous) }
export function messageDayLabel(timestamp: number, now = Date.now()) {
  if (day(timestamp) === day(now)) return 'Hôm nay'
  if (day(timestamp) === day(now - 86400000)) return 'Hôm qua'
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' }).format(timestamp)
}
export function MessageDay({ timestamp, previous }: { timestamp: number; previous?: number }) {
  if (!startsMessageDay(timestamp, previous)) return null
  return <p className="w-full text-center text-xs text-ink-3 py-2"><time dateTime={new Date(timestamp).toISOString()}>{messageDayLabel(timestamp)}</time></p>
}
