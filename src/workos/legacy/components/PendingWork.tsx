import FeedbackReport from './FeedbackReport'
import { useEffect, useState } from 'react'
import { handleDataRequest } from '@/workos/actions/dataRequests'
import { listPendingWork } from '@/workos/actions/pendingWork'
import type { PendingWorkItem, PendingWorkKind, PendingWorkResult } from '@/workos/lib/pending-work'
import { Btn, Empty, EmptyState, ErrorState, FilterChips, Icon, ListToolbar, Skeleton, StatusBadge, buttonClass, controlClass, useLoadTimeout } from '../ui'
import { needsMe } from '../lib/attention'
import { PENDING_KIND_ACTION, PENDING_KIND_LABEL } from '../lib/today-queue'

export const LOAD_TIMEOUT_MS = 12_000
export const RETRY_MS = 1_500

// One shared poller for every screen that shows pending work (sidebar badge, Cần xử lý tabs, dashboard, bell),
// so they all read the same snapshot and agree on the counts, and the server gets one request per poll.
type PendingSnapshot = { data: PendingWorkResult | null; error: string }
let snapshot: PendingSnapshot = { data: null, error: '' }
const subscribers = new Set<(next: PendingSnapshot) => void>()
let stopPolling: (() => void) | null = null
let loadNow: (() => void) | null = null
const publish = (next: PendingSnapshot) => { snapshot = next; subscribers.forEach(fn => fn(next)) }

function startPolling() {
  let active = true
  let pending = false
  let retry: ReturnType<typeof setTimeout> | undefined
  let attempts = 0
  const load = async () => {
    if (pending) return
    pending = true
    let timeout: ReturnType<typeof setTimeout> | undefined
    try {
      // A request that never settles (cold server, session still restoring) used to leave "pending" set forever,
      // so every later poll was skipped and the card stayed on "Đang tải" until a manual refresh.
      const next = await Promise.race([
        listPendingWork(),
        new Promise<never>((_, reject) => { timeout = setTimeout(() => reject(new Error('timeout')), LOAD_TIMEOUT_MS) }),
      ])
      attempts = 0
      if (active) publish({ data: next, error: '' })
    } catch (e) {
      const timedOut = e instanceof Error && e.message === 'timeout'
      // A hung first request is usually the server or session warming up: retry quickly and keep the skeleton.
      if (active && timedOut && ++attempts <= 2) retry = setTimeout(() => void load(), RETRY_MS)
      else if (active) { attempts = 0; publish({ data: null, error: !timedOut && e instanceof Error ? e.message : 'Không tải được việc chờ.' }) }
    } finally { pending = false; if (timeout) clearTimeout(timeout) }
  }
  void load()
  const timer = setInterval(() => void load(), 30_000)
  const focus = () => void load()
  window.addEventListener('focus', focus)
  loadNow = () => { attempts = 0; void load() }
  stopPolling = () => {
    active = false; clearInterval(timer); if (retry) clearTimeout(retry); window.removeEventListener('focus', focus)
    stopPolling = null; loadNow = null; snapshot = { data: null, error: '' }
  }
}

export function usePendingWork() {
  const [state, setState] = useState(snapshot)
  useEffect(() => {
    subscribers.add(setState)
    if (!stopPolling) startPolling()
    else setState(snapshot)
    return () => { subscribers.delete(setState); if (!subscribers.size) stopPolling?.() }
  }, [])
  return { data: state.data, error: state.error, reload: () => { publish({ data: snapshot.data, error: '' }); loadNow?.() } }
}

