import type { PriceResult } from '../lib/pricing'
import { vnd } from '../ui'

export function QuoteLines({ price, compact = false }: { price?: PriceResult | null; compact?: boolean }) {
  if (!price || !Array.isArray(price.items) || ![price.total, price.discount, price.depositPct, price.depositAmount].every(Number.isFinite)
    || price.total < 0 || price.discount < 0 || price.depositPct < 0 || price.depositPct > 100 || price.depositAmount < 0 || price.depositAmount > price.total
    || price.items.some(i => !i || !i.label?.trim() || !Number.isFinite(i.quantity) || i.quantity <= 0 || !Number.isFinite(i.amount) || i.amount < 0)) {
    return <p role="alert" className="text-sm text-warn">Không tải được chi tiết giá. Vui lòng tải lại trang hoặc liên hệ Studio trước khi thanh toán.</p>
  }
  if (!price.items.length) return <p className="text-sm text-ink-3">Chưa có hạng mục báo giá. Vui lòng liên hệ Studio để xác nhận phạm vi và giá.</p>
  return (
    <ul aria-label="Chi tiết giá" className={`grid gap-1.5 ${compact ? 'text-xs' : 'text-[13px]'} text-ink-2`}>
      {price.items.map((item, index) => (
        <li key={`${index}:${item.label}`} className="flex items-baseline gap-3 min-w-0"><span className="min-w-0 break-words">{item.label}{item.quantity > 1 && ` × ${item.quantity}`}</span>{' '}<b className="ml-auto font-mono font-normal text-ink tabular-nums whitespace-nowrap">{vnd(item.amount)}</b></li>
      ))}
      {price.discount > 0 && <li className="flex items-baseline gap-3"><span>Giảm giá</span>{' '}<b className="ml-auto font-mono font-normal text-ok whitespace-nowrap">−{vnd(price.discount)}</b></li>}
      <li className="flex items-baseline gap-3 border-t border-line pt-2 mt-1"><span>Tổng cộng</span>{' '}<b className="ml-auto font-mono font-medium text-ink tabular-nums whitespace-nowrap">{vnd(price.total)}</b></li>
      <li className="flex items-baseline gap-3 text-ink"><span>{price.depositPct === 100 ? 'Thanh toán trước 100%' : `Cọc ${price.depositPct}%`}</span>{' '}<b className={`ml-auto font-mono font-medium tabular-nums whitespace-nowrap ${compact ? 'text-[13px]' : 'text-sm'}`}>{vnd(price.depositAmount)}</b></li>
    </ul>
  )
}
