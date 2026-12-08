import { loadChunk } from '../lib/chunk-reload'
import { uploadReviewFile } from '@/workos/rpc.functions'
import { markPublicReviewThreadRead, getPublicReviewReplyMediaUrl } from '@/workos/actions/reviewLinks'
import { ProofDiscussion } from '../components/ProofDiscussion'
import type { ProofContext, ProofPreset } from '@/workos/lib/proof-annotation'
import { VideoProof } from '../components/VideoProof'
import { PdfProof } from '../components/PdfProof'
import { captureProofPage, uploadProofPageCapture } from '@/workos/actions/proofCapture'
import { readDataUrl } from '../lib/read-data-url'
import { updatePublicReviewThread } from '@/workos/actions/reviewLinks'
import { readReviewDraft, useReviewDraft } from '../lib/useReviewDraft'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { decidePublicReview, getPublicReview } from '@/workos/actions/reviewLinks'
import { formatTimecode } from '@/workos/lib/review-timecode'

const ProofCanvas = lazy(() => loadChunk(() => import('../components/ProofCanvas')).then(module => ({ default: module.ProofCanvas })))

type Review = Awaited<ReturnType<typeof getPublicReview>>
type Annotation = { kind?: 'pin' | 'region'; region?: { x?: number; y?: number; width: number; height: number }; proof?: ProofContext; assetId: string; text: string; x: number; y: number; timeSec?: number; endSec?: number; page?: number }
const control = 'min-h-11 min-w-0 w-full border border-line rounded-r px-3 py-2 enabled:hover:border-accent'
type PublicDraft = { name: string; note: string; text: string; annotations: Annotation[]; point: { x: number; y: number }; pendingRegion?: Annotation['region']; pendingProof?: ProofContext; assetId: string; time: number; page: number }
export default function PublicReview({ token }: { token: string }) {
  return <PublicReviewSession key={token} token={token} />
}
function PublicReviewSession({ token }: { token: string }) {
  // A signature suffix scopes tab-local drafts without retaining a usable bearer token.
  const draftKey = `ais-public-review-draft:${token.slice(-32)}`
  const [draft] = useState(() => readReviewDraft<PublicDraft>(draftKey))
  const [review, setReview] = useState<Review | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)
  const [name, setName] = useState(draft?.name ?? '')
  const [note, setNote] = useState(draft?.note ?? '')
  const [assetId, setAssetId] = useState(draft?.assetId ?? '')
  const [text, setText] = useState(draft?.text ?? '')
  const [point, setPoint] = useState(draft?.point ?? { x: 50, y: 50 })
  const [time, setTime] = useState(draft?.time ?? 0)
  const [page, setPage] = useState(draft?.page ?? 1)
  const [pendingRegion, setPendingRegion] = useState<Annotation['region']>(draft?.pendingRegion)
  const [pendingProof, setPendingProof] = useState<ProofContext | undefined>(draft?.pendingProof)
  const [active, setActive] = useState<number | null>(null)
  const [website, setWebsite] = useState(false)
  const [annotations, setAnnotations] = useState<Annotation[]>(draft?.annotations ?? [])
  const [refresh, setRefresh] = useState(0)
  const draftValue = useMemo(() => ({ name, note, text, annotations, point, pendingRegion, pendingProof, assetId, time, page }), [name, note, text, annotations, point, pendingRegion, pendingProof, assetId, time, page])
  const autosave = useReviewDraft(draftKey, draftValue)
  useEffect(() => {
    let alive = true
    setLoading(true); setReview(null); setError('')
    void getPublicReview(token).then(result => {
      if (!alive) return
      const choices = result.assets.filter(a => !a.pdfAsset); setReview(result); setAssetId(id => choices.some(a => a.id === id) ? id : choices[0]?.id ?? '')
    }).catch(e => { if (alive) setError(e instanceof Error ? e.message : 'Không tải được bản nháp.') }).finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [token, refresh])
  useEffect(() => {
    if (!review) return
    const timer = setTimeout(() => { setReview(null); setError('Link duyệt đã hết hạn. Vui lòng xin link mới.') }, Math.max(0, review.expiresAt - Date.now()))
    return () => clearTimeout(timer)
  }, [review])
  const asset = review?.assets.find(a => a.id === assetId)
  const selectable = (review?.assets ?? []).filter(a => !a.pdfAsset)
  const pending = (id: string) => annotations.flatMap((a, i) => a.assetId === id ? [{ ...a, id: -i - 1, region: a.region ? { x: a.x, y: a.y, width: a.region.width, height: a.region.height } : undefined }] : [])
  const threadsFor = (id: string) => (review?.threads ?? []).filter(t => t.assetId === id)
  const pick = (p: { x: number; y: number }, region: { x: number; y: number; width: number; height: number } | undefined, proof: ProofContext | undefined) => {
    setPoint({ x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 }); setPendingRegion(region ? { width: region.width, height: region.height } : undefined); setPendingProof(proof)
  }
  const showCapture = (created: Awaited<ReturnType<typeof captureProofPage>>) => {
    setReview(current => current ? { ...current, assets: [...current.assets, { id: created.id, label: created.label, mimeType: created.mimeType, url: created.url ?? '', capture: created.capture }] } : current)
    setWebsite(false); setAssetId(created.id); setPendingRegion(undefined); setPendingProof(undefined)
  }
  const capture = async (url: string, preset: ProofPreset) => showCapture(await captureProofPage({ scope: { token }, url, preset }))
  const uploadCapture = async (file: File, url: string, preset: ProofPreset) => showCapture(await uploadProofPageCapture({ scope: { token }, url, preset, upload: { name: file.name, type: file.type, dataUrl: await readDataUrl(file) } }))
  const captured = (review?.assets ?? []).filter(a => a.capture)
  function addComment() {
    if (!asset || !text.trim() || annotations.length >= 20) return
    setAnnotations(items => [...items, { assetId: asset.id, text: text.trim(), ...point, ...(pendingRegion ? { ...(asset.mimeType === 'video/mp4' ? {} : { kind: 'region' as const }), region: pendingRegion } : {}), ...(pendingProof ? { proof: pendingProof } : {}), ...(asset.mimeType === 'video/mp4' ? { timeSec: time } : {}), ...(asset.mimeType === 'application/pdf' ? { page } : {}) }]); setText(''); setPendingRegion(undefined); setPendingProof(undefined)
  }
  async function submit(decision: 'approved' | 'changes_requested') {
    if (busy || !name.trim()) return
    setBusy(true); setError('')
    try {
      await decidePublicReview({ token, name, note, annotations, decision })
      autosave.clear(); setDone(true); setReview(null); setAnnotations([]); setNote(''); setText('')
    } catch (e) {
      // Hide the preview on every server rejection, including expiration and revocation.
      setReview(null); setError(e instanceof Error ? e.message : 'Không gửi được quyết định.');
    } finally { setBusy(false) }
  }
  return <main className="max-w-xl md:max-w-3xl mx-auto p-4 grid gap-4 min-h-dvh content-start [overflow-wrap:anywhere]">
    <h1 className="text-xl">Duyệt bản nháp{review && ` · Bản ${review.version}`}</h1>
    {loading && <p role="status">Đang kiểm tra liên kết duyệt…</p>}
    {done && <p role="status">Đã gửi quyết định qua liên kết duyệt. Cảm ơn bạn!</p>}
    {error && <div className="grid gap-2"><p role="alert">{error}</p><button className={control} disabled={busy} onClick={() => setRefresh(n => n + 1)}>Kiểm tra lại liên kết</button></div>}
    {review && !done && <>
      <p role="status" className="text-xs text-ink-3">{autosave.status === 'saved' ? 'Đã lưu nháp · trong tab này' : autosave.status === 'error' ? 'Không lưu được nháp. Bạn giữ tab mở để gửi góp ý.' : 'Đang lưu nháp…'}</p>
      <p className="text-sm">Link cho phép người nhận xem và duyệt bản nháp. Tên người duyệt do bạn tự nhập và được lưu vào Nhật ký.</p>
      <label className="grid gap-1">Tên người duyệt<input name="reviewer" autoComplete="name" maxLength={100} value={name} onChange={e => setName(e.target.value)} className={control} required /></label>
      {!review.assets.length ? <p>Chưa có tệp xem trước.</p> : <>
        <label className="grid gap-1">Tệp xem trước<select value={assetId} onChange={e => { setAssetId(e.target.value); setTime(0); setPage(1); setPendingRegion(undefined); setPendingProof(undefined); setPoint({ x: 50, y: 50 }) }} className={control}>{selectable.map(a => <option key={a.id} value={a.id}>{a.mimeType === 'application/pdf' ? `PDF · ${a.label}` : a.mimeType === 'video/mp4' ? `Video · ${a.label}` : a.label}</option>)}</select></label>
        <button className={control} onClick={() => setRefresh(n => n + 1)}>Tải lại tệp xem trước</button>
        {asset && <>
          {asset.mimeType.startsWith('image/') && <button type="button" className={control} onClick={() => { setWebsite(v => !v); setPendingRegion(undefined); setPendingProof(undefined) }}>{website ? 'Quay lại góp ý trên tệp' : captured.length ? 'Website: chụp trang ở thiết bị khác' : 'Góp ý website / ảnh chụp'}</button>}
          <div className="relative">
            {website ? <Suspense fallback={<p role="status">Đang tải công cụ góp ý…</p>}><ProofCanvas key="website" website label="Website cần duyệt" initialUrl={captured.at(-1)?.capture?.pageUrl ?? ''} pins={[...(review.threads ?? []).filter(t => t.proof?.pageUrl && !t.proof.fullPage), ...pending(asset.id).filter(a => a.proof?.pageUrl)]} active={active} onSelect={setActive} onAdd={pick} onCapture={capture} onUploadCapture={uploadCapture} /></Suspense>
            : asset.mimeType.startsWith('image/') ? <Suspense fallback={<p role="status">Đang tải bản xem trước…</p>}><ProofCanvas key={asset.id} image={asset.url} capture={asset.capture} label={asset.label} pins={[...threadsFor(asset.id), ...pending(asset.id)]} active={active} onSelect={setActive} onAdd={pick} /></Suspense>
            : asset.mimeType === 'video/mp4' ? <VideoProof key={asset.id} code="" src={asset.url} asset={asset} comments={[...threadsFor(asset.id), ...pending(asset.id)]} active={active} onSelect={setActive} showPins
              onPin={(p, timeSec, region, proof) => { pick(p, region, proof?.shape ? proof : undefined); setTime(timeSec) }} />
            : asset.mimeType === 'application/pdf' ? <PdfProof key={asset.id} pdf={asset} page={page} onPage={setPage} pages={(review.assets ?? []).filter(a => a.pdfAsset === asset.id).map(a => ({ id: a.id, page: a.page ?? 1, url: a.url }))} marks={[...threadsFor(asset.id), ...pending(asset.id)]} active={active} onSelect={setActive}
              onAdd={(p, region, proof, n) => { pick(p, region, proof.shape ? proof : undefined); setPage(n) }} /> : null}
          </div>
          <p className="text-sm">Chạm ảnh, trang PDF hoặc video đang dừng để chọn vị trí (hoặc vẽ rồi bấm “Gắn nét vào trao đổi”); bạn cũng có thể nhập tọa độ bên dưới.</p>
          {(pendingRegion || pendingProof?.shape) && <p role="status" className="text-xs">Đã chọn {pendingProof?.shape ? 'nét vẽ' : 'vùng'} · viết góp ý rồi bấm Thêm góp ý.</p>}
          <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">{(['x', 'y'] as const).map(axis => <label key={axis} className="grid gap-1">{axis.toUpperCase()} (%)<input className={`${control} w-full`} type="number" min={0} max={100} value={point[axis]} onChange={e => setPoint(p => ({ ...p, [axis]: Math.max(0, Math.min(100, Number(e.target.value))) }))} /></label>)}</div>
          {asset.mimeType === 'video/mp4' && <label className="grid gap-1">Mốc video (giây) · {formatTimecode(time)}<input className={control} type="number" min={0} max={asset.durationSec} step={0.01} value={time} onChange={e => setTime(Number(e.target.value))} /></label>}
          {asset.mimeType === 'application/pdf' && <label className="grid gap-1">Trang PDF<input className={control} type="number" min={1} max={10000} value={page} onChange={e => setPage(Number(e.target.value))} /></label>}
          <label className="grid gap-1">Góp ý tại vị trí này<textarea className={control} rows={3} maxLength={1200} value={text} onChange={e => setText(e.target.value)} /></label>
          <button className={control} disabled={!text.trim() || busy || annotations.length >= 20} onClick={addComment}>Thêm góp ý vào bản gửi ({annotations.length}/20)</button>
        </>}
        <p role="status" className="sr-only">{annotations.length} góp ý trong bản gửi</p>
        <ol aria-label="Góp ý trong bản gửi" className="grid gap-2">{annotations.map((a, i) => <li key={i} className="border border-line p-2 rounded-r text-sm">{review.assets.find(f => f.id === a.assetId)?.label} · {a.timeSec === undefined ? `${Math.round(a.x)}%, ${Math.round(a.y)}%` : formatTimecode(a.timeSec)}{a.page && ` · trang ${a.page}`}{a.proof?.shape ? ` · ${({ arrow: 'mũi tên', pen: 'nét vẽ tay', text: 'chữ', highlight: 'tô sáng', rect: 'khung vẽ' } as Record<string, string>)[a.proof.shape.tool]}` : a.region ? ' · vùng' : ''}{a.proof?.fullPage ? ` · cách đầu trang ${a.proof.scrollY}px` : ''}: {a.text}<button className={`${control} block mt-2`} disabled={busy} onClick={() => setAnnotations(items => items.filter((_, index) => index !== i))}>Xóa góp ý {i + 1}</button></li>)}</ol>
      </>}
      <ProofDiscussion onRead={async (id, count) => { await markPublicReviewThreadRead(token, id, count); setReview(current => current ? { ...current, threads: current.threads.map(t => t.id === id ? { ...t, unread: Math.max(0, t.replies.length - count) } : t) } : current) }} onUpload={file => uploadReviewFile(file, { reviewToken: token })} onAttachment={(thread, id) => getPublicReviewReplyMediaUrl(token, thread, id)} participants={review.participants ?? []} threads={(review.threads ?? []).filter(t => !assetId || t.assetId === assetId)} active={active} onSelect={setActive} busy={busy}
        onReply={!name.trim() ? undefined : async (id, text, mentions, attachmentId) => { await updatePublicReviewThread({ token, name, id, text, mentions, attachmentId }); setRefresh(n => n + 1) }}
        onStatus={!name.trim() ? undefined : async (id, status) => { await updatePublicReviewThread({ token, name, id, status }); setRefresh(n => n + 1) }} />
      <label className="grid gap-1">Ghi chú chung<textarea className={control} rows={3} maxLength={1200} value={note} onChange={e => setNote(e.target.value)} /></label>
      <p className="text-sm">Góp ý được gửi cùng quyết định. Còn {Math.max(0, review.remainingRevisions)} lượt sửa.</p>
      {text.trim() && <p role="status">Hãy thêm góp ý đang nhập vào bản gửi hoặc xóa nội dung trước khi quyết định.</p>}
      <footer className="relative border-t border-line bg-white p-3 pb-[max(12px,env(safe-area-inset-bottom))] z-10"><div className="max-w-xl md:max-w-3xl mx-auto grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
        <button className={`${control} bg-accent text-white hover:bg-accent-ink`} disabled={busy || !name.trim() || !!text.trim()} onClick={() => void submit('approved')}>Duyệt</button>
        <button className={control} disabled={busy || !name.trim() || !!text.trim() || review.remainingRevisions <= 0} onClick={() => void submit('changes_requested')}>Yêu cầu sửa (1 lượt)</button>
        {busy && <p role="status" className="col-span-2">Đang gửi…</p>}
      </div></footer>
    </>}
  </main>
}
