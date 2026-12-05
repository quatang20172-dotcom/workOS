import type { OutboxEntry, OutboxSettings } from '@/workos/lib/notification-outbox'

export class DeliveryFailure extends Error {
  constructor(message: string, readonly uncertain = false) { super(message) }
}
export function channelConfiguration(row: OutboxEntry, settings: OutboxSettings): string {
  if (!settings[row.event][row.channel]) return 'Kênh thông báo đã tắt.'
  if (row.channel === 'in_app') return ''
  if (row.channel === 'email') return process.env.NOTIFICATION_EMAIL_PROVIDER === 'resend' && process.env.RESEND_API_KEY?.trim() && process.env.NOTIFICATION_EMAIL_FROM?.trim() ? '' : 'Chưa cấu hình email (Resend).'
  if (process.env.ZBS_OA_APPROVED !== 'true') return 'ZNS đang tắt: chưa xác nhận Zalo OA.'
  if (!process.env.ZBS_ACCESS_TOKEN?.trim() || !settings[row.event].templateId) return 'Chưa cấu hình ZNS: thiếu token hoặc ID mẫu.'
  return ''
}
export const normalizePhone = (value: string) => value.replace(/[\s()+.-]/g, '').replace(/^0/, '84')
export async function sendNotification(row: OutboxEntry, recipient: { email?: string; phone?: string }, settings: OutboxSettings) {
  const missing = channelConfiguration(row, settings)
  if (missing) throw new DeliveryFailure(missing)
  if (row.channel === 'in_app') return { providerId: 'in-app' }
  const email = row.channel === 'email'
  const phone = normalizePhone(recipient.phone ?? '')
  if (email ? !recipient.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient.email) : !/^84\d{9,10}$/.test(phone)) throw new DeliveryFailure(email ? 'Người nhận chưa có email hợp lệ.' : 'Người nhận chưa có SĐT hợp lệ.')
  let response: Response
  try {
    response = await fetch(email ? 'https://api.resend.com/emails' : 'https://business.openapi.zalo.me/message/template', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
      headers: email ? { 'Content-Type': 'application/json', Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Idempotency-Key': row.id } : { 'Content-Type': 'application/json', access_token: process.env.ZBS_ACCESS_TOKEN! },
      body: JSON.stringify(email ? { from: process.env.NOTIFICATION_EMAIL_FROM, to: [recipient.email], subject: `AI Studio · ${row.payload.code}`, text: row.payload.text } : { phone, template_id: settings[row.event].templateId, template_data: row.payload.templateData, tracking_id: row.id }),
    })
  } catch { throw new DeliveryFailure('Không xác định kết quả gửi; cần đối soát nhà cung cấp trước khi gửi lại.', true) }
  // Never retain provider response bodies: they may echo contacts or credentials.
  if (!response.ok) throw new DeliveryFailure(`Nhà cung cấp trả HTTP ${response.status}.`, response.status >= 500)
  let body: { id?: string; error?: number; data?: { msg_id?: string } }
  try { body = await response.json() } catch { throw new DeliveryFailure('Phản hồi gửi không hợp lệ; cần đối soát.', true) }
  if (!email && body.error !== 0) throw new DeliveryFailure('ZNS từ chối yêu cầu gửi.')
  const providerId = email ? body.id : body.data?.msg_id
  if (!providerId) throw new DeliveryFailure('Thiếu mã tiếp nhận; cần đối soát.', true)
  return { providerId }
}
