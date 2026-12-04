import { expect, it } from 'vitest'
import { pendingTimestamp, sortPendingWork } from './pending-work-policy'
import type { PendingWorkItem } from '@/workos/lib/pending-work'

it('orders by earliest deadline, then oldest wait, then stable ID with missing dates last', () => {
  const item = (id: string, dueAt: string | null, waitingSince: string | null): PendingWorkItem => ({ id, dueAt, waitingSince, kind: 'review', title: '', customer: '', responsible: null, responsibleLabel: '', overdue: false, href: '' })
  expect(sortPendingWork([
    item('missing', null, null), item('new', null, '2026-01-02'),
    item('later', '2026-01-03', '2026-01-01'), item('same-b', '2026-01-02', '2026-01-01'),
    item('old', null, '2026-01-01'), item('same-a', '2026-01-02', '2026-01-01'),
    item('first', '2026-01-02', '2025-01-01'),
  ]).map(i => i.id)).toEqual(['first', 'same-a', 'same-b', 'later', 'old', 'new', 'missing'])
})
it('normalizes timestamp milliseconds and rejects invalid dates', () => {
  expect(pendingTimestamp(1000)).toBe('1970-01-01T00:00:01.000Z')
  expect(pendingTimestamp('invalid')).toBeNull()
  expect(pendingTimestamp(undefined)).toBeNull()
})
