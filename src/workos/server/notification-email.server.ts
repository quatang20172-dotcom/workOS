import { eventLabels, type NotificationEvent, type OutboxEntry } from '@/workos/lib/notification-outbox'

export const escapeEmailHtml = (value: string) => value.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!)

/** Only server deployment configuration determines the origin of email links. */
export function notificationAppUrl() {
  const value = process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || process.env.SITE_URL
  if (!value) return ''
  try {
    const url = new URL(value)
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return ''
    return url.origin + url.pathname.replace(/\/$/, '') + '/'
  } catch { return '' }
}

export const emailTemplates: Record<NotificationEvent, { intro: string; action: string }> = {
  review_mention: { intro: 'Có người nhắc bạn trong trao đổi trên bản nháp. Bạn hãy mở đơn để đọc và phản hồi.', action: 'Xem trao đổi' },
  quote_sent: { intro: 'Studio đã chuẩn bị báo giá theo yêu cầu của bạn. Bạn hãy kiểm tra nội dung và điều khoản trước khi chấp nhận.', action: 'Xem báo giá' },
  deposit_confirmed: { intro: 'Studio đã ghi nhận khoản cọc của bạn. Bạn có thể theo dõi tiến độ trong đơn hàng.', action: 'Theo dõi đơn hàng' },
  revision_requested: { intro: 'Góp ý của bạn đã được ghi nhận. Studio sẽ đối chiếu yêu cầu trong vòng sửa tiếp theo.', action: 'Xem yêu cầu sửa' },
  deposit_reminder: { intro: 'Đơn hàng đang chờ khoản cọc để bắt đầu. Bạn hãy mở đơn để kiểm tra số tiền và hướng dẫn thanh toán.', action: 'Xem khoản cọc' },
  draft_pending: { intro: 'Bản nháp đã sẵn sàng để bạn xem và phản hồi. Bạn có thể duyệt hoặc ghi rõ điểm cần điều chỉnh.', action: 'Xem và duyệt bản nháp' },
  approval_reminder: { intro: 'Studio vẫn đang chờ bạn phản hồi bản nháp. Phản hồi của bạn giúp công việc tiếp tục đúng tiến độ.', action: 'Phản hồi bản nháp' },
  order_accepted: { intro: 'Biên bản nghiệm thu đã có trong chi tiết đơn. Bạn có thể mở bản in và lưu PDF.', action: 'Xem biên bản' },
  order_completed: { intro: 'Cảm ơn bạn đã làm việc cùng Studio. Bạn có thể mở đơn để xem kết quả và các tệp được phép tải.', action: 'Xem kết quả' },
  final_payment_reminder: { intro: 'Đơn hàng còn khoản thanh toán cuối. Bạn hãy kiểm tra số dư trong ứng dụng để hoàn tất và nhận tệp gốc.', action: 'Xem thanh toán cuối' },
  workflow_waiting: { intro: 'Công việc vừa có cập nhật tiến độ hoặc có bước đang chờ duyệt. Bạn hãy mở đơn để xem trạng thái hiện tại.', action: 'Xem tiến độ và xử lý' },
  workflow_overdue: { intro: 'Một bước công việc đã vượt thời hạn SLA. Bạn hãy kiểm tra người phụ trách và xử lý điểm đang chặn tiến độ.', action: 'Kiểm tra bước quá hạn' },
}

export function notificationEmail(row: OutboxEntry) {
  const title = eventLabels[row.event]
  const template = emailTemplates[row.event]
  const base = notificationAppUrl()
  // Never accept an external URL, script scheme or arbitrary path from a stored payload.
  const path = /^#\/(?:app\/(?:bao-gia|don-hang)|admin\/viec)\/[^\s]+$/.test(row.payload.href) ? row.payload.href : '#/app'
  const href = base ? base + path : ''
  const preferences = base ? base + '#/app/tai-khoan/ho-so' : ''
  const footer = 'Bạn nhận thư vì có hoạt động liên quan đến tài khoản tại AI Studio. Bạn có thể tắt nhóm thông báo trong Tài khoản → Hồ sơ → Thông báo. Thư này không chứa nội dung quảng cáo. Không trả lời thư tự động này.'
  const text = `Chào bạn,\n\n${template.intro}\n\n${row.payload.text}${href ? `\n\n${template.action}: ${href}` : ''}\n\n${footer}${preferences ? `\nTùy chọn nhận tin: ${preferences}` : ''}`
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="font-family:Arial,sans-serif;line-height:1.6;color:#202020;padding:16px"><main style="max-width:560px;margin:auto;overflow-wrap:anywhere"><p>AI Studio</p><h1 style="font-size:24px">${escapeEmailHtml(title)}</h1><p>Chào bạn,</p><p>${escapeEmailHtml(template.intro)}</p><p>${escapeEmailHtml(row.payload.text)}</p>${href ? `<p><a href="${escapeEmailHtml(href)}">${escapeEmailHtml(template.action)}</a></p>` : ''}<hr><p style="font-size:12px">${escapeEmailHtml(footer)}</p>${preferences ? `<p style="font-size:12px"><a href="${escapeEmailHtml(preferences)}">Quản lý tùy chọn nhận tin</a></p>` : ''}</main></body></html>`
  return { subject: `AI Studio · ${title} · ${row.payload.code.replace(/[\r\n]/g, ' ')}`, text, html }
}
