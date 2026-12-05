// Thông báo cho khách suy ra từ dữ liệu thật trong snapshot (báo giá mới, bản nháp chờ duyệt, chờ thanh toán, đã bàn giao).
// Chưa có bảng thông báo phía máy chủ, nên chuông dựng lại từ báo giá/đơn mỗi lần đồng bộ; trạng thái "đã đọc" lưu trên thiết bị.
type NotifLike = { id: string; t: number; text: string; href: string; read: boolean; forAdmin?: boolean; customer?: string; provider?: string }
type QuoteLike = { code: string; service: string; brand: string; status: string; price: { total: number }; createdAt: number }
type OrderLike = { code: string; service: string; brand: string; status: string; job: string; createdAt: number; lastStep?: number; completedAt?: number }

const PREFIX = 'd:'
const storeKey = (customer: string) => `workos:notif-read:${customer}`
const vnd = (n: number) => n.toLocaleString('vi-VN') + 'đ'

export function readNotifIds(customer: string): Set<string> {
  try { return new Set(JSON.parse(localStorage.getItem(storeKey(customer)) ?? '[]') as string[]) } catch { return new Set() }
}

export function rememberReadNotifs(customer: string, ids: string[]) {
  if (!customer) return
  try {
    const all = new Set([...readNotifIds(customer), ...ids.filter(id => id.startsWith(PREFIX))])
    localStorage.setItem(storeKey(customer), JSON.stringify([...all].slice(-300)))
  } catch { /* storage unavailable: read state stays for this session only */ }
}

export function deriveCustomerNotifs(customer: string, quotes: QuoteLike[], orders: OrderLike[], name: (code: string) => string): Omit<NotifLike, 'read'>[] {
  const out: Omit<NotifLike, 'read'>[] = []
  for (const q of quotes) {
    if (q.status === 'sent') out.push({ id: `${PREFIX}quote:${q.code}`, t: q.createdAt, text: `Báo giá ${q.code} · ${name(q.service)} đã sẵn sàng · ${vnd(q.price.total)}`, href: `#/app/bao-gia/${q.code}`, customer })
  }
  for (const o of orders) {
    const t = o.lastStep ?? o.createdAt
    if (o.status === 'awaiting_deposit') out.push({ id: `${PREFIX}order:${o.code}:deposit`, t: o.createdAt, text: `Đơn ${o.code} chờ thanh toán cọc`, href: `#/app/don-hang/${o.code}`, customer })
    else if (o.status === 'awaiting_final') out.push({ id: `${PREFIX}order:${o.code}:final`, t, text: `Đơn ${o.code} chờ thanh toán cuối để nhận tệp gốc`, href: `#/app/don-hang/${o.code}`, customer })
    else if (o.status === 'completed') out.push({ id: `${PREFIX}order:${o.code}:done`, t: o.completedAt ?? t, text: `Đơn ${o.code} · ${o.brand} đã bàn giao`, href: `#/app/don-hang/${o.code}`, customer })
    else if (o.status === 'active' && o.job === 'client_review') out.push({ id: `${PREFIX}order:${o.code}:review:${t}`, t, text: `Bản nháp đơn ${o.code} đang chờ bạn duyệt`, href: `#/app/don-hang/${o.code}`, customer })
    else if (o.status === 'active' && o.job === 'input_required') out.push({ id: `${PREFIX}order:${o.code}:input:${t}`, t, text: `Studio cần bạn bổ sung thông tin cho đơn ${o.code}`, href: `#/app/don-hang/${o.code}`, customer })
  }
  return out
}

/** Thay các thông báo suy ra của khách bằng bộ mới, giữ thông báo thường và trạng thái đã đọc. */
export function mergeDerivedNotifs<N extends NotifLike>(notifs: N[], customer: string, quotes: QuoteLike[], orders: OrderLike[], name: (code: string) => string): N[] {
  const read = readNotifIds(customer)
  const previous = new Map(notifs.map(n => [n.id, n]))
  const derived = deriveCustomerNotifs(customer, quotes, orders, name).map(n => ({ ...n, read: read.has(n.id) || Boolean(previous.get(n.id)?.read) }) as N)
  const derivedIds = new Set(derived.map(n => n.id))
  const kept = notifs.filter(n => !(n.customer === customer && n.id.startsWith(PREFIX)) && !derivedIds.has(n.id))
  return [...derived, ...kept].sort((a, b) => b.t - a.t)
}
