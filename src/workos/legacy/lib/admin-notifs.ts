// Thông báo phía admin suy ra từ snapshot thật (báo giá mới, khách mới đăng ký, đơn chờ cọc, cọc đã nhận).
// Chưa có bảng thông báo phía máy chủ cho nhân sự, nên chuông dựng lại từ dữ liệu mỗi lần đồng bộ;
// mốc "đã đọc" lưu trên thiết bị theo tài khoản nhân sự.
export type AdminNotif = { id: string; t: number; text: string; href: string; read: boolean }
type QuoteLike = { code: string; customer: string; brand: string; status: string; expiresAt: number; createdAt: number; price: { total: number; depositAmount: number } }
type CustomerLike = { id: string; name: string; email: string; createdAt: number }
type OrderLike = { code: string; customer: string; brand: string; status: string; createdAt: number }
type PaymentLike = { id: string; orderCode?: string; kind: string; status: string; amount: number; paidAt?: number; ref?: string }

const WINDOW = 14 * 24 * 3600_000
const vnd = (n: number) => n.toLocaleString('vi-VN') + 'đ'
const key = (member: string) => `workos:admin-notif-seen:${member || 'staff'}`

export function adminSeenAt(member: string): number {
  try { return Number(localStorage.getItem(key(member)) ?? 0) || 0 } catch { return 0 }
}

export function markAdminNotifsRead(member: string, at = Date.now()) {
  try { localStorage.setItem(key(member), String(at)) } catch { /* storage unavailable */ }
}

export function deriveAdminNotifs(
  db: { quotes?: QuoteLike[]; customers?: CustomerLike[]; orders?: OrderLike[]; payments?: PaymentLike[] },
  seenAt: number,
  now = Date.now(),
): AdminNotif[] {
  const since = now - WINDOW
  const quotes = db.quotes ?? [], customers = db.customers ?? [], orders = db.orders ?? [], payments = db.payments ?? []
  const name = (id: string) => customers.find(c => c.id === id)?.name || 'Khách'
  const out: Omit<AdminNotif, 'read'>[] = []
  for (const q of quotes) {
    if (q.createdAt < since) continue
    if (q.status === 'sent' && q.expiresAt > now) out.push({ id: `quote:${q.code}`, t: q.createdAt, text: `Báo giá mới ${q.code} · ${name(q.customer)} · ${vnd(q.price.total)} (cọc ${vnd(q.price.depositAmount)}) đang chờ khách`, href: `#/admin/bao-gia/${q.code}` })
  }
  for (const c of customers) {
    if (c.createdAt >= since) out.push({ id: `customer:${c.id}`, t: c.createdAt, text: `Khách mới đăng ký: ${c.name || c.email || 'Khách mới'}`, href: `#/admin/khach-hang/${encodeURIComponent(c.id)}/thong-tin` })
  }
  for (const o of orders) {
    if (o.createdAt >= since && o.status === 'awaiting_deposit') out.push({ id: `order:${o.code}:deposit`, t: o.createdAt, text: `Đơn ${o.code} · ${name(o.customer)} chờ thanh toán cọc`, href: `#/admin/viec/${o.code}` })
  }
  for (const p of payments) {
    if (p.status === 'paid' && p.kind === 'deposit' && p.paidAt && p.paidAt >= since && p.orderCode) out.push({ id: `payment:${p.id}`, t: p.paidAt, text: `Đã nhận cọc ${vnd(p.amount)} cho đơn ${p.orderCode}${p.ref?.startsWith('THU-CONG') ? ' (xác nhận thủ công)' : ''}`, href: `#/admin/viec/${p.orderCode}` })
  }
  return out.sort((a, b) => b.t - a.t).map(n => ({ ...n, read: n.t <= seenAt }))
}


export const ADMIN_NOTIFICATION_HINT = 'Hoạt động mới trong 14 ngày; số chưa đọc khác số việc cần xử lý.'
export const notificationBellLabel = (unread: number) => unread > 0 ? `Thông báo hoạt động, ${unread} chưa đọc` : 'Thông báo hoạt động'
