import { useEffect, useState } from 'react'
import { listPendingWork } from '@/workos/actions/pendingWork'
import type { PendingWorkKind, PendingWorkResult } from '@/workos/lib/pending-work'
import { Btn } from '../ui'

const labels: Record<PendingWorkKind, string> = { question: 'Câu hỏi', tool: 'Duyệt công cụ', review: 'Vòng duyệt', job: 'Cần can thiệp' }

export function usePendingWork() {
  const [data, setData] = useState<PendingWorkResult | null>(null)
  const [error, setError] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    let pending = false
    const load = async () => {
      if (pending) return
      pending = true
      try {
        const next = await listPendingWork()
        if (active) { setData(next); setError('') }
      } catch (e) {
        if (active) { setData(null); setError(e instanceof Error ? e.message : 'Không tải được việc chờ.') }
      } finally { pending = false }
    }
    void load()
    const timer = setInterval(() => void load(), 30_000)
    const focus = () => void load()
    window.addEventListener('focus', focus)
    return () => { active = false; clearInterval(timer); window.removeEventListener('focus', focus) }
  }, [revision])
  return { data, error, reload: () => setRevision(v => v + 1) }
}

export default function PendingWork({ customer = false }: { customer?: boolean }) {
  const { data, error, reload } = usePendingWork()
  const [kind, setKind] = useState('')
  const [mine, setMine] = useState(false)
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
  return <section aria-label="Cần bạn xử lý" className="grid gap-3 p-4 border-b border-line min-w-0">
    <div className="flex flex-wrap items-center gap-2"><h2 className="text-sm flex-1">Cần bạn xử lý{data ? ` (${data.items.length})` : ''}</h2><Btn size="s" onClick={reload}>Làm mới</Btn></div>
    <div className="flex flex-wrap gap-3 items-center text-[13px]">
      <label className="flex items-center gap-2">Loại<select className="border border-line rounded-r bg-background h-10 px-2 max-w-full" value={kind} onChange={e => setKind(e.target.value)}><option value="">Tất cả</option>{Object.entries(labels).map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
      <label className="flex items-center gap-2 min-h-10"><input type="checkbox" checked={mine} onChange={e => setMine(e.target.checked)} />Của tôi</label>
    </div>
    {error ? <p role="alert" className="text-xs text-warn">{error} <button type="button" className="underline min-h-10" onClick={reload}>Thử lại</button></p> : !data ? <p role="status" className="text-xs">Đang tải…</p> : !items.length ? <p className="text-xs text-ink-3">Không có việc cần xử lý.</p> :
      <ul className="grid gap-2 max-h-96 overflow-y-auto">{items.map(item => <li key={item.id} className="border border-line rounded-r p-3 grid gap-2 min-w-0 text-[13px] [overflow-wrap:anywhere]">
        <p><span className="text-ink-3">{labels[item.kind]} · </span>{item.title}</p>
        <p className="text-xs">{item.orderCode ? `Đơn ${item.orderCode} · ` : ''}Khách: {item.customerLabel || item.customer || 'Chưa liên kết'} · Phụ trách: {item.responsibleLabel}</p>
        <p className={`text-xs ${item.overdue ? 'text-warn' : 'text-ink-3'}`}>Chờ {age(item.waitingSince)} · {item.dueAt ? `${item.overdue ? 'Quá hạn' : 'Hạn'}: ${new Date(item.dueAt).toLocaleString('vi-VN')}` : 'Chưa đặt hạn'}</p>
        <a className="text-accent underline min-h-10 inline-flex items-center" href={item.href} aria-label={`Mở xử lý: ${item.title}${item.orderCode ? ` · ${item.orderCode}` : ''}`}>Mở xử lý</a>
      </li>)}</ul>}
  </section>
}
