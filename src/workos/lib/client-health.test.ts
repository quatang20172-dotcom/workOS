import { describe, expect, it } from 'vitest'
import { clientHealth, clientHealthAll, needsCare, reorderDraft, type ClientHealthFacts } from './client-health'

const D = 86_400_000, now = Date.UTC(2026, 11, 7)
const order = (customer: string, daysAgo: number, extra: Partial<ClientHealthFacts['orders'][number]> = {}) => ({ customer, code: `${customer}-${daysAgo}`, status: 'completed', createdAt: now - daysAgo * D, completedAt: now - (daysAgo - 3) * D, rating: null, ratedAt: null, ...extra })
const empty = { orders: [], payments: [], rounds: [] }
const c = { id: 'c', name: 'Mộc An' }

describe('clientHealth', () => {
  it('scores a regular, prompt customer as Ổn with no reasons', () => {
    const h = clientHealth(c, { ...empty, orders: [order('c', 40), order('c', 25), order('c', 10)] }, now)
    expect(h).toMatchObject({ score: 100, level: 'ok', reasons: [], orders: 3, cadenceDays: 15, daysSinceLast: 10, reorderDue: false })
    expect(needsCare(h)).toBe(false)
  })

  it('flags a reorder past the usual cadence, more when twice overdue, and not while an order is open', () => {
    const late = clientHealth(c, { ...empty, orders: [order('c', 60), order('c', 45), order('c', 30)] }, now)
    expect(late.reorderDue).toBe(true)
    expect(late.reasons).toEqual([{ points: 15, text: '30 ngày chưa đặt lại (thường 15 ngày/lần)' }])
    expect(needsCare(late)).toBe(true)
    const veryLate = clientHealth(c, { ...empty, orders: [order('c', 80), order('c', 65), order('c', 50)] }, now)
    expect(veryLate.reasons[0].points).toBe(25)
    const open = clientHealth(c, { ...empty, orders: [order('c', 80), order('c', 65), order('c', 50), order('c', 70, { status: 'active' })] }, now)
    expect(open.reorderDue).toBe(false)
    const oneOff = clientHealth(c, { ...empty, orders: [order('c', 90)] }, now)
    expect(oneOff.reasons[0].text).toBe('90 ngày chưa có đơn mới')
  })

  it('ignores canceled orders and other customers', () => {
    const h = clientHealth(c, { ...empty, orders: [order('c', 5), order('c', 1, { status: 'canceled' }), order('x', 300, { rating: 1 })] }, now)
    expect(h.orders).toBe(1)
    expect(h.score).toBe(100)
  })

  it('adds slow payment, overdue payment, slow and stale review, revisions and a low rating, worst first', () => {
    const facts = {
      orders: [order('c', 20, { rating: 2, ratedAt: now - 2 * D }), order('c', 4, { status: 'awaiting_final', completedAt: now - 4 * D })],
      payments: [
        { customer: 'c', kind: 'deposit', status: 'paid', createdAt: now - 20 * D, paidAt: now - 12 * D, expiresAt: null },
        { customer: 'c', kind: 'final', status: 'pending', createdAt: now - 4 * D, paidAt: null, expiresAt: now - D },
        { customer: 'c', kind: 'plan', status: 'pending', createdAt: now - 4 * D, paidAt: null, expiresAt: now - D },
      ],
      rounds: [
        { customer: 'c', status: 'changes_requested', createdAt: now - 18 * D, decidedAt: now - 10 * D },
        { customer: 'c', status: 'changes_requested', createdAt: now - 9 * D, decidedAt: now - D },
        { customer: 'c', status: 'pending', createdAt: now - 6 * D, decidedAt: null },
      ],
    }
    const h = clientHealth(c, facts, now)
    expect(h.reasons.map(r => r.text)).toEqual([
      'Đánh giá gần nhất 2/5',
      'Thanh toán chậm trung bình 8 ngày',
      '2 khoản thanh toán quá hạn',
      'Phản hồi bản nháp chậm (trung vị 8 ngày)',
      'Tỷ lệ yêu cầu sửa 100%',
      '1 bản nháp chờ khách quá 5 ngày',
    ])
    expect(h.score).toBe(0)
    expect(h.level).toBe('risk')
  })

  it('maps score bands to Ổn / Theo dõi / Rủi ro', () => {
    const watch = clientHealth(c, { ...empty, orders: [order('c', 10, { rating: 3 })], payments: [{ customer: 'c', kind: 'deposit', status: 'paid', createdAt: now - 10 * D, paidAt: now - 2 * D, expiresAt: null }] }, now)
    expect(watch.score).toBe(68)
    expect(watch.level).toBe('watch')
  })
})

describe('clientHealthAll', () => {
  it('skips customers without orders and sorts most at risk first', () => {
    const list = clientHealthAll({ generatedAt: now, customers: [{ id: 'a', name: 'An' }, { id: 'b', name: 'Bình' }, { id: 'z', name: 'Chưa đặt' }], orders: [order('a', 5), order('b', 5, { rating: 1 })], payments: [], rounds: [] })
    expect(list.map(h => h.customer)).toEqual(['b', 'a'])
  })
})

describe('reorderDraft', () => {
  it('addresses the customer, mentions the gap and last service, and asks them to reply', () => {
    expect(reorderDraft('Mộc An', { daysSinceLast: 45, lastService: 'Logo' })).toBe('Chào Mộc An, đã 45 ngày kể từ lần gần nhất Studio làm Logo cho bạn. Nếu bạn sắp có chiến dịch hoặc nội dung mới, Studio có thể giữ lịch và làm tiếp theo đúng bộ nhận diện bạn đã duyệt. Bạn chỉ cần trả lời tin này hoặc đặt việc mới trong cổng khách hàng nhé.')
    expect(reorderDraft('  ')).toMatch(/^Chào bạn, Nếu bạn/)
  })
})
