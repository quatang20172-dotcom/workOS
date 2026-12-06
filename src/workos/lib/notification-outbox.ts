import { z } from 'zod'

export const notificationEvents = ['review_mention', 'quote_sent', 'deposit_confirmed', 'revision_requested', 'deposit_reminder', 'draft_pending', 'approval_reminder', 'order_completed', 'order_accepted', 'final_payment_reminder', 'workflow_waiting', 'workflow_overdue'] as const
export const notificationChannels = ['in_app', 'email', 'zns'] as const
export type NotificationEvent = typeof notificationEvents[number]
export type NotificationChannel = typeof notificationChannels[number]
export const eventLabels: Record<NotificationEvent, string> = {
  review_mention: 'Bạn được nhắc trong góp ý',
  workflow_waiting: 'Bước quy trình chờ duyệt', workflow_overdue: 'Bước quy trình quá hạn',
  deposit_confirmed: 'Đã xác nhận cọc', revision_requested: 'Đã ghi nhận yêu cầu sửa',
  quote_sent: 'Báo giá đã gửi', deposit_reminder: 'Nhắc cọc (24 giờ)', draft_pending: 'Bản nháp chờ duyệt',
  order_accepted: 'Đã nghiệm thu',
  approval_reminder: 'Nhắc duyệt (48 giờ)', order_completed: 'Đơn hoàn tất', final_payment_reminder: 'Nhắc thanh toán cuối',
}
export const channelLabels: Record<NotificationChannel, string> = { in_app: 'Trong ứng dụng', email: 'Email', zns: 'Zalo ZNS' }
const rule = z.object({ in_app: z.boolean().default(true), email: z.boolean().default(true), zns: z.boolean().default(false), templateId: z.string().trim().max(100).regex(/^[a-zA-Z0-9]*$/).default('') })
export const outboxSettingsSchema = z.object(Object.fromEntries(notificationEvents.map(event => [event, rule.default({ in_app: true, email: true, zns: false, templateId: '' })])) as Record<NotificationEvent, z.ZodDefault<typeof rule>>)
export type OutboxSettings = z.infer<typeof outboxSettingsSchema>
export type NotificationPayload = { code: string; text: string; href: string; templateData: Record<string, string> }
export type OutboxEntry = {
  id: string; event: NotificationEvent; job: string; recipient: string; channel: NotificationChannel; payload: NotificationPayload
  status: 'pending' | 'sending' | 'sent' | 'failed' | 'unconfigured' | 'disabled' | 'uncertain' | 'canceled'
  attempts: number; lastError: string; nextAttemptAt: string; createdAt: string; updatedAt: string; providerId?: string; test?: boolean; retryable?: boolean; firstAttemptAt?: string
}
export const statusLabels: Record<OutboxEntry['status'], string> = { pending: 'Chờ gửi', sending: 'Đang gửi', sent: 'Đã tiếp nhận', failed: 'Lỗi gửi', unconfigured: 'Chưa cấu hình', disabled: 'Đã tắt', uncertain: 'Cần đối soát', canceled: 'Không còn phù hợp' }
export function notificationContent(event: NotificationEvent, code: string, quote = false): NotificationPayload {
  const messages: Record<NotificationEvent, string> = {
    review_mention: `Bạn được nhắc trong trao đổi góp ý của đơn ${code}.`,
    workflow_waiting: `Đơn ${code} có bước quy trình đang chờ duyệt.`, workflow_overdue: `Đơn ${code} có bước quy trình đã quá hạn.`,
    deposit_confirmed: `Đơn ${code} đã được xác nhận thanh toán cọc.`, revision_requested: `Đơn ${code} đã ghi nhận yêu cầu sửa. Studio sẽ xử lý trong vòng sửa tiếp theo.`,
    quote_sent: `Báo giá ${code} đã sẵn sàng.`, deposit_reminder: `Đơn ${code} đang chờ bạn thanh toán cọc.`,
    draft_pending: `Bản nháp đơn ${code} đang chờ bạn duyệt.`, approval_reminder: `Bạn chưa duyệt bản nháp đơn ${code} sau 48 giờ.`,
    order_accepted: `Đơn ${code} đã nghiệm thu. Bạn có thể mở đơn để lưu biên bản.`,
    order_completed: `Đơn ${code} đã hoàn tất. Cảm ơn bạn!`, final_payment_reminder: `Vui lòng thanh toán phần còn lại của đơn ${code} để nhận tệp gốc.`,
  }
  return { code, text: messages[event], href: `#/app/${quote ? 'bao-gia' : 'don-hang'}/${encodeURIComponent(code)}`, templateData: { order_code: code, message: messages[event] } }
}
