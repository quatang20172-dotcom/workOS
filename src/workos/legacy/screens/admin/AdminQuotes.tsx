import { ResponsiveTable, TableCell } from '../../ui/ResponsiveTable'
import { manualDepositEntries, secondaryName, vietnameseRole } from '../../lib/admin-presentation'
import { jobHref } from '../../lib/job-detail'
import { useState, type ReactNode } from 'react'
import { cancelStaffQuote } from '@/workos/actions/commerce'
import { persistStaffMessage } from '@/workos/actions/conversation'
import { BriefSummary } from '../../components/BriefFields'
import { ManualDepositButton } from '../../components/ManualDepositDialog'
import { QuoteLines } from '../../components/QuoteLines'
import { findService } from '../../lib/catalog'
import { QUOTE_STATUS_HINT, QUOTE_STATUS_LABEL, effectiveQuoteStatus, quoteSearchText, type QuoteStatusLike } from '../../lib/quote-status'
import { navigate } from '../../router'
import { canStaff, useStore, type Quote } from '../../store'
import { Btn, DetailLayout, Empty, ListToolbar, Modal, Page, PageHead, StatusDot, day, left, vnd, when } from '../../ui'

const fold = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()
const FILTERS: { id: 'all' | QuoteStatusLike; label: string }[] = [
  { id: 'all', label: 'Tất cả' }, { id: 'sent', label: QUOTE_STATUS_LABEL.sent }, { id: 'accepted', label: QUOTE_STATUS_LABEL.accepted },
  { id: 'expired', label: QUOTE_STATUS_LABEL.expired }, { id: 'rejected', label: QUOTE_STATUS_LABEL.rejected },
]
const tone = (s: QuoteStatusLike) => s === 'sent' ? 'wait' as const : s === 'accepted' ? 'done' as const : 'stop' as const
export const adminQuoteHref = (code: string) => `#/admin/bao-gia/${encodeURIComponent(code)}`

