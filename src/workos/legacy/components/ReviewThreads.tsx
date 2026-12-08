import { uploadReviewFile } from '@/workos/rpc.functions'
import { getReviewReplyMediaUrl } from '@/workos/actions/review'
import { useReviewUnread } from './ReviewUnread'
import { markReviewThreadRead } from '@/workos/actions/review'
import { useEffect, useState } from 'react'
import { listReviewAgents, sendReviewToAgent, listReviewAgentReplies, approveReviewAgentReply, listReviewParticipants, persistReviewBatch, replyManagedReview, setManagedReviewStatus } from '@/workos/actions/review'
import { revisionAnnotations } from '@/workos/lib/proof-annotation'
import { useStore, type Order } from '../store'
import { ProofDiscussion, type DiscussionThread } from './ProofDiscussion'
import { OrderProofCanvas, ProofCanvas } from './ProofCanvas'
import { VideoProof } from './VideoProof'
import { PdfProof } from './PdfProof'
import { listOrderAssets } from '@/workos/actions/delivery'
import type { OrderAsset } from '@/workos/lib/order-delivery'

type LocalReply = { id: string; thread: number; text: string; from: string; t: number; base: number; pending: boolean }
/** A local reply is confirmed once the server thread has grown past its send-time length with the same author and text. */
export function confirmedReply(server: { from: string; text: string }[], local: Pick<LocalReply, 'text' | 'from' | 'base'>) {
  return server.length > local.base && server.slice(local.base).some(r => r.from === local.from && r.text === local.text)
}

