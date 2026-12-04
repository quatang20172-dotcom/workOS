import { useEffect, useRef, useState } from 'react'
import { getOrderAssetUrl, listOrderAssets } from '@/workos/actions/delivery'
import { formatTimecode, sortReviewTimecodes } from '@/workos/lib/review-timecode'
import type { OrderAsset } from '@/workos/lib/order-delivery'
import type { Annot, Order } from '../store'

export function VideoProof({ code, asset, comments, active, onSelect, onPin, showPins, seekRequest }: {
  code: string; asset: OrderAsset; comments: Annot[]; active: number | null
  onSelect: (id: number) => void
  onPin?: (point: { x: number; y: number }, timeSec: number) => void
  showPins: boolean; seekRequest?: number
}) {
  const video = useRef<HTMLVideoElement>(null)
  const [url, setUrl] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [error, setError] = useState('')
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [paused, setPaused] = useState(true)
  const selected = comments.find(c => c.id === active)
  useEffect(() => {
    let alive = true
    setUrl(''); setError('')
    void getOrderAssetUrl({ code, asset: asset.id }).then(result => { if (alive) setUrl(result.url) })
      .catch(() => { if (alive) setError('Không tải được video. Hãy chọn lại tệp để thử lại.') })
    return () => { alive = false }
  }, [code, asset.id, refresh])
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
        onClick={e => {
          if (!onPin || (e.target as HTMLElement).closest('button') || !video.current?.paused || video.current.readyState < 1) return
          const rect = e.currentTarget.getBoundingClientRect()
          onPin({ x: Math.max(0, Math.min(100, (e.clientX - rect.left) / rect.width * 100)), y: Math.max(0, Math.min(100, (e.clientY - rect.top) / rect.height * 100)) }, video.current.currentTime)
        }}>
        <video ref={video} src={url} preload="metadata" playsInline className="block w-full h-auto" aria-label={asset.label}
          onLoadedMetadata={e => { setDuration(e.currentTarget.duration); if (selected?.timeSec !== undefined) seek(selected.timeSec) }}
          onTimeUpdate={e => setTime(e.currentTarget.currentTime)} onPlay={() => setPaused(false)} onPause={() => setPaused(true)}
          onError={() => setError('Video không phát được hoặc liên kết đã hết hạn. Hãy chọn lại tệp.')} />
        {showPins && sorted.filter(c => c.timeSec !== undefined && time >= c.timeSec && time <= (c.endSec ?? c.timeSec + 0.5)).map(c => <button key={c.id} type="button" aria-label={`Góp ý lúc ${formatTimecode(c.timeSec!)}`} onClick={e => { e.stopPropagation(); seek(c.timeSec!); onSelect(c.id) }} style={{ left: `${c.x}%`, top: `${c.y}%` }} className="absolute -translate-x-1/2 -translate-y-1/2 size-7 rounded-full bg-accent text-white border-2 border-white">{sorted.indexOf(c) + 1}</button>)}
      </div>
      <div className="flex gap-3 items-center">
        <button type="button" onClick={toggle} className="border border-line rounded-r px-3 py-2">{paused ? 'Phát' : 'Tạm dừng'}</button>
        <span className="text-xs font-mono">{formatTimecode(time)} / {formatTimecode(Number.isFinite(duration) ? duration : 0)}</span>
      </div>
      <div className="relative pb-6">
        <input aria-label="Tua video" type="range" min={0} max={Number.isFinite(duration) ? duration : 0} step={0.01} value={time} onChange={e => seek(Number(e.target.value))} className="w-full" />
        {duration > 0 && Number.isFinite(duration) && sorted.map(c => c.timeSec !== undefined && <button key={c.id} type="button" aria-label={`Tua tới góp ý ${formatTimecode(c.timeSec)}`} title={`${formatTimecode(c.timeSec)} · ${c.text}`} onClick={() => { seek(c.timeSec!); onSelect(c.id) }} className="absolute bottom-0 size-5 rounded-full bg-accent border-2 border-white -translate-x-1/2" style={{ left: `${Math.min(100, c.timeSec / duration * 100)}%` }} />)}
      </div>
      <p className="text-xs text-ink-3">{onPin ? 'Tạm dừng rồi bấm lên khung hình để ghim. ' : ''}Space: phát/dừng · ←/→: tua 1 giây.</p>
    </>}
  </section>
}


export function SavedVideoProof({ o }: { o: Order }) {
  const [files, setFiles] = useState<OrderAsset[]>([])
  const [assetId, setAssetId] = useState('')
  const [active, setActive] = useState<number | null>(null)
  const [seekRequest, setSeekRequest] = useState(0)
  const [error, setError] = useState('')
  const comments = sortReviewTimecodes(o.revisions.flatMap(r => r.annots).filter(a => a.kind === 'timecode'))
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
    {asset && <VideoProof key={asset.id} code={o.code} asset={asset} comments={comments.filter(c => c.assetId === asset.id)} active={active} seekRequest={seekRequest} onSelect={setActive} showPins />}
    <ol className="grid gap-2">{comments.map(c => <li key={c.id}><button type="button" className="text-left text-sm underline" onClick={() => { setAssetId(c.assetId ?? ''); setActive(c.id); setSeekRequest(n => n + 1) }}>{formatTimecode(c.timeSec ?? 0)} · {c.assetLabel} · {c.text}</button></li>)}</ol>
  </section>
}
