export function effectiveQuoteStatus<Status extends string>(quote: { status: Status; expiresAt?: string | number | null }, now = Date.now()): Status | 'expired' {
  const deadline = typeof quote.expiresAt === 'number' ? quote.expiresAt : Date.parse(quote.expiresAt ?? '')
  return quote.status === 'sent' && (!Number.isFinite(deadline) || deadline <= now) ? 'expired' : quote.status
}
