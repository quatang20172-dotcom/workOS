// Nhãn trạng thái báo giá dùng chung cho admin và khách, để hai phía luôn đọc cùng một chữ.
// "sent" = Studio đã gửi, đang chờ khách chấp nhận và thanh toán cọc.
export type QuoteStatusLike = 'sent' | 'accepted' | 'expired' | 'rejected'

export const QUOTE_STATUS_LABEL: Record<QuoteStatusLike, string> = {
  sent: 'Đang chờ',
  accepted: 'Đã chấp nhận',
  expired: 'Hết hạn',
  rejected: 'Đã từ chối',
}

/** Mô tả đầy đủ cho admin: nói rõ đang chờ ai. */
export const QUOTE_STATUS_HINT: Record<QuoteStatusLike, string> = {
  sent: 'Đã gửi · chờ khách chấp nhận và thanh toán cọc',
  accepted: 'Khách đã chấp nhận',
  expired: 'Quá hạn hiệu lực, khách cần yêu cầu báo giá lại',
  rejected: 'Khách hoặc Studio đã từ chối',
}

/** Trạng thái hiệu lực: báo giá "sent" đã quá hạn được coi là hết hạn dù máy chủ chưa cập nhật. */
export function effectiveQuoteStatus(q: { status: QuoteStatusLike; expiresAt: number }, now = Date.now()): QuoteStatusLike {
  return q.status === 'sent' && q.expiresAt < now ? 'expired' : q.status
}

export function quoteStatusLabel(q: { status: QuoteStatusLike; expiresAt: number }, now = Date.now()) {
  return QUOTE_STATUS_LABEL[effectiveQuoteStatus(q, now)]
}

/** Chuỗi báo giá có thể gõ tìm: mã đầy đủ, mã không dấu gạch, phần đuôi. */
export const quoteSearchText = (code: string) => `${code} ${code.replace(/-/g, '')} ${code.split('-').slice(1).join('-')}`
