// Mã ưu đãi on a quote: staff (Báo giá) or the customer (checkout step before the deposit) can apply/remove a code
// while the quote is open and unpaid. The server re-checks every rule; this only shows the result.
import { useState } from 'react'
import { applyMyQuoteCode, applyQuotePromotion, removeMyQuoteCode, removeQuotePromotion } from '@/workos/actions/growth'
import type { Quote } from '../store'
import { Btn, controlClass, vnd } from '../ui'

export function QuotePromos({ quote, mode, editable, onChanged }: { quote: Quote; mode: 'staff' | 'customer'; editable: boolean; onChanged: () => Promise<unknown> | void }) {
  const [code, setCode] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const promos = quote.promos ?? []
  if (!editable && !promos.length) return null
  const run = async (fn: () => Promise<{ ok: true } | { ok: false; error: string }>, ok: string) => {
    setBusy(true); setError(''); setNotice('')
    try {
      const r = await fn()
      if (!r.ok) { setError(r.error); return }
      setCode(''); setNotice(ok)
      await onChanged()
    } catch (e) { setError(e instanceof Error ? e.message : 'Không áp dụng được mã.') } finally { setBusy(false) }
  }
  const apply = () => run(async () => {
    const r = await (mode === 'staff' ? applyQuotePromotion : applyMyQuoteCode)(quote.code, code)
    return r.ok ? { ok: true as const } : r
  }, 'Đã áp dụng mã. Tổng và tiền cọc đã cập nhật.')
  const remove = (promotion: string) => run(() => (mode === 'staff' ? removeQuotePromotion : removeMyQuoteCode)(quote.code, promotion), 'Đã bỏ mã ưu đãi.')
  return <section aria-label="Mã ưu đãi" className="grid gap-2">
    <h3 className="text-xs text-ink-3">Mã ưu đãi</h3>
    {promos.length > 0 && <ul className="grid gap-1.5">{promos.map(p => <li key={p.promotion} className="flex items-start gap-2 text-ui min-w-0">
      <span className="font-mono text-xs px-1.5 py-0.5 rounded bg-ok/10 text-ok-ink">{p.code}</span>
      <span className="flex-1 min-w-0 text-ink-2 [overflow-wrap:anywhere]">{p.name}</span>
      <b className="font-mono font-normal text-ok-ink tabular-nums whitespace-nowrap">−{vnd(p.amount)}</b>
      {editable && <button type="button" disabled={busy} onClick={() => void remove(p.promotion)} aria-label={`Bỏ mã ${p.code}`} className="min-h-9 px-2 text-xs text-ink-3 hover:text-warn">Bỏ</button>}
    </li>)}</ul>}
    {editable && <form className="flex gap-2" onSubmit={e => { e.preventDefault(); if (code.trim()) void apply() }}>
      <input aria-label="Nhập mã ưu đãi" value={code} maxLength={32} onChange={e => { setCode(e.target.value.toUpperCase()); setError('') }} placeholder="Nhập mã" autoCapitalize="characters" className={`${controlClass} font-mono flex-1 min-w-0`} />
      <Btn type="submit" disabled={busy || !code.trim()}>{busy ? 'Đang kiểm tra…' : 'Áp dụng'}</Btn>
    </form>}
    {error && <p role="alert" className="text-xs text-warn">{error}</p>}
    <p role="status" className={notice ? 'text-xs text-ok-ink' : 'sr-only'}>{notice}</p>
  </section>
}
