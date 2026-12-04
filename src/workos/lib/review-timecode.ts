export function sortReviewTimecodes<T extends { timeSec?: number }>(comments: T[]): T[] {
  return [...comments].sort((a, b) => (a.timeSec ?? Infinity) - (b.timeSec ?? Infinity))
}

export function formatTimecode(seconds: number) {
  const whole = Math.floor(seconds)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}
