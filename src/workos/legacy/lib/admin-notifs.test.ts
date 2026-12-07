import { describe, expect, it } from 'vitest'
import { deriveAdminNotifs } from './admin-notifs'
import { effectiveQuoteStatus, quoteSearchText, quoteStatusLabel, QUOTE_STATUS_LABEL } from './quote-status'
import { monthLabel, monthOptions } from '../components/BillingPanel'
import { resolveAlias } from '../nav'

const now = Date.parse('2026-12-05T06:15:00Z')
const quote = { code: 'BG-C97FF07F', customer: 'c1', brand: 'Hark Test', status: 'sent', createdAt: now - 60_000, expiresAt: now + 3600_000, price: { total: 990_000, depositAmount: 495_000 } }

describe('admin notifications', () => {
  it('derives new quote, new customer and deposit notifications with read state', () => {
    const list = deriveAdminNotifs({
      quotes: [quote, { ...quote, code: 'BG-OLD', createdAt: now - 30 * 86400_000 }],
      customers: [{ id: 'c1', name: 'Hark Test', email: 'e2e@example.com', createdAt: now - 120_000 }],
      orders: [],
      payments: [{ id: 'p1', orderCode: 'AIS-1', kind: 'deposit', status: 'paid', amount: 495_000, paidAt: now - 10_000, ref: 'THU-CONG-AIS-1-X' }],
    }, now - 90_000, now)
    expect(list.map(n => n.id)).toEqual(['payment:p1', 'quote:BG-C97FF07F', 'customer:c1'])
    expect(list[1]).toMatchObject({ href: '#/admin/bao-gia/BG-C97FF07F', read: false })
    expect(list[1].text).toContain('cọc 495.000đ')
    expect(list[2].read).toBe(true)
    expect(list[0].text).toContain('thủ công')
  })
})

describe('quote status labels', () => {
  it('uses the customer wording and treats a lapsed sent quote as expired', () => {
    expect(QUOTE_STATUS_LABEL.sent).toBe('Đang chờ')
    expect(quoteStatusLabel({ status: 'sent', expiresAt: now + 1 }, now)).toBe('Đang chờ')
    expect(effectiveQuoteStatus({ status: 'sent', expiresAt: now - 1 }, now)).toBe('expired')
    expect(quoteSearchText('BG-C97FF07F')).toContain('BGC97FF07F')
  })
})

describe('admin routes and month picker', () => {
  it('aliases old production and quote links', () => {
    expect(resolveAlias(['admin', 'san-xuat', 'viec'])).toEqual(['admin', 'viec', 'bang-viec'])
    expect(resolveAlias(['admin', 'san-xuat', 'doi-tac'])).toEqual(['admin', 'viec', 'doi-tac'])
    expect(resolveAlias(['admin', 'san-xuat'])).toEqual(['admin', 'viec'])
    expect(resolveAlias(['admin', 'bao-gia', 'BG-1'])).toEqual(['admin', 'ban-hang', 'bao-gia', 'BG-1'])
  })
  it('labels months in Vietnamese regardless of browser locale', () => {
    expect(monthLabel('2026-11')).toBe('Tháng 11/2026')
    const opts = monthOptions('2026-11', new Date('2026-12-05T00:00:00Z'))
    expect(opts[0]).toBe('2026-12')
    expect(opts).toContain('2026-11')
    expect(monthOptions('2020-01', new Date('2026-12-05T00:00:00Z'))[0]).toBe('2020-01')
  })
})

it('labels unread activity separately from actionable work, including read-all state', async () => {
  const { notificationBellLabel, ADMIN_NOTIFICATION_HINT } = await import('./admin-notifs')
  const db = { customers: [{ id: 'c1', name: 'Long', email: '', createdAt: now }] }
  const unread = deriveAdminNotifs(db, 0, now).filter(n => !n.read).length
  expect(notificationBellLabel(unread)).toBe('Thông báo hoạt động, 1 chưa đọc')
  expect(ADMIN_NOTIFICATION_HINT).toContain('khác số việc cần xử lý')
  expect(notificationBellLabel(deriveAdminNotifs(db, now, now).filter(n => !n.read).length)).toBe('Thông báo hoạt động')
})
