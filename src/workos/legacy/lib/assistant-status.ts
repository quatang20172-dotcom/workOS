// Trợ lý trả lời câu hỏi về báo giá/đơn ĐÃ CÓ của khách bằng dữ liệu thật (mã, giá, trạng thái, link),
// thay vì mở lại một brief mới. Thuần hàm, không I/O, để test được.
import type { IntakeState, IntakeReply } from './intake'
import type { Service } from './catalog'

type QuoteLike = {
  code: string; service: string; brand: string; status: 'sent' | 'accepted' | 'expired' | 'rejected'
  price: { total: number }; createdAt: number; expiresAt: number; orderCode?: string
}
type OrderLike = {
  code: string; service: string; brand: string; status: 'awaiting_deposit' | 'active' | 'awaiting_final' | 'completed' | 'canceled'
  job: string; price: { total: number }; paid: number; createdAt: number
}
export type StatusLink = { label: string; href: string }
export type StatusReply = IntakeReply & { quoteCode?: string; links?: StatusLink[] }

const vnd = (n: number) => n.toLocaleString('vi-VN') + 'đ'
const fold = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
const CODE = /\b((?:BG|AIS)-[A-Z0-9-]{4,})\b/i
// Hỏi về việc đã có: "báo giá vừa tạo bao nhiêu", "đơn của tôi đến đâu", "trạng thái BG-…".
const ABOUT_EXISTING = /(vua tao|vua gui|vua dat|cua toi|cua minh|cua em|den dau|toi dau|tien do|trang thai|tinh trang|the nao roi|sao roi|xong chua|da co chua|bao gio xong|yeu cau (vua|truoc|cu|da gui))/
const ASKS_PRICE = /(bao nhieu|gia the nao|gia sao|het bao nhieu|tong tien|bao tien)/
const TOPIC = /(bao gia|don|yeu cau|viec|gia)/

function leftText(ms: number) {
  if (ms <= 0) return 'đã hết hạn'
  const h = Math.floor(ms / 3600_000), m = Math.floor((ms % 3600_000) / 60_000)
  return h ? `còn ${h} giờ ${m} phút` : `còn ${m} phút`
}

export function quoteStatusText(q: QuoteLike, now = Date.now()) {
  if (q.status === 'sent') return q.expiresAt > now ? `chờ bạn chấp nhận (${leftText(q.expiresAt - now)})` : 'đã hết hạn'
  if (q.status === 'accepted') return q.orderCode ? `đã chấp nhận → đơn ${q.orderCode}` : 'đã chấp nhận'
  return q.status === 'expired' ? 'đã hết hạn' : 'đã từ chối'
}

export function orderStatusText(o: OrderLike) {
  if (o.status === 'awaiting_deposit') return 'chờ thanh toán cọc'
  if (o.status === 'awaiting_final') return 'chờ thanh toán cuối'
  if (o.status === 'completed') return 'đã bàn giao'
  if (o.status === 'canceled') return 'đã hủy'
  if (o.job === 'client_review') return 'bản nháp chờ bạn duyệt'
  if (o.job === 'input_required') return 'Studio cần bạn bổ sung thông tin'
  if (o.job === 'revision_requested') return 'đang sửa theo góp ý'
  return 'đang sản xuất'
}

/**
 * Trả lời từ dữ liệu báo giá/đơn của khách khi tin nhắn hỏi về việc đã có. Trả null để luồng brief chạy tiếp.
 * Không mở brief mới khi khách chỉ hỏi giá/tiến độ của yêu cầu đã gửi.
 */
