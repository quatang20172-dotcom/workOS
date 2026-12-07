import { useEffect, useRef, useState } from 'react'
import { getOrderAssetUrl, listOrderAssets } from '@/workos/actions/delivery'
import { formatTimecode, sortReviewTimecodes } from '@/workos/lib/review-timecode'
import { visibleAtTime, type ProofContext } from '@/workos/lib/proof-annotation'
import type { OrderAsset } from '@/workos/lib/order-delivery'
import type { Annot, Order } from '../store'
import { ProofCanvas, type ProofPin } from './ProofCanvas'

type Mark = { id: number; x: number; y: number; text: string; timeSec?: number; endSec?: number; region?: { x: number; y: number; width: number; height: number }; proof?: ProofContext }
const control = 'min-h-11 border border-line rounded-r px-3 hover:bg-soft'

export function VideoProof({ code, asset, src, comments, active, onSelect, onPin, showPins, seekRequest, readOnly = false }: {
  code: string; asset: Pick<OrderAsset, 'id' | 'label'>; src?: string; comments: Mark[]; active: number | null
  onSelect: (id: number) => void
  /** Called with a point (and optional region box / drawn shape) on the paused frame at the current second. */
  onPin?: (point: { x: number; y: number }, timeSec: number, region?: { x: number; y: number; width: number; height: number }, proof?: ProofContext) => void
  showPins: boolean; seekRequest?: number; readOnly?: boolean
}) {
  const video = useRef<HTMLVideoElement>(null)
  const [url, setUrl] = useState(src ?? '')
  const [refresh, setRefresh] = useState(0)
  const [error, setError] = useState('')
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [paused, setPaused] = useState(true)
  const [ready, setReady] = useState(false)
  const selected = comments.find(c => c.id === active)
  useEffect(() => {
    if (src) { setUrl(src); return }
    let alive = true
    setUrl(''); setError('')
    void getOrderAssetUrl({ code, asset: asset.id }).then(result => { if (alive) setUrl(result.url) })
      .catch(() => { if (alive) setError('Không tải được video. Hãy chọn lại tệp để thử lại.') })
    return () => { alive = false }
  }, [code, asset.id, refresh, src])
  const seek = (value: number) => {
    if (!video.current || !Number.isFinite(video.current.duration)) return
    video.current.pause()
    video.current.currentTime = Math.max(0, Math.min(video.current.duration, value))
    setTime(video.current.currentTime)
  }
  useEffect(() => {
    if (selected?.timeSec !== undefined) seek(selected.timeSec)
  }, [active, selected?.timeSec, seekRequest])
  const toggle = () => {
    const player = video.current
    if (!player) return
    if (player.paused) void player.play().catch(() => setError('Không phát được video. Hãy chọn lại tệp để thử lại.'))
    else player.pause()
  }
  const sorted = sortReviewTimecodes(comments)
  // Marks show only around their second (or their start–end range), like frame-accurate proofing tools.
  const shown: ProofPin[] = showPins ? sorted.filter(c => visibleAtTime(c, time)).map(c => ({ id: c.id, x: c.x, y: c.y, text: `${formatTimecode(c.timeSec ?? 0)} · ${c.text}`, region: c.region, proof: c.proof })) : []
  const canDraw = Boolean(onPin) && !readOnly && paused && ready
  return <section className="grid gap-3" aria-label="Góp ý video">
    {error && <div className="grid gap-2"><p role="alert" className="text-sm text-warn">{error}</p><button type="button" className="text-sm underline" onClick={() => setRefresh(n => n + 1)}>Tải lại video</button></div>}
    {!url && !error && <p role="status" className="text-sm text-ink-3">Đang tải video…</p>}
    {url && <>
      <div tabIndex={0} role="group" aria-label="Video: Space phát hoặc dừng, mũi tên tua một giây" className="relative w-full outline-offset-4"
        onKeyDown={e => {
          if (e.target !== e.currentTarget && e.target !== video.current) return
          if (e.code === 'Space') { e.preventDefault(); toggle() }
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); seek((video.current?.currentTime ?? 0) + (e.key === 'ArrowRight' ? 1 : -1)) }
        }}
        onClick={e => { if (!(e.target as HTMLElement).closest('button,input,select,textarea,summary,label') && video.current && !video.current.paused) video.current.pause() }}>
        <ProofCanvas label={asset.label} pins={shown} active={active} readOnly={readOnly || !onPin}
          onSelect={id => { const c = comments.find(x => x.id === id); if (c?.timeSec !== undefined) seek(c.timeSec); onSelect(id) }}
          drawEnabled={canDraw} disabledHint={paused ? 'Đang tải khung hình…' : 'Tạm dừng video (chạm vào video hoặc bấm Tạm dừng) để ghim hoặc vẽ lên khung hình.'}
          onAdd={(p, region, proof) => { const t = video.current?.currentTime ?? time; onPin?.(p, Math.round(t * 100) / 100, region, proof) }}
          media={<video ref={video} src={url} preload="metadata" playsInline className="block w-full h-auto bg-black" aria-label={asset.label}
            onLoadedMetadata={e => { setDuration(e.currentTarget.duration); setReady(true); if (selected?.timeSec !== undefined) seek(selected.timeSec) }}
            onTimeUpdate={e => setTime(e.currentTarget.currentTime)} onSeeked={e => setTime(e.currentTarget.currentTime)} onPlay={() => setPaused(false)} onPause={() => setPaused(true)}
            onError={() => setError('Video không phát được hoặc liên kết đã hết hạn. Hãy chọn lại tệp.')} />} />
      </div>
      <div className="flex gap-3 items-center flex-wrap">
        <button type="button" onClick={toggle} className={control}>{paused ? 'Phát' : 'Tạm dừng'}</button>
        <button type="button" onClick={() => seek((video.current?.currentTime ?? 0) - 1 / 25)} className={control} aria-label="Lùi 1 khung hình">−1 khung</button>
        <button type="button" onClick={() => seek((video.current?.currentTime ?? 0) + 1 / 25)} className={control} aria-label="Tới 1 khung hình">+1 khung</button>
        <span className="text-xs font-mono">{formatTimecode(time)} / {formatTimecode(Number.isFinite(duration) ? duration : 0)}</span>
      </div>
      <div className="relative pb-6">
        <input aria-label="Tua video" type="range" min={0} max={Number.isFinite(duration) ? duration : 0} step={0.01} value={time} onChange={e => seek(Number(e.target.value))} className="w-full" />
        {duration > 0 && Number.isFinite(duration) && sorted.map(c => c.timeSec !== undefined && <button key={c.id} type="button" aria-label={`Tua tới góp ý ${formatTimecode(c.timeSec)}`} title={`${formatTimecode(c.timeSec)} · ${c.text}`} onClick={() => { seek(c.timeSec!); onSelect(c.id) }} className={`absolute bottom-0 size-5 rounded-full border-2 border-white -translate-x-1/2 ${active === c.id ? 'bg-ink' : 'bg-accent'}`} style={{ left: `${Math.min(100, c.timeSec / duration * 100)}%` }} />)}
      </div>
      <p className="text-xs text-ink-3">{onPin && !readOnly ? 'Tạm dừng rồi ghim, khoanh vùng hoặc vẽ lên khung hình; nét vẽ chỉ hiện quanh giây đó. ' : ''}Space: phát/dừng · ←/→: tua 1 giây.</p>
    </>}
  </section>
}


