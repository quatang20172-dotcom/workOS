import { getOrderAssetUrl } from '@/workos/actions/delivery'
import { useEffect, useRef, useState } from 'react'
import { percent, proofBox, proofFallback, proofPoint, proofUrl, proofWidths, type ProofContext, type ProofPreset } from '@/workos/lib/proof-annotation'

type Point = { x: number; y: number }
type Pin = Point & { id: number; text: string; region?: Point & { width: number; height: number }; proof?: ProofContext }
const button = 'min-h-11 min-w-11 rounded-r border border-line px-3 hover:bg-soft focus-visible:ring-2 focus-visible:ring-accent'
export function ProofCanvas({ image, website = false, label, pins, active, onSelect, onAdd, readOnly = false }: {
  image?: string; website?: boolean; label: string; pins: Pin[]; active?: number | null
  onSelect: (id: number) => void
  readOnly?: boolean; onAdd?: (point: Point, region: Pin['region'] | undefined, proof: ProofContext) => void
}) {
  const [preset, setPreset] = useState<ProofPreset>('desktop')
  const [url, setUrl] = useState('')
  const [pageUrl, setPageUrl] = useState('')
  const [scrollY, setScrollY] = useState(0)
  const [fallback, setFallback] = useState(false)
  const [frameState, setFrameState] = useState<'loading' | 'loaded' | 'error'>('loading')
  const [screenshot, setScreenshot] = useState('')
  const [error, setError] = useState('')
  const [mode, setMode] = useState<'browse' | 'pin' | 'region'>('pin')
  const [zoom, setZoom] = useState(1)
  const [point, setPoint] = useState<Point>({ x: 50, y: 50 })
  const [start, setStart] = useState<Point | null>(null)
  const [end, setEnd] = useState<Point | null>(null)
  const surface = useRef<HTMLDivElement>(null)
  const pointers = useRef(new Set<number>())
  const cancelled = useRef(false)
  const useScreenshot = proofFallback(frameState, fallback)
  const src = website ? (useScreenshot ? screenshot : undefined) : image
  const context: ProofContext = { preset, viewportWidth: proofWidths[preset], scrollY, ...(website ? { pageUrl } : {}), ...(screenshot && useScreenshot ? { attachment: screenshot } : {}) }
  const visible = pins.filter(p => !website || (p.proof?.pageUrl === pageUrl && p.proof?.preset === preset && p.proof?.scrollY === scrollY))
  const canAdd = !readOnly && Boolean((!website || pageUrl) && (src || (website && pageUrl && !useScreenshot)))
  const locate = (e: { clientX: number; clientY: number }) => proofPoint({ x: e.clientX, y: e.clientY }, surface.current!.getBoundingClientRect())
  useEffect(() => {
    const selected = pins.find(p => p.id === active)
    if (selected?.proof) { setPreset(selected.proof.preset); setScrollY(selected.proof.scrollY); if (selected.proof.pageUrl) { setPageUrl(selected.proof.pageUrl); setUrl(selected.proof.pageUrl) }; if (selected.proof.attachment) { setScreenshot(selected.proof.attachment); setFallback(true) } }
  }, [active])
  return <section className="grid gap-3 min-w-0" aria-label="Góp ý trên bản nháp">
    {website && <>
      <form className="flex flex-wrap gap-2" onSubmit={e => { e.preventDefault(); const safe = proofUrl(url); if (!safe) { setError('Bạn nhập URL HTTPS hợp lệ.'); return }; setPageUrl(safe); setFallback(false); setFrameState('loading'); setError('') }}>
        <label className="grid gap-1 flex-1 min-w-0 text-sm">URL trang cần duyệt<input type="url" name="proof-url" value={url} onChange={e => setUrl(e.target.value)} className={button} placeholder="https://example.com/trang…" /></label><button className={button}>Mở trang</button>
      </form>
      <p className="text-xs text-ink-3">Nếu trang không hiển thị, bạn dùng ảnh chụp. Trình duyệt không cho đọc vị trí cuộn của website khác; hãy ghi vị trí cuộn bạn đã xem (px).</p>
      <label className="text-sm grid gap-1">Vị trí cuộn đã xem (px)<input type="number" min={0} max={1000000} value={scrollY} onChange={e => setScrollY(Math.max(0, Math.min(1000000, Number(e.target.value) || 0)))} className={button} /></label>
      <button type="button" className={button} onClick={() => { setFallback(!useScreenshot); if (useScreenshot) setFrameState('loading') }}>{useScreenshot ? 'Thử xem website' : 'Trang không hiển thị? Dùng ảnh chụp'}</button>
      {useScreenshot && <label className="grid gap-1 text-sm">Ảnh chụp trang (PNG/JPEG, tối đa 1 MB)<input type="file" accept="image/png,image/jpeg" onChange={async e => {
        const file = e.target.files?.[0]; if (!file) return
        if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 1000000) { setError('Bạn chọn PNG/JPEG tối đa 1 MB.'); return }
        const reader = new FileReader(); reader.onload = () => { setScreenshot(String(reader.result)); setError('') }; reader.onerror = () => setError('Không đọc được ảnh. Bạn chọn lại tệp.'); reader.readAsDataURL(file)
      }} /></label>}
    </>}
    <div className="flex flex-wrap gap-2" role="group" aria-label="Công cụ annotation">
      {(website ? ['browse', 'pin', 'region'] as const : ['pin', 'region'] as const).map(m => <button type="button" key={m} className={button} aria-pressed={mode === m} onClick={() => setMode(m)}>{{ browse: 'Tương tác trang', pin: 'Ghim', region: 'Khoanh vùng' }[m]}</button>)}
      {website && <label className="grid text-xs">Thiết bị<select className={button} value={preset} onChange={e => setPreset(e.target.value as ProofPreset)}>{Object.keys(proofWidths).map(p => <option key={p} value={p}>{p} · {proofWidths[p as ProofPreset]}px</option>)}</select></label>}
      {!website && <label className="grid text-xs">Thu phóng<select className={button} value={zoom} onChange={e => setZoom(Number(e.target.value))}>{[1, 1.5, 2, 3].map(z => <option key={z} value={z}>{z * 100}%</option>)}</select></label>}
    </div>
    <div className="overflow-auto max-w-full border border-line rounded-r2">
      <div style={{ width: website ? proofWidths[preset] : `${zoom * 100}%`, minWidth: website ? proofWidths[preset] : undefined }}>
        <div ref={surface} className={`relative ${website && !src ? 'h-[600px]' : ''}`} style={{ touchAction: mode === 'region' ? 'none' : 'pan-x pan-y pinch-zoom' }}
          onPointerDown={e => { if ((e.target as HTMLElement).closest('button') || mode === 'browse' || !canAdd) return; pointers.current.add(e.pointerId); if (pointers.current.size > 1) { cancelled.current = true; setStart(null); return }; cancelled.current = false; setStart(locate(e)); setEnd(locate(e)); e.currentTarget.setPointerCapture(e.pointerId) }}
          onPointerMove={e => { if (start && mode === 'region') setEnd(locate(e)) }}
          onPointerCancel={() => { pointers.current.clear(); cancelled.current = true; setStart(null); setEnd(null) }}
          onPointerUp={e => { pointers.current.delete(e.pointerId); if (cancelled.current || !start || !canAdd) { setStart(null); return }; const p = locate(e); if (mode === 'region') { const box = proofBox(start, p); if (box.width > 1 && box.height > 1) onAdd?.(box, box, context) } else if (Math.abs(p.x - start.x) < 2 && Math.abs(p.y - start.y) < 2) onAdd?.(p, undefined, context); setStart(null); setEnd(null) }}>
          {src ? <img src={src} alt={label} draggable={false} className="w-full h-auto block" onError={() => setError('Không tải được ảnh. Bạn tải lại tệp xem trước.')} /> : website && pageUrl && !useScreenshot ? <iframe key={`${pageUrl}:${preset}`} title={label} src={pageUrl} sandbox="allow-scripts allow-forms" referrerPolicy="no-referrer" className={`w-full h-[600px] ${mode === 'browse' ? '' : 'pointer-events-none'}`} onLoad={() => setFrameState('loaded')} onError={() => setFrameState('error')} /> : <p className="p-4 text-sm">{website ? 'Bạn mở URL hoặc chọn ảnh chụp để thêm ghi chú.' : 'Chưa có ảnh xem trước.'}</p>}
          {visible.map((p, i) => <button type="button" key={p.id} aria-label={`Ghim ${i + 1}: ${p.text || 'Chưa có nội dung'}`} aria-pressed={active === p.id} onClick={e => { e.stopPropagation(); onSelect(p.id) }} className={`absolute min-h-11 min-w-11 border-2 rounded-r text-white focus-visible:ring-2 focus-visible:ring-ink ${active === p.id ? 'bg-ink/80 border-ink' : 'bg-accent/80 border-white'}`} style={p.region ? { left: `${p.x}%`, top: `${p.y}%`, width: `${p.region.width}%`, height: `${p.region.height}%` } : { left: `${p.x}%`, top: `${p.y}%`, transform: 'translate(-50%, -50%)' }}>{i + 1}</button>)}
          {start && end && mode === 'region' && <span className="absolute border-2 border-accent pointer-events-none" style={{ left: `${proofBox(start, end).x}%`, top: `${proofBox(start, end).y}%`, width: `${proofBox(start, end).width}%`, height: `${proofBox(start, end).height}%` }} />}
        </div>
      </div>
    </div>
    {!readOnly && <form className="flex flex-wrap gap-2 items-end" onSubmit={e => { e.preventDefault(); if (canAdd) onAdd?.(point, mode === 'region' ? { ...point, width: Math.min(20, 100 - point.x), height: Math.min(20, 100 - point.y) } : undefined, context) }}>
      {(['x', 'y'] as const).map(axis => <label key={axis} className="grid gap-1 text-xs">{axis.toUpperCase()} (%)<input type="number" name={`proof-${axis}`} min={0} max={100} value={point[axis]} onChange={e => setPoint(p => ({ ...p, [axis]: percent(Number(e.target.value)) }))} className={`${button} w-24`} /></label>)}
      <button type="submit" className={button} disabled={!canAdd}>Thêm ghi chú</button>
    </form>}
    {error && <p role="alert" className="text-sm text-warn">{error}</p>}
  </section>
}

export function OrderProofCanvas({ code, assetId, ...props }: Omit<Parameters<typeof ProofCanvas>[0], 'image' | 'website'> & { code: string; assetId: string }) {
  const [url, setUrl] = useState('')
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let alive = true
    setUrl(''); setError('')
    void getOrderAssetUrl({ code, asset: assetId }).then(result => { if (alive) setUrl(result.url) }).catch(() => { if (alive) setError('Không tải được ảnh. Bạn thử lại.') })
    return () => { alive = false }
  }, [code, assetId, retry])
  return <div className="grid gap-2">
    {error ? <p role="alert">{error}</p> : !url && <p role="status">Đang tải ảnh…</p>}
    <button type="button" className={button} onClick={() => setRetry(n => n + 1)}>Tải lại ảnh / gia hạn URL</button>
    {url && <ProofCanvas {...props} image={url} />}
  </div>
}
