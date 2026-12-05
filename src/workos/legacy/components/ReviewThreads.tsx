import { useEffect, useState } from 'react'
import { listReviewParticipants, persistReviewBatch, replyManagedReview, setManagedReviewStatus } from '@/workos/actions/review'
import { revisionAnnotations } from '@/workos/lib/proof-annotation'
import { useStore, type Order } from '../store'
import { ProofDiscussion } from './ProofDiscussion'
import { OrderProofCanvas, ProofCanvas } from './ProofCanvas'

export function ReviewThreads({ o, role, compact = false, readOnly = false }: { o: Order; role: 'client' | 'owner'; compact?: boolean; readOnly?: boolean }) {
  const { syncApp } = useStore()
  const [active, setActive] = useState<number | null>(null)
  const [asset, setAsset] = useState('all')
  const [participants, setParticipants] = useState<{ id: string; name: string }[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const all = o.revisions.flatMap(revision => revision.annots.map(annot => ({ ...annot, version: revision.version, capture: revision.capture })))
  const assetKey = (a: typeof all[number]) => `${a.version}:${a.assetId ?? a.proof?.pageUrl ?? a.asset ?? 0}`
  const assets = [...new Map(all.map(a => [assetKey(a), `v${a.version} · ${a.assetLabel ?? 'Bản nháp'}`])).entries()]
  const threads = all.filter(a => asset === 'all' || assetKey(a) === asset)
  const selected = threads.find(a => a.id === active)
  useEffect(() => { let alive = true; void listReviewParticipants(o.code).then(people => { if (alive) setParticipants(people) }).catch(() => {}); return () => { alive = false } }, [o.code])
  const refresh = async (action: Promise<{ ok: true } | { ok: false; error: string }>) => { const result = await action; if (!result.ok) throw new Error(result.error); await syncApp() }
  if (!all.length) return null
  const convert = async () => {
    setBusy(true); setError('')
    try {
      await refresh(persistReviewBatch({ order: { code: o.code, serviceCode: o.service, brand: o.brand, brief: o.style, total: o.price.total, includedRevisions: o.includedRevisions, dueAt: new Date(o.dueAt).toISOString(), version: o.version }, annotations: revisionAnnotations(threads.filter(a => a.version === o.version)) }))
    } catch (e) { setError(e instanceof Error ? e.message : 'Không gửi được yêu cầu. Bạn thử lại.') } finally { setBusy(false) }
  }
  return <section className={`grid gap-3 min-w-0 ${compact ? '' : 'scroll-mt-20'}`}>
    <label className="grid gap-1 text-sm">Bản nháp cần trao đổi<select value={asset} className="min-h-11 border border-line rounded-r px-3" onChange={e => { setAsset(e.target.value); setActive(null) }}><option value="all">Tất cả bản nháp</option>{assets.map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
    {selected?.assetId && selected.kind !== 'timecode' && <OrderProofCanvas key={selected.assetId} code={o.code} assetId={selected.assetId} label={selected.assetLabel ?? 'Bản nháp'} pins={threads.filter(a => a.assetId === selected.assetId)} active={active} onSelect={setActive} readOnly />}
    {selected?.proof?.pageUrl && <ProofCanvas website label="Website đang trao đổi" pins={threads.filter(a => Boolean(a.proof?.pageUrl))} active={active} onSelect={setActive} readOnly />}
    {!selected?.assetId && !selected?.proof?.pageUrl && selected?.capture && <ProofCanvas image={selected.capture} label="Ảnh chụp bản nháp" pins={threads.filter(a => a.capture === selected.capture)} active={active} onSelect={setActive} readOnly />}
    <ProofDiscussion threads={threads} active={active} onSelect={setActive} participants={participants} busy={busy}
      onWorkflowStatus={readOnly || role !== 'owner' ? undefined : (id, status) => refresh(setManagedReviewStatus(o.code, id, status))}
      onReply={readOnly ? undefined : (id, text) => refresh(replyManagedReview(o.code, id, text))}
      onStatus={readOnly ? undefined : (id, status) => refresh(setManagedReviewStatus(o.code, id, status))}>
      {!readOnly && role === 'client' && o.job === 'client_review' && threads.some(a => a.version === o.version) && <button type="button" disabled={busy} className="min-h-11 border border-line rounded-r px-3 hover:bg-soft" onClick={() => void convert()}>Gửi yêu cầu chỉnh sửa ({threads.filter(a => a.version === o.version).length} ghi chú)</button>}
    </ProofDiscussion>
    {error && <p role="alert" className="text-sm text-warn">{error}</p>}
  </section>
}