export function ReviewThreads({ o, role, compact = false, readOnly = false }: { o: Order; role: 'client' | 'owner'; compact?: boolean; readOnly?: boolean }) {
  const { syncApp } = useStore()
  const unread = useReviewUnread()
  const [active, setActive] = useState<number | null>(null)
  const [asset, setAsset] = useState('all')
  const [participants, setParticipants] = useState<{ id: string; name: string }[]>([])
  const [agents, setAgents] = useState<{ id: string; name: string }[]>([])
  const [agent, setAgent] = useState('')
  const [aiReplies, setAiReplies] = useState<Awaited<ReturnType<typeof listReviewAgentReplies>>>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [files, setFiles] = useState<OrderAsset[]>([])
  const [seek, setSeek] = useState(0)
  // Replies shown before the server confirms them; each drops out once the refreshed order carries it.
  const [outbox, setOutbox] = useState<LocalReply[]>([])
  useEffect(() => {
    if (role !== 'owner' || readOnly) return
    let alive = true
    void Promise.all([listReviewAgents(o.code), listReviewAgentReplies(o.code)]).then(([options, replies]) => { if (alive) { setAgents(options); setAgent(options[0]?.id ?? ''); setAiReplies(replies) } }).catch(() => {})
    return () => { alive = false }
  }, [o.code, o.version, role, readOnly])
  const all = o.revisions.flatMap(revision => revision.annots.map(annot => ({ ...annot, version: revision.version, capture: revision.capture })))
  const assetKey = (a: typeof all[number]) => `${a.version}:${a.assetId ?? a.proof?.pageUrl ?? a.asset ?? 0}`
  const assets = [...new Map(all.map(a => [assetKey(a), `v${a.version} · ${a.assetLabel ?? 'Bản nháp'}`])).entries()]
  const threads = all.filter(a => asset === 'all' || assetKey(a) === asset)
  const selected = threads.find(a => a.id === active)
  const selectedFile = files.find(f => f.id === selected?.assetId)
  useEffect(() => { if (!all.length) return; let alive = true; void listOrderAssets(o.code).then(list => { if (alive) setFiles(list) }).catch(() => {}); return () => { alive = false } }, [o.code, o.version, all.length > 0])
  useEffect(() => { let alive = true; void listReviewParticipants(o.code).then(people => { if (alive) setParticipants(people) }).catch(() => {}); return () => { alive = false } }, [o.code])
  const refresh = async (action: Promise<{ ok: true } | { ok: false; error: string }>) => { const result = await action; if (!result.ok) throw new Error(result.error); await syncApp() }
  const sendReply = async (id: number, text: string, mentions?: string[], attachmentId?: string) => {
    const thread = all.find(a => a.id === id)
    const local: LocalReply = { id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, thread: id, text, from: role, t: Date.now(), base: thread?.replies?.length ?? 0, pending: true }
    setOutbox(list => [...list, local])
    try {
      const result = await (attachmentId ? replyManagedReview(o.code, id, text, mentions, attachmentId) : mentions?.length ? replyManagedReview(o.code, id, text, mentions) : replyManagedReview(o.code, id, text))
      if (!result.ok) throw new Error(result.error)
    } catch (cause) { setOutbox(list => list.filter(r => r.id !== local.id)); throw cause }
    setOutbox(list => list.map(r => r.id === local.id ? { ...r, pending: false } : r))
    // The order snapshot refresh no longer blocks the composer.
    void syncApp().catch(() => undefined)
  }
  const withOutbox = (t: { id: number; replies?: NonNullable<DiscussionThread['replies']> }): NonNullable<DiscussionThread['replies']> => {
    const server = t.replies ?? []
    const local = outbox.filter(r => r.thread === t.id && !confirmedReply(server, r))
    return local.length ? [...server, ...local.map(({ id, text, from, t: at, pending }) => ({ id, text, from, t: at, pending }))] : server
  }
  if (!all.length) return null
  const convert = async () => {
    setBusy(true); setError('')
    try {
      await refresh(persistReviewBatch({ order: { code: o.code, serviceCode: o.service, brand: o.brand, brief: o.style, total: o.price.total, includedRevisions: o.includedRevisions, dueAt: new Date(o.dueAt).toISOString(), version: o.version }, annotations: revisionAnnotations(threads.filter(a => a.version === o.version)) }))
    } catch (e) { setError(e instanceof Error ? e.message : 'Không gửi được yêu cầu. Bạn thử lại.') } finally { setBusy(false) }
  }
  return <section className={`grid gap-3 min-w-0 ${compact ? '' : 'scroll-mt-20'}`}>
    <label className="grid gap-1 text-sm">Bản nháp cần trao đổi<select value={asset} className="min-h-11 border border-line rounded-r px-3" onChange={e => { setAsset(e.target.value); setActive(null) }}><option value="all">Tất cả bản nháp</option>{assets.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
    {selected?.assetId && selected.kind === 'timecode' && <VideoProof key={selected.assetId} code={o.code} asset={{ id: selected.assetId, label: selected.assetLabel ?? 'Video' }} comments={threads.filter(a => a.assetId === selected.assetId)} active={active} seekRequest={seek} onSelect={setActive} showPins readOnly />}
    {selected?.assetId && selected.kind !== 'timecode' && selectedFile?.mimeType === 'application/pdf' && <PdfProof key={selected.assetId} code={o.code} pdf={selectedFile} pages={files.filter(f => f.pdfAsset === selectedFile.id).map(f => ({ id: f.id, page: f.page ?? 1 }))} marks={threads.filter(a => a.assetId === selected.assetId)} active={active} onSelect={setActive} readOnly />}
    {selected?.assetId && selected.kind !== 'timecode' && selectedFile?.mimeType !== 'application/pdf' && <OrderProofCanvas key={selected.assetId} code={o.code} assetId={selected.assetId} capture={selectedFile?.capture} label={selected.assetLabel ?? 'Bản nháp'} pins={threads.filter(a => a.assetId === selected.assetId)} active={active} onSelect={setActive} readOnly />}
    {selected?.proof?.pageUrl && !selected.assetId && <ProofCanvas website label="Website đang trao đổi" pins={threads.filter(a => Boolean(a.proof?.pageUrl))} active={active} onSelect={setActive} readOnly />}
    {!selected?.assetId && !selected?.proof?.pageUrl && selected?.capture && <ProofCanvas image={selected.capture} label="Ảnh chụp bản nháp" pins={threads.filter(a => a.capture === selected.capture)} active={active} onSelect={setActive} readOnly />}
    <ProofDiscussion onUpload={readOnly ? undefined : file => uploadReviewFile(file, { code: o.code })} onAttachment={(thread, id) => getReviewReplyMediaUrl(o.code, thread, id)} onRead={async (id, count) => { await markReviewThreadRead(o.code, id, count); window.dispatchEvent(new Event('review-read')) }} threads={threads.map(t => ({ ...t, unread: unread.find(r => r.code === o.code && r.thread === t.id)?.unread, replies: [...withOutbox(t), ...(role === 'owner' ? aiReplies.filter(r => r.thread === t.id).map(r => ({ id: `ai-${r.run}-${r.thread}`, from: 'ai', text: r.text, t: Date.parse(r.at) })) : [])] }))} active={active} onSelect={id => { setActive(id); setSeek(n => n + 1) }} participants={participants} busy={busy}
      onWorkflowStatus={readOnly || role !== 'owner' ? undefined : (id, status) => refresh(setManagedReviewStatus(o.code, id, status))}
      onReply={readOnly ? undefined : sendReply}
      onStatus={readOnly ? undefined : (id, status) => refresh(setManagedReviewStatus(o.code, id, status))}>
      {!readOnly && role === 'owner' && agents.length > 0 && <div className="grid gap-2">
        <label className="grid text-sm gap-1">Trợ lý xử lý<select className="min-h-11 border border-line rounded-r px-3" value={agent} onChange={e => setAgent(e.target.value)}>{agents.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
        <button type="button" className="min-h-11 border border-line rounded-r px-3 hover:bg-soft" disabled={busy || !agent} onClick={() => { setBusy(true); setError(''); void sendReviewToAgent(o.code, agent).then(() => listReviewAgentReplies(o.code)).then(setAiReplies).catch(e => setError(e instanceof Error ? e.message : 'Không chạy được AI. Bạn thử lại.')).finally(() => setBusy(false)) }}>{busy ? 'Đang xử lý…' : 'Gửi cho AI xử lý'}</button>
        <p className="text-xs text-ink-3">Phản hồi AI chỉ nhân sự xem. Người có quyền duyệt cần kiểm tra trước khi gửi cho khách hàng.</p>
        {aiReplies.filter(r => r.thread === active).map(r => <button key={r.run} type="button" disabled={busy} className="min-h-11 border border-line rounded-r px-3 hover:bg-soft" onClick={() => { setBusy(true); setError(''); void approveReviewAgentReply(o.code, r.thread, r.run).then(() => syncApp()).catch(e => setError(e instanceof Error ? e.message : 'Không duyệt được phản hồi.')).finally(() => setBusy(false)) }}>Duyệt phản hồi AI cho khách · #{threads.findIndex(t => t.id === r.thread) + 1}</button>)}
      </div>}
      {!readOnly && role === 'client'  && o.job === 'client_review' && threads.some(a => a.version === o.version) && <button type="button" disabled={busy} className="min-h-11 border border-line rounded-r px-3 hover:bg-soft" onClick={() => void convert()}>Gửi yêu cầu chỉnh sửa ({threads.filter(a => a.version === o.version).length} ghi chú)</button>}
    </ProofDiscussion>
    <p role="status" className="sr-only">{busy ? 'Đang xử lý trao đổi…' : ''}</p>
    {error && <p role="alert" className="text-sm text-warn">{error}</p>}
  </section>
}
