import type { PendingWorkItem } from '@/workos/lib/pending-work'

export function pendingTimestamp(value: unknown): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? date.toISOString() : null
}

export function sortPendingWork(items: PendingWorkItem[]): PendingWorkItem[] {
  const time = (value: string | null) => value ? Date.parse(value) : Infinity
  return items.sort((a, b) => time(a.dueAt) - time(b.dueAt) ||
    time(a.waitingSince) - time(b.waitingSince) || a.id.localeCompare(b.id))
}
