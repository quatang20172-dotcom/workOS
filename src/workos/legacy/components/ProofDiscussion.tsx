import { ReplyAttachment } from './ReplyAttachment'
import type { ReviewAttachment } from '@/workos/lib/review-attachment'
import { DiscussionSurface } from './DiscussionSurface'
import { useEffect, useId, useRef, useState } from 'react'
import { formatTimecode } from '@/workos/lib/review-timecode'
import { matchesThreadFilter, type ProofContext } from '@/workos/lib/proof-annotation'
export type DiscussionThread = {
  id: number; unread?: number; text: string; status?: string; assetLabel?: string; proof?: ProofContext; timeSec?: number; page?: number
  replies?: { id: string; text: string; from: string; t: number; attachment?: ReviewAttachment; /** Optimistic reply still being saved. */ pending?: boolean }[]
}
const control = 'min-h-11 min-w-11 rounded-r border border-line px-3 hover:bg-soft focus-visible:ring-2 focus-visible:ring-accent'
export function ProofDiscussion({ threads, active, onSelect, onReply, onStatus, participants = [], busy = false, children, onWorkflowStatus, onRead, onUpload, onAttachment }: {
  threads: DiscussionThread[]; active?: number | null; onSelect: (id: number) => void
  onReply?: (id: number, text: string, mentions?: string[], attachmentId?: string) => Promise<void>; onStatus?: (id: number, status: 'open' | 'resolved') => Promise<void>
  onUpload?: (file: File) => Promise<ReviewAttachment>
  onAttachment?: (thread: number, id: string) => Promise<{ url: string; size?: number }>
  onRead?: (id: number, count: number) => Promise<void>
  onWorkflowStatus?: (id: number, status: 'open' | 'in_progress' | 'fixed' | 'confirming' | 'resolved') => Promise<void>
  participants?: { id: string; name: string }[]; busy?: boolean; children?: React.ReactNode
}) {
  const panelId = useId()
  const [attachment, setAttachment] = useState<ReviewAttachment | null>(null)
  const [surfaceVisible, setSurfaceVisible] = useState(false)
  const readAction = useRef(onRead)
  readAction.current = onRead
  const lastRead = useRef('')
  const [readRetry, setReadRetry] = useState(0)
  const [filter, setFilter] = useState<'all' | 'open' | 'resolved'>('all')
  const [reply, setReply] = useState('')
  const [mentioned, setMentioned] = useState<string[]>([])
  const [mention, setMention] = useState('')
  const [error, setError] = useState('')
  const [readError, setReadError] = useState('')
  const [saving, setSaving] = useState(false)
  const [open, setOpen] = useState(true)
  const seen = useRef(new Map(threads.map(t => [t.id, t.replies?.length ?? 0])))
  const [seenVersion, setSeenVersion] = useState(0)
  const unread = threads.reduce((n, t) => n + (t.unread ?? Math.max(0, (t.replies?.length ?? 0) - (seen.current.get(t.id) ?? 0))), 0)
  const selected = threads.find(t => t.id === active)
  const visible = threads.filter(t => matchesThreadFilter(t.status, filter))
  useEffect(() => { setReply(''); setAttachment(null); setMentioned([]); setError(''); setReadError(''); if (active != null) { setOpen(true); setFilter('all') } }, [active])
  const displayed = (selected?.replies ?? []).filter(r => r.from !== 'ai').length
  useEffect(() => {
    if (!selected || !matchesThreadFilter(selected.status, filter) || !open || !surfaceVisible) return
    const marker = `${selected.id}:${displayed}`
    if (lastRead.current === marker) return
    lastRead.current = marker
    seen.current.set(selected.id, selected.replies?.length ?? 0); setSeenVersion(n => n + 1)
    let current = true
    void readAction.current?.(selected.id, displayed).then(() => { if (current) setReadError('') }).catch(e => {
      if (!current) return
      lastRead.current = ''
      setReadError(e instanceof Error ? e.message : 'Không lưu được trạng thái đã đọc.')
    })
    return () => { current = false; if (lastRead.current === marker) lastRead.current = '' }
  }, [active, displayed, open, surfaceVisible, readRetry, filter])
  function selectThread(t: DiscussionThread) { onSelect(t.id); setReadRetry(n => n + 1) }
  async function perform(action: () => Promise<void>) {
    setSaving(true); setError('')
    try { await action() } catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được. Bạn thử lại.') } finally { setSaving(false) }
  }
  return <DiscussionSurface revealKey={active} onVisibilityChange={setSurfaceVisible}><section className="min-w-0 border border-line rounded-r2 bg-white" aria-label="Trao đổi">
    <button type="button" className={`${control} w-full flex items-center justify-between border-0`} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(v => !v)}><span>Trao đổi · {threads.length} ghi chú</span><span aria-hidden="true">{unread > 0 ? `${unread} trả lời chưa đọc ` : ''}{open ? '▾' : '▴'}</span></button>
    <p role="status" className="sr-only">{unread > 0 ? `${unread} trả lời chưa đọc` : ''}</p>
    <div id={panelId} hidden={!open}>{open && <div className="grid gap-3 p-3 max-md:max-h-[65dvh] max-md:overflow-auto max-md:overscroll-contain">
      <div role="group" aria-label="Lọc trao đổi" className="flex flex-wrap gap-2">{(['all', 'open', 'resolved'] as const).map(f => <button type="button" key={f} className={control} aria-pressed={filter === f} onClick={() => setFilter(f)}>{{ all: 'Tất cả', open: 'Đang mở', resolved: 'Đã xử lý' }[f]}</button>)}</div>
      {!visible.length && <p className="text-sm text-ink-3">Chưa có ghi chú trong bộ lọc này.</p>}
      <ol className="grid gap-2">{visible.map(t => <li key={t.id} className={`border rounded-r p-3 grid gap-2 break-words ${t.id === active ? 'border-accent' : 'border-line'}`}>
        <button type="button" className={`${control} text-left flex flex-wrap gap-2 items-center`} onClick={() => void selectThread(t)} aria-pressed={active === t.id}>#{threads.indexOf(t) + 1}{t.unread ? ` · ${t.unread} chưa đọc` : ''} · {t.assetLabel ?? 'Bản nháp'}{t.timeSec !== undefined ? ` · ${formatTimecode(t.timeSec)}` : ''}{t.page && !t.assetLabel?.includes('trang') ? ` · trang ${t.page}` : ''}{t.proof?.shape ? ' · nét vẽ' : ''} <span className="ml-auto text-xs">{({ open: 'Mới', in_progress: 'Đang xử lý', fixed: 'Đã sửa', confirming: 'Chờ xác nhận', resolved: 'Đã xử lý' } as Record<string, string>)[t.status ?? 'open']}</span></button>
        <p className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{t.text}</p>
        {t.proof?.pageUrl && <p className="text-xs break-all">{t.proof.pageUrl} · {t.proof.preset} · {t.proof.fullPage ? `cách đầu trang ${t.proof.scrollY}px` : `cuộn ${t.proof.scrollY}px`}</p>}
        {t.proof?.attachment && <a href={t.proof.attachment} target="_blank" rel="noreferrer" className={control}>Xem ảnh đính kèm</a>}
        <ol aria-live="polite" aria-relevant="additions text" className="grid gap-2 pl-3 border-l border-line">{t.replies?.map(r => <li key={r.id} className="text-sm whitespace-pre-wrap [overflow-wrap:anywhere]"><b>{r.from === 'ai' ? 'AI · Chỉ nhân sự xem' : r.from === 'owner' ? 'Studio' : 'Bạn / người duyệt'}</b>{r.pending && <span className="text-xs text-ink-3"> · Đang gửi…</span>}<p>{r.text}</p>{r.attachment && onAttachment && <ReplyAttachment attachment={r.attachment} load={() => onAttachment(t.id, r.attachment!.id)} />}</li>)}</ol>
        {onWorkflowStatus && <label className="grid gap-1 text-sm">Trạng thái<select className={control} disabled={saving || busy} value={t.status ?? 'open'} onChange={e => { const status = e.target.value as 'open' | 'in_progress' | 'fixed' | 'confirming' | 'resolved'; void perform(() => onWorkflowStatus(t.id, status)) }}>{Object.entries({ open: 'Mới', in_progress: 'Đang xử lý', fixed: 'Đã sửa', confirming: 'Chờ xác nhận', resolved: 'Đã xử lý' }).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>}
        {onStatus && <button type="button" className={control} disabled={saving || busy} onClick={() => void perform(() => onStatus(t.id, t.status === 'resolved' ? 'open' : 'resolved'))}>{t.status === 'resolved' ? 'Mở lại' : 'Đã xử lý'}</button>}
      </li>)}</ol>
      {selected && onReply && <form className="sticky bottom-0 bg-white border-t border-line pt-3 pb-[max(12px,env(safe-area-inset-bottom))] grid gap-2" onSubmit={e => {
        e.preventDefault(); if (!reply.trim()) return
        // Clear the composer at once (the reply shows optimistically in the thread); restore it if the send fails.
        const draft = { reply, attachment, mentioned }
        setReply(''); setAttachment(null); setMentioned([])
        void perform(async () => {
          try { if (draft.attachment) await onReply(selected.id, draft.reply.trim(), draft.mentioned, draft.attachment.id); else if (draft.mentioned.length) await onReply(selected.id, draft.reply.trim(), draft.mentioned); else await onReply(selected.id, draft.reply.trim()) }
          catch (cause) { setReply(r => r || draft.reply); setAttachment(a => a ?? draft.attachment); setMentioned(m => m.length ? m : draft.mentioned); throw cause }
        })
      }}>
        <label className="grid gap-1 text-sm">Trả lời ghi chú #{threads.indexOf(selected) + 1}<textarea name="proof-reply" rows={3} maxLength={1200} value={reply} onChange={e => setReply(e.target.value)} className={`${control} py-2 resize-y`} /></label>
        {participants.length > 0 && <label className="grid gap-1 text-xs">Nhắc nhân sự<select className={control} value={mention} onChange={e => { const person = participants.find(p => p.id === e.target.value); if (person) { setReply(v => `${v}${v ? ' ' : ''}@${person.name} `); setMentioned(v => [...new Set([...v, person.id])]) }; setMention('') }}><option value="">Chọn người để @nhắc…</option>{participants.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
        {onUpload && <label className="grid gap-1 text-xs">Đính kèm ảnh hoặc PDF (tối đa 5 MB)<input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" disabled={saving || busy} onChange={e => { const file = e.target.files?.[0]; if (file) void perform(async () => setAttachment(await onUpload(file))); e.target.value = '' }} /></label>}
        {attachment && <button type="button" className={control} onClick={() => setAttachment(null)}>Bỏ tệp: {attachment.name}</button>}
        <button type="submit" className={control} disabled={saving || busy || !reply.trim()}>{saving ? 'Đang gửi…' : 'Gửi trả lời'}</button>
      </form>}
      {children}{error && <p role="alert" className="text-sm text-warn">{error}</p>}{readError && <div role="alert" className="text-sm text-warn">{readError}<button type="button" className={control} onClick={() => { setReadError(''); setReadRetry(n => n + 1) }}>Thử lại trạng thái đã đọc</button></div>}
    </div>}</div>
  </section></DiscussionSurface>
}
