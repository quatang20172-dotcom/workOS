import FeedbackReport from './FeedbackReport'
import { useEffect, useState } from 'react'
import { handleDataRequest } from '@/workos/actions/dataRequests'
import { listPendingWork } from '@/workos/actions/pendingWork'
import type { PendingWorkKind, PendingWorkResult } from '@/workos/lib/pending-work'
import { Btn, DetailLayout, Empty, ListToolbar, Skeleton } from '../ui'

export const LOAD_TIMEOUT_MS = 12_000
export const RETRY_MS = 1_500
const labels: Record<PendingWorkKind, string> = { question: 'Câu hỏi', tool: 'Duyệt công cụ', review: 'Vòng duyệt', job: 'Cần can thiệp', 'data-request': 'Yêu cầu dữ liệu' }

export function usePendingWork() {
  const [data, setData] = useState<PendingWorkResult | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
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
        if (active) { setData(next); setError('') }
      } catch (e) {
        const timedOut = e instanceof Error && e.message === 'timeout'
        // A hung first request is usually the server or session warming up: retry quickly and keep the skeleton.
        if (active && timedOut && ++attempts <= 2) retry = setTimeout(() => void load(), RETRY_MS)
        else if (active) { attempts = 0; setData(null); setError(!timedOut && e instanceof Error ? e.message : 'Không tải được việc chờ.') }
      } finally { pending = false; if (timeout) clearTimeout(timeout) }
    }
    void load()
    const timer = setInterval(() => void load(), 30_000)
    const focus = () => void load()
    window.addEventListener('focus', focus)
    return () => { active = false; clearInterval(timer); if (retry) clearTimeout(retry); window.removeEventListener('focus', focus) }
  }, [revision])
  return { data, error, reload: () => setRevision(v => v + 1) }
}

export default function PendingWork({ customer = false, compact = false }: { customer?: boolean; compact?: boolean }) {
  const { data, error, reload } = usePendingWork()
  const [kind, setKind] = useState('')
  const [mine, setMine] = useState(false)
  const [selected, setSelected] = useState('')
  const items = (data?.items ?? []).filter(item => (!kind || kind === item.kind) && (!mine || item.responsible === data?.userId))
  const age = (since: string | null) => {
    if (!since) return 'Chưa có thời điểm'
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
  const current = items.find(item => item.id === selected) ?? items[0]
  return <section aria-label="Cần xử lý" className={`grid gap-3 min-w-0 ${compact ? 'border border-line rounded-r2 bg-white p-4 max-sm:p-3 max-sm:gap-2' : 'p-4 max-md:px-4 max-md:py-3 border-b border-line'}`}>
    <div className="flex flex-wrap items-center gap-2"><h2 className="text-sm flex-1">Cần xử lý{data ? ` (${data.items.length})` : ''}</h2>{compact ? <a href="#/admin/hop-thu/viec-cho" className="text-sm text-accent min-h-11 inline-flex items-center">Mở Việc chờ</a> : <Btn onClick={reload}>Làm mới</Btn>}</div>
    {!compact && <ListToolbar filters={<>
      <label className="flex items-center gap-2 text-sm">Loại<select className="border border-line rounded-r bg-background min-h-11 px-2 max-w-full" value={kind} onChange={e => setKind(e.target.value)}><option value="">Tất cả</option>{Object.entries(labels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      <label className="flex items-center gap-2 min-h-11 text-sm"><input type="checkbox" checked={mine} onChange={e => setMine(e.target.checked)} />Của tôi</label>
    </>} />}
    {error ? <p role="alert" className="text-sm text-warn">{error} <button type="button" className="underline min-h-11" onClick={reload}>Thử lại</button></p> : !data ? <Skeleton /> : !items.length ? <Empty text="Không có việc cần xử lý." cta={<a href="#/admin/viec" className="min-h-11 inline-flex items-center text-accent">Xem Sản xuất</a>} /> :
      <div className={compact ? 'min-w-0' : 'grid grid-cols-[minmax(240px,1fr)_minmax(0,2fr)] max-md:grid-cols-1 gap-5'}>
        <ul aria-label="Việc chờ" className="grid gap-2 content-start max-h-[32rem] overflow-y-auto">{(compact ? items.slice(0, 5) : items).map(item => <li key={item.id} className="border border-line rounded-r min-w-0 text-sm [overflow-wrap:anywhere]">
          {compact ? <a href={item.href} className="block p-3 min-h-11"><span className="text-ink-3">{labels[item.kind]} · </span>{item.title}</a> : <button type="button" aria-pressed={current?.id === item.id} onClick={() => setSelected(item.id)} className={`text-left w-full min-h-11 p-3 ${current?.id === item.id ? 'bg-hover' : ''}`}><span className="block text-xs text-ink-3">{labels[item.kind]}{item.overdue ? ' · Quá hạn' : ''}</span>{item.title}</button>}
        </li>)}</ul>
        {!compact && current && <DetailLayout compact title={current.title} status={labels[current.kind]}>
          <div className="grid gap-3 text-sm [overflow-wrap:anywhere]">
            <p>{current.orderCode ? `Đơn ${current.orderCode} · ` : ''}Khách: {current.customerLabel || current.customer || 'Chưa liên kết'}</p>
            <p>Phụ trách: {current.responsibleLabel}</p>
            <p>Chờ {age(current.waitingSince)}</p>
            <p className={current.overdue ? 'text-warn' : 'text-ink-3'}>{current.dueAt ? `${current.overdue ? 'Quá hạn' : 'Hạn'}: ${new Date(current.dueAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}` : 'Chưa đặt hạn'}</p>
            {current.id.startsWith('feedback:') && <FeedbackReport orderCode={current.orderCode} onResolved={reload} />}
            {current.kind === 'data-request' && <DataRequestControls id={current.id.slice('data-request:'.length)} onDone={reload} />}
            <a className="text-accent underline min-h-11 inline-flex items-center" href={current.href}>Mở xử lý</a>
          </div>
        </DetailLayout>}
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
