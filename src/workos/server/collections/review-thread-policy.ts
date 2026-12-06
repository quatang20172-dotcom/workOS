/** Read positions are counts, so replies with equal timestamps remain distinguishable. */
export function reviewUnread(replies: unknown[], reads: Record<string, number> | undefined, user: string) {
  const count = reads?.[user]
  const seen = typeof count === 'number' && Number.isInteger(count) && count >= 0 ? count : 0
  return Math.max(0, replies.length - seen)
}
export function reviewReadPosition(replies: unknown[], displayed: number) {
  if (!Number.isInteger(displayed) || displayed < 0) throw new Error('Số trả lời không hợp lệ.')
  return Math.min(replies.length, displayed)
}