export function statusReply(message: string, intake: IntakeState, ctx: { quotes: QuoteLike[]; orders: OrderLike[]; services: Service[]; now?: number }): StatusReply | null {
  const now = ctx.now ?? Date.now()
  const text = fold(message)
  const name = (code: string) => ctx.services.find(s => s.code === code)?.name ?? code
  const quotes = [...ctx.quotes].sort((a, b) => b.createdAt - a.createdAt)
  const orders = [...ctx.orders].sort((a, b) => b.createdAt - a.createdAt)
  const codeHit = message.match(CODE)?.[1]?.toUpperCase()
  const briefDone = Boolean(intake.askedDeadline)
  const aboutExisting = ABOUT_EXISTING.test(text) || (ASKS_PRICE.test(text) && TOPIC.test(text))
  if (!codeHit && !aboutExisting) return null
  if (!codeHit && !briefDone && intake.service) return null // đang giữa một brief: để luồng brief trả lời
  // "Báo giá logo bao nhiêu?" khi chưa có việc logo nào: đó là hỏi giá dịch vụ mới, để luồng brief xử lý.
  const mentioned = ctx.services.filter(s => s.keywords.test(message))
  const relevant = (code: string) => !mentioned.length || mentioned.some(s => s.code === code)
  if (!codeHit && mentioned.length && !ABOUT_EXISTING.test(text) && !quotes.some(q => relevant(q.service)) && !orders.some(o => relevant(o.service))) return null

  const state = intake
  if (codeHit) {
    const q = quotes.find(x => x.code.toUpperCase() === codeHit)
    const o = orders.find(x => x.code.toUpperCase() === codeHit) ?? (q?.orderCode ? orders.find(x => x.code === q.orderCode) : undefined)
    if (q && !o) return { state, quoteCode: q.code, text: `Báo giá ${q.code} · ${name(q.service)} · ${q.brand}: ${vnd(q.price.total)}, ${quoteStatusText(q, now)}.`, links: [{ label: `Mở báo giá ${q.code}`, href: `#/app/bao-gia/${q.code}` }] }
    if (o) return { state, text: `Đơn ${o.code} · ${name(o.service)} · ${o.brand}: ${vnd(o.price.total)}, ${orderStatusText(o)}${o.paid ? ` (đã thanh toán ${vnd(o.paid)})` : ''}.`, links: [{ label: `Mở đơn ${o.code}`, href: `#/app/don-hang/${o.code}` }] }
    return { state, text: `Studio chưa thấy mã ${codeHit} trong tài khoản của bạn. Bạn kiểm tra lại mã, hoặc xem danh sách ở mục Đơn hàng nhé.`, links: [{ label: 'Xem báo giá', href: '#/app/don-hang/bao-gia' }, { label: 'Xem đơn', href: '#/app/don-hang/don' }] }
  }

  const openQuotes = quotes.filter(q => relevant(q.service) && (q.status === 'sent' || (q.status !== 'accepted' && now - q.createdAt < 7 * 86_400_000)))
  const liveOrders = orders.filter(o => relevant(o.service) && o.status !== 'canceled')
  if (!openQuotes.length && !liveOrders.length) {
    return { state, text: 'Hiện bạn chưa có báo giá hay đơn nào đang mở. Bạn cần làm gì để Studio lên báo giá ạ?', chips: ctx.services.map(s => s.name) }
  }
  const lines = [
    ...openQuotes.slice(0, 3).map(q => `• Báo giá ${q.code} · ${name(q.service)} · ${q.brand}: ${vnd(q.price.total)}, ${quoteStatusText(q, now)}`),
    ...liveOrders.slice(0, 3).map(o => `• Đơn ${o.code} · ${name(o.service)} · ${o.brand}: ${vnd(o.price.total)}, ${orderStatusText(o)}`),
  ]
  const links: StatusLink[] = [
    ...openQuotes.slice(0, 3).map(q => ({ label: `Mở báo giá ${q.code}`, href: `#/app/bao-gia/${q.code}` })),
    ...liveOrders.slice(0, 3).map(o => ({ label: `Mở đơn ${o.code}`, href: `#/app/don-hang/${o.code}` })),
  ]
  const head = openQuotes.length + liveOrders.length === 1 ? 'Đây là việc gần nhất của bạn:' : 'Đây là các việc gần nhất của bạn:'
  const primary = openQuotes.find(q => q.status === 'sent')
  return { state, quoteCode: primary?.code, links, text: `${head}\n${lines.join('\n')}${primary ? '\nGiá lấy từ bảng giá hiện hành; bạn mở báo giá để xem chi tiết và chấp nhận.' : ''}` }
}
