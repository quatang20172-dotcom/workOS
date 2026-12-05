import { afterEach, expect, it, vi } from 'vitest'
import { deriveCustomerNotifs, mergeDerivedNotifs } from './derived-notifs'
import { outboxSettingsSchema } from '@/workos/lib/notification-outbox'
afterEach(() => vi.restoreAllMocks())
it('honors per-event in-app toggles while retaining existing unrelated notifications', () => {
  const quotes = [{ code: 'BG-1', service: 'logo', brand: 'Studio', status: 'sent', price: { total: 100 }, createdAt: 1 }]
  const settings = outboxSettingsSchema.parse({ quote_sent: { in_app: false } })
  expect(deriveCustomerNotifs('c', quotes, [], () => 'Logo', settings)).toEqual([])
  expect(deriveCustomerNotifs('c', quotes, [], () => 'Logo')[0].text).toContain('Báo giá BG-1')
})
it('shows a Vietnamese approval reminder after 48 hours and suppresses it when disabled', () => {
  const now = Date.parse('2026-12-05T00:00:00Z'); vi.spyOn(Date, 'now').mockReturnValue(now)
  const orders = [{ code: 'AIS-1', service: 'logo', brand: 'Studio', status: 'active', job: 'client_review', createdAt: now - 86400000 * 3, lastStep: now - 86400000 * 2 }]
  expect(deriveCustomerNotifs('c', [], orders, () => 'Logo').some(n => n.text.includes('sau 48 giờ'))).toBe(true)
  const settings = outboxSettingsSchema.parse({ approval_reminder: { in_app: false } })
  expect(deriveCustomerNotifs('c', [], orders, () => 'Logo', settings).some(n => n.text.includes('sau 48 giờ'))).toBe(false)
})

it('replaces the review item at 48 hours and preserves its read state', () => {
  const now = Date.parse('2026-12-05T00:00:00Z')
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now)
  const orders = [{ code: 'AIS-1', service: 'logo', brand: 'Studio', status: 'active', job: 'client_review', createdAt: now, lastStep: now }]
  const initial = deriveCustomerNotifs('c', [], orders, String)
  expect(initial).toHaveLength(1)
  clock.mockReturnValue(now + 48 * 3600000 - 1)
  expect(deriveCustomerNotifs('c', [], orders, String)[0].text).not.toContain('sau 48 giờ')
  clock.mockReturnValue(now + 48 * 3600000)
  const reminded = mergeDerivedNotifs(initial.map(n => ({ ...n, read: true })), 'c', [], orders, String)
  expect(reminded).toHaveLength(1)
  expect(reminded[0]).toMatchObject({ id: initial[0].id, read: true })
  expect(reminded[0].text).toContain('sau 48 giờ')
})
it.each([
  [true, true, 1], [true, false, 1], [false, true, 1], [false, false, 0],
])('deduplicates review notifications with draft=%s and reminder=%s', (draft, reminder, count) => {
  vi.spyOn(Date, 'now').mockReturnValue(48 * 3600000 + 1)
  const orders = [{ code: 'AIS-1', service: 'logo', brand: 'Studio', status: 'active', job: 'client_review', createdAt: 1 }]
  const settings = outboxSettingsSchema.parse({ draft_pending: { in_app: draft }, approval_reminder: { in_app: reminder } })
  const items = deriveCustomerNotifs('c', [], orders, String, settings)
  expect(items).toHaveLength(count)
  if (count) expect(items[0].text.includes('sau 48 giờ')).toBe(reminder)
})