type Scope = 'all' | 'mine' | 'overdue'
export default function PendingWork({ customer = false, compact = false }: { customer?: boolean; compact?: boolean }) {
  const { data, error, reload } = usePendingWork()
  const [kind, setKind] = useState('')
  const [scope, setScope] = useState<Scope>('all')
  const [selected, setSelected] = useState('')
  const [detailOpen, setDetailOpen] = useState(false)
  const timedOut = useLoadTimeout(!data && !error)
  const all = data?.items ?? []
  const inScope = (item: PendingWorkItem) => scope === 'all' || scope === 'mine' && needsMe(item, data?.userId) || scope === 'overdue' && item.overdue
  const items = all.filter(item => (!kind || kind === item.kind) && inScope(item))
  const age = (since: string | null) => {
    if (!since) return 'chưa rõ thời điểm'
    const minutes = Math.max(0, Math.floor((Date.now() - Date.parse(since)) / 60_000))
    return minutes >= 1440 ? `${Math.floor(minutes / 1440)} ngày` : minutes >= 60 ? `${Math.floor(minutes / 60)} giờ` : `${minutes} phút`
  }
  if (customer) {
    // Customer dashboard: the page subtitle and "Việc cần bạn làm" own the to-do count; this list only appears when the assistant is waiting on the customer.
    if (error || !data || !data.items.length) return null
    return <section aria-label="Trợ lý đang chờ bạn trả lời" className="grid gap-2 min-w-0">
      <h2 className="text-sm">Trợ lý đang chờ bạn trả lời</h2>
      <ul className="grid gap-2">{data.items.map(item => <li key={item.id} className="border border-line rounded-r p-3 grid gap-1 min-w-0 text-[13px] [overflow-wrap:anywhere]">
        <p>{item.title}{item.orderCode ? <span className="text-ink-3"> · Đơn {item.orderCode}</span> : null}</p>
        <a className="text-accent underline min-h-10 inline-flex items-center" href={item.href}>Mở</a>
      </li>)}</ul>
    </section>
  }
  if (compact) return <section aria-label="Cần xử lý" className="grid gap-3 min-w-0 border border-line rounded-r2 bg-white p-4 max-sm:p-3 max-sm:gap-2">
    <div className="flex flex-wrap items-center gap-2"><h2 className="text-sm flex-1">Cần xử lý{data ? ` (${data.items.length})` : ''}</h2><a href="#/admin/hop-thu/viec-cho" className="text-sm text-accent min-h-11 inline-flex items-center">Mở Việc chờ</a></div>
    {error || timedOut ? <ErrorState message={error || 'Không tải được việc chờ: máy chủ phản hồi quá lâu.'} onRetry={reload} /> : !data ? <Skeleton /> : !all.length ? <Empty text="Không có việc cần xử lý." cta={<a href="#/admin/viec" className="min-h-11 inline-flex items-center text-accent">Xem Sản xuất</a>} />
      : <ul aria-label="Việc chờ" className="grid gap-2 content-start">{all.slice(0, 5).map(item => <li key={item.id} className="border border-line rounded-r min-w-0 text-sm [overflow-wrap:anywhere]"><a href={item.href} className="block p-3 min-h-11"><span className="text-ink-3">{PENDING_KIND_LABEL[item.kind]} · </span>{item.title}</a></li>)}</ul>}
  </section>

  const current = items.find(item => item.id === selected) ?? items[0]
  const scopes = [
    { id: 'all' as const, label: 'Tất cả', count: all.length },
    { id: 'mine' as const, label: 'Cần bạn', count: all.filter(item => needsMe(item, data?.userId)).length },
    { id: 'overdue' as const, label: 'Quá hạn', count: all.filter(item => item.overdue).length },
  ]
  const kinds = (Object.keys(PENDING_KIND_LABEL) as PendingWorkKind[]).map(id => ({ id, label: PENDING_KIND_LABEL[id], count: all.filter(item => item.kind === id && inScope(item)).length }))
  const open = (id: string) => { setSelected(id); setDetailOpen(true) }
  return <section aria-label="Việc chờ" className="grid gap-3 min-w-0 p-4 max-md:px-3 max-md:py-3">
    <div className={detailOpen ? 'max-md:hidden' : ''}><ListToolbar filters={<div className="flex flex-wrap items-center gap-2 min-w-0">
      <FilterChips label="Phạm vi việc chờ" items={scopes} value={scope} onChange={setScope} />
      <label className="flex items-center gap-2 text-ui text-ink-3">Loại<select className={`${controlClass} !w-auto min-h-9 max-md:min-h-11`} value={kind} onChange={e => setKind(e.target.value)}><option value="">Tất cả loại</option>{kinds.map(k => <option key={k.id} value={k.id}>{k.label} ({k.count})</option>)}</select></label>
    </div>} actions={<Btn size="s" onClick={reload} aria-label="Làm mới" title="Làm mới"><Icon name="refresh" size={14} /><span className="max-sm:hidden">Làm mới</span></Btn>} /></div>
    {error || timedOut ? <ErrorState message={error || 'Không tải được việc chờ: máy chủ phản hồi quá lâu.'} onRetry={reload} />
      : !data ? <Skeleton />
      : !items.length ? <EmptyState title={all.length ? 'Không có việc khớp bộ lọc.' : 'Không còn việc chờ.'} hint={all.length ? 'Bạn thử bỏ bộ lọc phạm vi hoặc loại việc.' : 'Mọi câu hỏi, vòng duyệt và yêu cầu đã được xử lý.'} action={all.length ? <Btn size="s" onClick={() => { setScope('all'); setKind('') }}>Bỏ bộ lọc</Btn> : <a href="#/admin/viec/bang-viec" className="min-h-11 inline-flex items-center text-accent">Xem bảng việc</a>} />
      : <div className="grid grid-cols-[minmax(280px,360px)_minmax(0,1fr)] max-md:grid-cols-1 gap-4 md:h-[calc(100dvh-240px)] md:min-h-[420px]">
        <ul aria-label="Việc chờ" className={`grid gap-1.5 content-start overflow-y-auto min-h-0 pr-1 ${detailOpen ? 'max-md:hidden' : ''}`}>{items.map(item => {
          const on = current?.id === item.id
          return <li key={item.id} className="min-w-0"><button type="button" aria-pressed={on} onClick={() => open(item.id)} className={`text-left w-full min-h-11 p-3 rounded-r2 border grid gap-1 text-sm [overflow-wrap:anywhere] ${on ? 'border-accent bg-accent-soft' : 'border-line bg-white hover:bg-soft'}`}>
            <span className="flex flex-wrap items-center gap-1.5"><StatusBadge tone={item.overdue ? 'danger' : 'accent'} label={PENDING_KIND_LABEL[item.kind]} />{item.overdue && <span className="text-xs text-danger-ink">Quá hạn</span>}<span className="ml-auto text-xs text-ink-3">chờ {age(item.waitingSince)}</span></span>
            <span className="font-medium">{item.title}</span>
            <span className="text-xs text-ink-3">{[item.orderCode, item.customerLabel || item.customer, item.responsibleLabel && `Phụ trách: ${item.responsibleLabel}`].filter(Boolean).join(' · ')}</span>
          </button></li>
        })}</ul>
        {current && <article aria-label="Chi tiết việc chờ" className={`min-w-0 min-h-0 overflow-y-auto border border-line rounded-r2 bg-white p-5 max-md:p-4 grid gap-4 content-start ${detailOpen ? '' : 'max-md:hidden'}`}>
          <button type="button" onClick={() => setDetailOpen(false)} className="md:hidden inline-flex items-center gap-1 min-h-11 -mt-2 text-ui text-ink-3"><Icon name="back" size={14} />Danh sách việc chờ</button>
          <header className="grid gap-2">
            <div className="flex flex-wrap items-center gap-2"><StatusBadge tone="accent" label={PENDING_KIND_LABEL[current.kind]} />{current.overdue && <StatusBadge tone="danger" label="Quá hạn" />}</div>
            <h2 className="text-lg [overflow-wrap:anywhere]">{current.title}</h2>
          </header>
          <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-4 gap-y-2 text-ui [overflow-wrap:anywhere]">
            <dt className="text-ink-3">Đơn</dt><dd>{current.orderCode ? <a className="text-accent hover:underline font-mono" href={`#/admin/viec/${encodeURIComponent(current.orderCode)}`}>{current.orderCode}</a> : 'Chưa liên kết'}</dd>
            <dt className="text-ink-3">Khách</dt><dd>{current.customerLabel || current.customer || 'Chưa liên kết'}</dd>
            <dt className="text-ink-3">Phụ trách</dt><dd>{current.responsibleLabel || 'Chưa phân công'}</dd>
            <dt className="text-ink-3">Đã chờ</dt><dd>{age(current.waitingSince)}</dd>
            <dt className="text-ink-3">Hạn</dt><dd className={current.overdue ? 'text-danger-ink' : ''}>{current.dueAt ? `${current.overdue ? 'Quá hạn · ' : ''}${new Date(current.dueAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}` : 'Chưa đặt hạn'}</dd>
          </dl>
          <div className="flex flex-wrap gap-2"><a className={buttonClass('primary')} href={current.href}>{needsMe(current, data?.userId) ? PENDING_KIND_ACTION[current.kind] : 'Mở'}</a>{current.orderCode && <a className={buttonClass('secondary')} href={`#/admin/viec/${encodeURIComponent(current.orderCode)}`}>Xem đơn</a>}</div>
          {current.id.startsWith('feedback:') && <FeedbackReport orderCode={current.orderCode} onResolved={reload} />}
          {current.kind === 'data-request' && <DataRequestControls id={current.id.slice('data-request:'.length)} onDone={reload} />}
        </article>}
      </div>}
  </section>
}

function DataRequestControls({ id, onDone }: { id: string; onDone: () => void }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const submit = async (status: 'done' | 'rejected') => {
    setPending(true); setError('')
    try { await handleDataRequest({ id, status, note: reason }); onDone() }
    catch (e) { setError(e instanceof Error ? e.message : 'Chưa thể xử lý yêu cầu.') }
    finally { setPending(false) }
  }
  return <div className="grid gap-2">
    <p className="text-xs text-ink-3">Chỉ đánh dấu sau khi Studio đã xử lý dữ liệu theo quy định. Thao tác này không tự xóa tài khoản.</p>
    <label className="grid gap-1">Ghi chú / lý do từ chối<textarea value={reason} maxLength={2000} onChange={e => setReason(e.target.value)} className="border border-line rounded-r p-2" /></label>
    <div className="flex gap-2 flex-wrap"><Btn disabled={pending} onClick={() => void submit('done')}>Đánh dấu đã xử lý</Btn><Btn disabled={pending || !reason.trim()} onClick={() => void submit('rejected')}>Từ chối kèm lý do</Btn></div>
    {error && <p role="alert" className="text-xs text-warn">{error}</p>}
  </div>
}
