const day = (timestamp: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(timestamp)
export function startsMessageDay(timestamp: number, previous?: number) { return previous === undefined || day(timestamp) !== day(previous) }
export function MessageDay({ timestamp, previous }: { timestamp: number; previous?: number }) {
  if (!startsMessageDay(timestamp, previous)) return null
  return <p className="w-full text-center text-xs text-ink-3 py-2"><time dateTime={new Date(timestamp).toISOString()}>{new Intl.DateTimeFormat('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: 'numeric', month: 'long', year: 'numeric' }).format(timestamp)}</time></p>
}
