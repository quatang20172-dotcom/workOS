import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { Order } from '../store'
import { LifecycleStepper, lifecycleState, LIFECYCLE_STEPS } from './LifecycleStepper'

describe('Customer lifecycle', () => {
  it.each<[Order['status'], Order['job'], number, string]>([
    ['awaiting_deposit', 'queued', 1, 'Bạn: thanh toán cọc'],
    ['active', 'running', 2, 'Studio: sản xuất'],
    ['active', 'client_review', 3, 'Bạn: mở tab Duyệt'],
    ['awaiting_final', 'accepted', 4, 'Bạn: thanh toán phần còn lại'],
    ['completed', 'completed', 5, 'Bạn: tải tệp'],
    ['canceled', 'client_review', -1, 'Đơn đã hủy'],
  ])('maps %s / %s to the current step and next owner', (status, job, current, next) => {
    const order = { status, job }
    expect(lifecycleState(order).current).toBe(current)
    expect(lifecycleState(order).next).toContain(next)
    const html = renderToStaticMarkup(<LifecycleStepper order={order} />)
    for (const label of LIFECYCLE_STEPS) expect(html).toContain(label)
    expect((html.match(/aria-current="step"/g) ?? []).length).toBe(current < 0 ? 0 : 1)
  })
  it('starts a quote before the deposit and explains order creation', () => {
    expect(lifecycleState()).toEqual({ current: 0, next: expect.stringContaining('chấp nhận báo giá để tạo đơn') })
  })
})