/** Danh sách báo giá cho Studio (Sản xuất › Báo giá) và trang chi tiết #/admin/bao-gia/<mã>. */
export default function AdminQuotes({ selected }: { selected?: string }) {
  const { db, appLoading, appLoadError, syncApp } = useStore()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<'all' | QuoteStatusLike>('all')
  if (selected) {
    const quote = db.quotes.find(x => x.code === selected)
    if (!quote && appLoading) return <Page><p role="status">Đang tải báo giá…</p></Page>
    if (!quote && appLoadError) return <Page><p role="alert">{appLoadError}</p><Btn onClick={() => { void syncApp().catch(() => undefined) }}>Thử lại</Btn></Page>
    return <Page max={1280}>{quote ? <QuotePanel key={quote.code} quote={quote} /> : <Empty text={`Không tìm thấy báo giá ${selected}.`} cta={<Btn onClick={() => navigate('/admin/viec/bao-gia')}>Về danh sách báo giá</Btn>} />}</Page>
  }
  const now = Date.now()
  const customer = (id: string) => db.customers.find(c => c.id === id)
  const rows = db.quotes.slice().sort((a, b) => b.createdAt - a.createdAt)
    .filter(x => filter === 'all' || effectiveQuoteStatus(x, now) === filter)
    .filter(x => !q.trim() || fold([quoteSearchText(x.code), x.brand, customer(x.customer)?.name, customer(x.customer)?.email, findService(x.service)?.name].filter(Boolean).join(' ')).includes(fold(q.trim())))
  const count = (id: 'all' | QuoteStatusLike) => id === 'all' ? db.quotes.length : db.quotes.filter(x => effectiveQuoteStatus(x, now) === id).length
  return <Page max={1280}>
    <PageHead title="Báo giá" sub={`${db.quotes.length} báo giá · ${count('sent')} đang chờ khách`} />
    <ListToolbar search={<input type="search" value={q} onChange={e => setQ(e.target.value)} aria-label="Tìm báo giá" placeholder="Tìm mã BG-…, khách, thương hiệu…" className="min-h-11 px-2.5 border border-line rounded-r text-[13px] w-full" />}
      filters={<div role="group" aria-label="Lọc trạng thái báo giá" className="flex gap-1 flex-wrap">{FILTERS.map(f => <Btn key={f.id} size="s" kind={filter === f.id ? 'primary' : 'plain'} aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>{f.label} · {count(f.id)}</Btn>)}</div>} />
    {rows.length === 0 ? <Empty text={db.quotes.length ? 'Không có báo giá khớp bộ lọc.' : 'Chưa có báo giá.'} hint="Báo giá xuất hiện khi khách yêu cầu hoặc Studio gửi báo giá trong hội thoại." /> : <div className="overflow-x-auto">
      <ResponsiveTable label="Báo giá">
        <thead role="rowgroup"><tr role="row" className="text-left text-xs text-ink-3 border-b border-line [&>th]:font-normal [&>th]:py-2 [&>th]:pr-3"><th scope="col">Mã</th><th scope="col">Khách</th><th scope="col">Dịch vụ</th><th scope="col">Trạng thái</th><th scope="col" className="text-right">Tổng</th><th scope="col" className="text-right">Cọc</th><th scope="col" className="text-right">Hiệu lực</th></tr></thead>
        <tbody role="rowgroup">{rows.map(x => {
          const s = effectiveQuoteStatus(x, now)
          return <tr role="row" key={x.code}>
            <TableCell label="Mã"><a href={adminQuoteHref(x.code)} onClick={e => e.stopPropagation()} className="font-mono font-medium text-accent">{x.code}</a></TableCell>
            <TableCell label="Khách">{customer(x.customer)?.name || 'Khách'}<span className="block text-xs text-ink-3">{secondaryName(customer(x.customer)?.name || 'Khách', x.brand)}</span></TableCell>
            <TableCell label="Dịch vụ">{vietnameseRole(x.packageSnapshot?.name ?? findService(x.service)?.name ?? x.service)}</TableCell>
            <TableCell label="Trạng thái"><StatusDot status={tone(s)}>{QUOTE_STATUS_LABEL[s]}</StatusDot>{x.orderCode && <span className="block text-xs text-ink-3">Đơn {x.orderCode}</span>}</TableCell>
            <TableCell label="Tổng" className="text-right tabular-nums">{vnd(x.price.total)}</TableCell>
            <TableCell label="Cọc" className="text-right tabular-nums">{vnd(x.price.depositAmount)}</TableCell>
            <TableCell label="Hiệu lực" className="text-right text-xs text-ink-3">{s === 'sent' ? left(x.expiresAt - now) : day(x.expiresAt)}</TableCell>
          </tr>
        })}</tbody>
      </ResponsiveTable>
    </div>}
  </Page>
}

