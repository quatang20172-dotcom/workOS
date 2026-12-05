import type { Order } from '../store'
import { Stepper } from '../ui'

export const LIFECYCLE_STEPS = ['Báo giá', 'Cọc', 'Sản xuất', 'Duyệt', 'Thanh toán cuối', 'Bàn giao'] as const
export function lifecycleState(order?: Pick<Order, 'status' | 'job'>) {
  if (!order) return { current: 0, next: 'Bạn: xem và chấp nhận báo giá để tạo đơn, sau đó thanh toán cọc.' }
  if (order.status === 'canceled') return { current: -1, next: 'Đơn đã hủy. Bạn có thể đặt việc mới khi cần.' }
  if (order.status === 'awaiting_deposit') return { current: 1, next: 'Bạn: thanh toán cọc. Studio bắt đầu sau khi xác nhận thanh toán.' }
  if (order.status === 'completed') return { current: 5, next: 'Bạn: tải tệp bàn giao trong tab Tệp.' }
  if (order.status === 'awaiting_final') return { current: 4, next: 'Bạn: thanh toán phần còn lại để mở tệp gốc.' }
  if (order.job === 'client_review') return { current: 3, next: 'Bạn: mở tab Duyệt, gửi yêu cầu sửa hoặc chấp nhận bản nháp.' }
  if (order.job === 'input_required') return { current: 2, next: 'Bạn: bổ sung thông tin tại tab Tiến độ để Studio tiếp tục.' }
  if (order.job === 'on_hold') return { current: 2, next: 'Studio: xử lý việc tạm dừng và liên hệ với bạn.' }
  return { current: 2, next: 'Studio: sản xuất, kiểm tra chất lượng và gửi bản nháp cho bạn duyệt.' }
}

export function LifecycleStepper({ order, quoteNote }: { order?: Pick<Order, 'status' | 'job'>; quoteNote?: string }) {
  const { current, next } = lifecycleState(order)
  return <section className="grid gap-3 border border-line rounded-r2 p-4" aria-label="Vòng đời công việc">
    <Stepper steps={LIFECYCLE_STEPS.map((label, i) => ({ id: String(i), label }))} current={String(current)} />
    <p className="text-sm text-ink-2">{quoteNote ?? next}</p>
  </section>
}