export function SavedVideoProof({ o }: { o: Order }) {
  const [files, setFiles] = useState<OrderAsset[]>([])
  const [assetId, setAssetId] = useState('')
  const [active, setActive] = useState<number | null>(null)
  const [seekRequest, setSeekRequest] = useState(0)
  const [error, setError] = useState('')
  const comments = sortReviewTimecodes(o.revisions.flatMap(r => r.annots).filter((a: Annot) => a.kind === 'timecode'))
  useEffect(() => {
    let alive = true
    if (!comments.length) return
    void listOrderAssets(o.code).then(result => {
      if (!alive) return
      const videos = result.filter(f => f.kind === 'preview' && f.mimeType === 'video/mp4')
      setFiles(videos)
      setAssetId(comments.find(c => videos.some(v => v.id === c.assetId))?.assetId ?? '')
    }).catch(() => { if (alive) setError('Không tải được video đã góp ý. Hãy tải lại trang.') })
    return () => { alive = false }
  }, [o.code, o.version, o.revisions])
  if (!comments.length) return null
  const asset = files.find(f => f.id === assetId)
  return <section className="grid gap-3 border border-line rounded-r2 p-4" aria-label="Góp ý video đã gửi">
    <h3 className="text-sm">Góp ý video đã gửi</h3>
    {error && <p role="alert" className="text-sm text-warn">{error}</p>}
    {asset && <VideoProof key={asset.id} code={o.code} asset={asset} comments={comments.filter(c => c.assetId === asset.id)} active={active} seekRequest={seekRequest} onSelect={setActive} showPins readOnly />}
    <ol className="grid gap-2">{comments.map(c => <li key={c.id}><button type="button" className="text-left text-sm underline min-h-11" onClick={() => { setAssetId(c.assetId ?? ''); setActive(c.id); setSeekRequest(n => n + 1) }}>{formatTimecode(c.timeSec ?? 0)} · {c.assetLabel} · {c.text}</button></li>)}</ol>
  </section>
}