function QuotePanel({ quote: x }: { quote: Quote }) {
  const { db, syncApp } = useStore()
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [canceling, setCanceling] = useState(false)
  const [reason, setReason] = useState('')
  const now = Date.now()
  const s = effectiveQuoteStatus(x, now)
  const c = db.customers.find(cu => cu.id === x.customer)
  const order = db.orders.find(o => o.code === x.orderCode || o.quoteCode === x.code)
  const svc = findService(x.service)
  const canChat = canStaff(db, 'conversations.manage')
  const canWork = canStaff(db, 'work.manage')
  const canFinance = canStaff(db, 'finance.manage')
  const depositOpen = (s === 'sent' && !order) || order?.status === 'awaiting_deposit'
  const resend = async () => {
    setBusy(true); setError(''); setNotice('')
    try {
      const r = await persistStaffMessage(x.customer, `Studio gửi lại báo giá ${x.code} (${vnd(x.price.total)}, cọc ${vnd(x.price.depositAmount)}). Bạn mở mục Báo giá để xem và chấp nhận nhé.`, x.code)
      if (!r.ok) setError(r.error); else setNotice('Đã gửi lại báo giá vào hội thoại của khách.')
    } catch (e) { setError(e instanceof Error ? e.message : 'Không gửi được.') } finally { setBusy(false) }
  }
  const cancel = async () => {
    setBusy(true); setError(''); setNotice('')
    try {
      const r = await cancelStaffQuote(x.code, reason)
      if (!r.ok) { setError(r.error); return }
      await syncApp(); setCanceling(false); setNotice('Đã hủy báo giá.')
    } catch (e) { setError(e instanceof Error ? e.message : 'Không hủy được.') } finally { setBusy(false) }
  }
  const facts: [string, ReactNode][] = [
    ['Mã báo giá', <span className="font-mono">{x.code}</span>],
    ['Trạng thái', <div className="grid gap-1"><span>{QUOTE_STATUS_LABEL[s]}</span>{' '}<span className="block text-xs text-ink-3">{QUOTE_STATUS_HINT[s]}</span></div>],
    ['Khách hàng', c ? <a className="text-accent" href={`#/admin/khach-hang/${encodeURIComponent(c.id)}/don-bao-gia`}>{c.name || c.email}</a> : 'Không rõ'],
    ['Hội thoại', <a className="text-accent" href={`#/admin/hop-thu/hoi-thoai/${encodeURIComponent(x.customer)}`}>Mở hội thoại với khách</a>],
    ['Tạo lúc', when(x.createdAt)],
    ['Hiệu lực', s === 'sent' ? `${left(x.expiresAt - now)} (đến ${when(x.expiresAt)})` : `Hết hạn ${when(x.expiresAt)}`],
    ['Tổng', vnd(x.price.total)],
    ['Cọc', `${vnd(x.price.depositAmount)} (${x.price.depositPct}%)`],
    ['Đơn hàng', order ? <a className="text-accent font-mono" href={`#/admin/viec/${order.code}`}>{order.code}</a> : 'Chưa tạo đơn (tạo khi khách chấp nhận và cọc)'],
    ['Lượt sửa miễn phí', String(x.includedRevisions)],
  ]
  return <DetailLayout title={`Báo giá ${x.code}`} back={() => navigate('/admin/viec/bao-gia')} status={<StatusDot status={tone(s)}>{QUOTE_STATUS_LABEL[s]}</StatusDot>}>
    <div className="grid grid-cols-[minmax(0,1fr)_320px] max-lg:grid-cols-1 gap-6">
      <div className="grid gap-5 content-start min-w-0">
        <section className="border border-line rounded-r2 p-4 grid gap-2"><h2 className="text-sm">Yêu cầu của khách</h2>
          <p className="text-xs text-ink-3">{vietnameseRole(x.packageSnapshot?.name ?? svc?.name ?? x.service)} · {x.brand}{x.rush ? ' · Giao gấp' : ''}</p>
          <BriefSummary form={x.briefFormSnapshot} answers={x.briefAnswers} fallback={x.style || '—'} />
          {x.briefAnswers && x.style && x.style !== 'Brief theo dịch vụ' && <p className="text-sm whitespace-pre-wrap break-words border-t border-line pt-2">{x.style}</p>}
        </section>
        <section className="border border-line rounded-r2 p-4 grid gap-3"><h2 className="text-sm">Hạng mục & giá</h2><QuoteLines price={x.price} /></section>
        {manualDepositEntries(order, db.payments).map(({ payment, event }) => <section key={payment.id} className="grid gap-2 border border-ok/30 bg-ok/5 rounded-r2 p-4 text-sm" aria-label="Cọc thủ công đã nhận">
          <h2 className="font-medium text-ok">Đã nhận cọc · {vnd(payment.amount)}</h2>
          <p className="font-mono break-all">{payment.ref}</p>
          <time>{when(payment.paidAt ?? payment.createdAt)}</time>
          <p className="whitespace-pre-wrap">{event?.text ?? 'Chưa có thông tin nhân sự xác nhận trong nhật ký đã tải.'}</p>
          <a className="text-accent underline" href={jobHref(order!.code, 'nhat-ky') + (event ? `?event=${encodeURIComponent(event.id)}` : '')}>Mở Nhật ký xác nhận cọc</a>
        </section>)}
        {x.rejectReason && <p className="text-[13px] text-ink-2">Lý do từ chối: {x.rejectReason}</p>}
      </div>
      <aside className="grid gap-4 content-start">
        <dl className="border border-line rounded-r2 divide-y divide-line text-[13px]">{facts.map(([k, v]) => <div key={k} className="grid grid-cols-[110px_minmax(0,1fr)] gap-2 px-3 py-2"><dt className="text-ink-3">{k}</dt><dd className="min-w-0 [overflow-wrap:anywhere]">{v}</dd></div>)}</dl>
        <section aria-label="Thao tác báo giá" className="border border-line rounded-r2 p-3 grid gap-2 [&_button]:!border-line [&_button]:min-h-11 [&_button]:whitespace-normal"><h2 className="text-sm">Thao tác</h2>
          {canChat && s === 'sent' && <Btn disabled={busy} onClick={() => void resend()}>Gửi lại vào hội thoại</Btn>}
          {canChat && canWork && <Btn disabled={busy} onClick={() => navigate(`/admin/hop-thu/hoi-thoai/${encodeURIComponent(x.customer)}`)}>Sửa: gửi báo giá mới trong hội thoại</Btn>}
          {canWork && s === 'sent' && !order && <Btn disabled={busy} onClick={() => { setReason(''); setCanceling(true) }}>Hủy báo giá</Btn>}
          {canFinance && depositOpen && <ManualDepositButton quoteCode={x.code} orderCode={order?.code} amount={Math.max(0, x.price.depositAmount - (order?.paid ?? 0))} onDone={code => navigate(`/admin/viec/${code}`)} />}
          {canFinance && depositOpen && <p className="text-xs text-ink-3">“Thủ công” chỉ dùng khi đã thực nhận tiền ngoài cổng thanh toán hoặc để kiểm thử; mọi xác nhận đều được ghi nhật ký.</p>}
          {!canChat && !canWork && !canFinance && <p className="text-xs text-ink-3">Bạn chỉ có quyền xem báo giá.</p>}
          {notice && <p role="status" className="text-xs text-ok">{notice}</p>}
          {error && <p role="alert" className="text-xs text-warn">{error}</p>}
        </section>
      </aside>
    </div>
    {canceling && <Modal title={`Hủy báo giá ${x.code}`} onClose={() => { if (!busy) setCanceling(false) }}>
      <p className="text-[13px] text-ink-2">Báo giá chuyển sang “Đã từ chối”, khách không thể chấp nhận nữa. Dữ liệu được giữ lại.</p>
      <label className="grid gap-1.5 text-[13px]"><span className="text-ink-3">Lý do hủy (bắt buộc)</span><textarea aria-label="Lý do hủy báo giá" value={reason} rows={3} maxLength={500} onChange={e => setReason(e.target.value)} className="px-2.5 py-2 border border-line rounded-r resize-none focus-visible:ring-2 focus-visible:ring-accent" /></label>
      {error && <p role="alert" className="text-xs text-warn">{error}</p>}
      <div className="flex gap-2 justify-end"><Btn disabled={busy} onClick={() => setCanceling(false)}>Đóng</Btn><Btn kind="primary" disabled={busy || reason.trim().length < 3} onClick={() => void cancel()}>{busy ? 'Đang hủy…' : 'Hủy báo giá'}</Btn></div>
    </Modal>}
  </DetailLayout>
}
