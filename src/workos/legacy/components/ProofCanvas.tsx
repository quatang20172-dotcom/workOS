import { ProofShape } from './ProofShape'
import { getOrderAssetUrl } from '@/workos/actions/delivery'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { validProofShape, proofColors, type ProofShape as Shape, percent, proofBox, proofFallback, proofPoint, proofUrl, proofPageUrl, proofWidths, captureContext, type PageCapture, type ProofContext, type ProofPreset } from '@/workos/lib/proof-annotation'

type Point = { x: number; y: number }
export type ProofPin = Point & { id: number; text: string; region?: Point & { width: number; height: number }; proof?: ProofContext }
type Pin = ProofPin
export type ProofTool = 'browse' | 'pin' | 'region' | Shape['tool']
export const presetLabels: Record<ProofPreset, string> = { desktop: 'Máy tính', tablet: 'Máy tính bảng', mobile: 'Điện thoại' }
const toolLabels: Record<ProofTool, string> = { browse: 'Tương tác trang', pin: 'Ghim', region: 'Khung chữ nhật', arrow: 'Mũi tên', pen: 'Vẽ tay', text: 'Chữ', highlight: 'Tô sáng', rect: 'Khung vẽ' }
const shapeTools: ProofTool[] = ['arrow', 'pen', 'text', 'highlight', 'rect']
const button = 'min-h-11 min-w-11 rounded-r border border-line px-3 hover:bg-soft focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-50'

function useSize(ref: React.RefObject<HTMLElement | null>) {
  const [size, setSize] = useState({ w: 100, h: 100 })
  useEffect(() => {
    const el = ref.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(() => { const r = el.getBoundingClientRect(); if (r.width > 0 && r.height > 0) setSize({ w: r.width, h: r.height }) })
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref])
  return size
}

export function ProofCanvas({ image, website = false, label, pins, active, onSelect, onAdd, readOnly = false, capture, media, drawEnabled = true, disabledHint, tools, onCapture, onUploadCapture, initialUrl = '' }: {
  image?: string; website?: boolean; label: string; pins: Pin[]; active?: number | null
  onSelect: (id: number) => void
  readOnly?: boolean; onAdd?: (point: Point, region: Pin['region'] | undefined, proof: ProofContext) => void
  /** The image is a captured full-page screenshot: marks store y on the full page. */
  capture?: PageCapture
  /** Custom media (a paused video frame) drawn under the same annotation layer. */
  media?: ReactNode
  drawEnabled?: boolean; disabledHint?: string
  tools?: ProofTool[]
  onCapture?: (url: string, preset: ProofPreset) => Promise<void>
  onUploadCapture?: (file: File, url: string, preset: ProofPreset) => Promise<void>
  initialUrl?: string
}) {
  const [preset, setPreset] = useState<ProofPreset>('desktop')
  const [url, setUrl] = useState(initialUrl)
  const [pageUrl, setPageUrl] = useState(proofUrl(initialUrl) ?? '')
  const [fallback, setFallback] = useState(false)
  const [frameState, setFrameState] = useState<'loading' | 'loaded' | 'error'>('loading')
  const [screenshot, setScreenshot] = useState('')
  const [error, setError] = useState('')
  const [working, setWorking] = useState('')
  const toolList: ProofTool[] = tools ?? (website ? ['browse', 'pin', 'region', 'arrow', 'pen', 'text', 'highlight', 'rect'] : ['pin', 'region', 'arrow', 'pen', 'text', 'highlight', 'rect'])
  const [mode, setMode] = useState<ProofTool>(toolList.includes('pin') ? 'pin' : toolList[0])
  const [color, setColor] = useState<string>(proofColors[0])
  const [stroke, setStroke] = useState(2)
  const [labelText, setLabelText] = useState('')
  const [samples, setSamples] = useState<Point[]>([])
  const [draft, setDraft] = useState<Shape | null>(null)
  const [undo, setUndo] = useState<(Shape | null)[]>([])
  const [redo, setRedo] = useState<(Shape | null)[]>([])
  const drawing = shapeTools.includes(mode)
  const remember = (shape: Shape | null) => { setUndo(v => [...v.slice(-49), draft]); setRedo([]); setDraft(shape) }
  const makeShape = (points: Point[]): Shape => ({ tool: mode as Shape['tool'], color, stroke, points, ...(mode === 'text' ? { label: labelText.trim() } : {}) })
  const [zoom, setZoom] = useState(1)
  const [point, setPoint] = useState<Point>({ x: 50, y: 50 })
  const [keyboardEnd, setKeyboardEnd] = useState<Point>({ x: 60, y: 60 })
  const [keyboardPoints, setKeyboardPoints] = useState<Point[]>([])
  const [start, setStart] = useState<Point | null>(null)
  const [end, setEnd] = useState<Point | null>(null)
  const surface = useRef<HTMLDivElement>(null)
  const size = useSize(surface)
  const pointers = useRef(new Set<number>())
  const cancelled = useRef(false)
  const useScreenshot = proofFallback(frameState, fallback)
  const src = website ? (useScreenshot ? screenshot : undefined) : image
  const contextAt = (y: number): ProofContext => capture ? captureContext(capture, y)
    : { preset, viewportWidth: proofWidths[preset], scrollY: 0, ...(website ? { pageUrl } : {}), ...(website && screenshot && useScreenshot ? { attachment: screenshot } : {}) }
  const visible = pins.filter(p => !website || (p.proof?.pageUrl === pageUrl && p.proof?.preset === preset && !p.proof?.fullPage))
  const canAdd = !readOnly && drawEnabled && Boolean(media || (!website || pageUrl) && (src || (website && pageUrl && !useScreenshot)))
  const locate = (e: { clientX: number; clientY: number }) => proofPoint({ x: e.clientX, y: e.clientY }, surface.current!.getBoundingClientRect())
  const add = (p: Point, region: Pin['region'] | undefined, shape?: Shape) => onAdd?.(p, region, { ...contextAt(region ? region.y : p.y), ...(shape ? { shape } : {}) })
  const commitShape = () => {
    if (!draft || !canAdd || !validProofShape(draft)) return
    add(draft.points[0], undefined, draft); setDraft(null); setUndo([]); setRedo([])
  }
  useEffect(() => {
    const selected = pins.find(p => p.id === active)
    if (selected?.proof && website && !selected.proof.fullPage) { setPreset(selected.proof.preset); if (selected.proof.pageUrl) { setPageUrl(selected.proof.pageUrl); setUrl(selected.proof.pageUrl) }; if (selected.proof.attachment) { setScreenshot(selected.proof.attachment); setFallback(true) } }
    if (selected && capture && surface.current) {
      const box = surface.current.getBoundingClientRect(), scroller = surface.current.closest('[data-proof-scroll]') as HTMLElement | null
      if (scroller && box.height > 0) scroller.scrollTop = Math.max(0, selected.y / 100 * box.height - scroller.clientHeight / 2)
    }
  }, [active])
  const run = async (what: string, action: () => Promise<void>) => {
    setWorking(what); setError('')
    try { await action() } catch (e) { setError(e instanceof Error ? e.message : 'Không thực hiện được. Bạn thử lại.') } finally { setWorking('') }
  }
  const mediaWidth = capture ? Math.min(capture.width, proofWidths[capture.preset]) : undefined
  return <section className="grid gap-3 min-w-0" aria-label="Góp ý trên bản nháp">
    {website && <>
      <form className="flex flex-wrap gap-2 items-end" onSubmit={e => { e.preventDefault(); const safe = proofUrl(url); if (!safe) { setError(proofPageUrl(url) ? 'Trang HTTP không nhúng được; bạn bấm Chụp trang.' : 'Bạn nhập URL HTTPS hợp lệ.'); return }; setPageUrl(safe); setFallback(false); setFrameState('loading'); setError('') }}>
        <label className="grid gap-1 flex-1 min-w-[12rem] text-sm">URL trang cần duyệt<input type="url" name="proof-url" value={url} onChange={e => setUrl(e.target.value)} className={button} placeholder="https://example.com/trang…" /></label>
        <label className="grid gap-1 text-sm">Thiết bị<select className={button} value={preset} onChange={e => setPreset(e.target.value as ProofPreset)}>{(Object.keys(proofWidths) as ProofPreset[]).map(p => <option key={p} value={p}>{presetLabels[p]} · {proofWidths[p]} px</option>)}</select></label>
        <button className={button}>Mở trang</button>
        {onCapture && <button type="button" className={`${button} bg-ink text-white hover:bg-ink/90`} disabled={Boolean(working)} onClick={() => { const safe = proofPageUrl(url); if (!safe) { setError('Bạn nhập URL http(s) hợp lệ để chụp trang.'); return }; void run('capture', async () => { try { await onCapture(safe, preset) } catch (e) { if (onUploadCapture) setFallback(true); throw e } }) }}>{working === 'capture' ? 'Đang chụp trang…' : 'Chụp trang'}</button>}
      </form>
      <p className="text-xs text-ink-3">{onCapture ? 'Chụp trang lưu ảnh toàn trang ở đúng độ rộng thiết bị; ghim trên ảnh tự lưu vị trí cuộn. Trang không hiện trong khung (bị chặn nhúng)? Bấm Chụp trang.' : 'Nếu trang không hiển thị, bạn dùng ảnh chụp.'}</p>
      <button type="button" className={button} onClick={() => { setFallback(!useScreenshot); if (useScreenshot) setFrameState('loading') }}>{useScreenshot ? 'Thử xem website' : 'Trang không hiển thị? Dùng ảnh chụp'}</button>
      {useScreenshot && (onUploadCapture
        ? <label className="grid gap-1 text-sm">Ảnh chụp trang (toàn trang, PNG/JPEG/WebP, tối đa 10 MB)<input type="file" accept="image/png,image/jpeg,image/webp" disabled={Boolean(working)} onChange={e => {
          const file = e.target.files?.[0]; e.target.value = ''; if (!file) return
          const safe = proofPageUrl(url)
          if (!safe) { setError('Bạn nhập URL của trang trước khi tải ảnh chụp.'); return }
          if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 10_000_000) { setError('Bạn chọn PNG/JPEG/WebP tối đa 10 MB.'); return }
          void run('upload', () => onUploadCapture(file, safe, preset))
        }} /></label>
        : <label className="grid gap-1 text-sm">Ảnh chụp trang (PNG/JPEG, tối đa 1 MB)<input type="file" accept="image/png,image/jpeg" onChange={async e => {
          const file = e.target.files?.[0]; if (!file) return
          if (!['image/png', 'image/jpeg'].includes(file.type) || file.size > 1000000) { setError('Bạn chọn PNG/JPEG tối đa 1 MB.'); return }
          const reader = new FileReader(); reader.onload = () => { setScreenshot(String(reader.result)); setError('') }; reader.onerror = () => setError('Không đọc được ảnh. Bạn chọn lại tệp.'); reader.readAsDataURL(file)
        }} /></label>)}
      {working === 'upload' && <p role="status" className="text-sm">Đang lưu ảnh chụp…</p>}
    </>}
    {capture && <p className="text-xs text-ink-3 break-all">Ảnh toàn trang · {presetLabels[capture.preset]} {proofWidths[capture.preset]} px · {capture.pageUrl}</p>}
    {!readOnly && <div className="flex flex-wrap gap-2" role="group" aria-label="Công cụ annotation">
      {toolList.map(m => <button type="button" key={m} className={`${button} ${mode === m ? 'bg-ink text-white hover:bg-ink' : ''}`} aria-pressed={mode === m} onClick={() => { setMode(m); setDraft(null); setSamples([]); setKeyboardPoints([]); setUndo([]); setRedo([]) }}>{toolLabels[m]}</button>)}
      {!website && !media && <label className="grid text-xs">Thu phóng<select className={button} value={zoom} onChange={e => setZoom(Number(e.target.value))}>{[1, 1.5, 2, 3].map(z => <option key={z} value={z}>{z * 100}%</option>)}</select></label>}
    </div>}
    {!readOnly && drawing && <div className="flex flex-wrap gap-2 items-end" role="group" aria-label="Kiểu nét vẽ">
      <label className="grid text-xs">Màu<select className={button} value={color} onChange={e => setColor(e.target.value)}>{proofColors.map((c, i) => <option key={c} value={c}>{['Xanh dương', 'Đỏ', 'Xanh lá', 'Tím', 'Nâu vàng'][i]}</option>)}</select></label>
      <label className="grid text-xs">Độ dày<select className={button} value={stroke} onChange={e => setStroke(Number(e.target.value))}>{[1, 2, 4, 8].map(w => <option key={w}>{w}</option>)}</select></label>
      {mode === 'text' && <label className="grid text-xs">Nhãn chữ<input className={button} maxLength={200} value={labelText} onChange={e => setLabelText(e.target.value)} /></label>}
      <button type="button" className={button} disabled={!undo.length} onClick={() => { setRedo(v => [...v, draft]); setDraft(undo[undo.length - 1]); setUndo(v => v.slice(0, -1)) }}>Hoàn tác</button>
      <button type="button" className={button} disabled={!redo.length} onClick={() => { setUndo(v => [...v, draft]); setDraft(redo[redo.length - 1]); setRedo(v => v.slice(0, -1)) }}>Làm lại</button>
      <button type="button" className={button} disabled={!draft} onClick={() => remember(null)}>Xóa nét</button>
      <button type="button" className={`${button} ${draft && canAdd ? 'border-accent text-accent' : ''}`} disabled={!canAdd || !draft || !validProofShape(draft)} onClick={commitShape}>Gắn nét vào trao đổi</button>
      <p className="text-xs w-full" role="status">{mode === 'text' && !labelText.trim() ? 'Nhập nhãn chữ rồi chạm vào vị trí. ' : ''}Vẽ xong bấm “Gắn nét vào trao đổi”. Hoàn tác áp dụng cho nét nháp.</p>
    </div>}
    {!readOnly && !drawEnabled && disabledHint && <p role="status" className="text-xs text-ink-2">{disabledHint}</p>}
    <div data-proof-scroll className={`overflow-auto max-w-full border border-line rounded-r2 ${capture ? 'max-h-[75dvh] overscroll-contain' : ''}`}>
      <div className={capture ? 'mx-auto' : undefined} style={media ? undefined : { width: website && !src ? proofWidths[preset] : capture ? `${zoom * 100}%` : `${zoom * 100}%`, minWidth: website && !src ? proofWidths[preset] : undefined, maxWidth: capture && mediaWidth ? mediaWidth * zoom : undefined }}>
        <div ref={surface} data-testid="proof-surface" className={`relative select-none ${website && !src ? 'h-[600px]' : ''} ${canAdd && mode !== 'browse' ? 'cursor-crosshair' : ''}`} style={{ touchAction: canAdd && (mode === 'region' || drawing) ? 'none' : 'pan-x pan-y pinch-zoom' }}
          onPointerDown={e => { if ((e.target as HTMLElement).closest('button') || mode === 'browse' || !canAdd) return; pointers.current.add(e.pointerId); if (pointers.current.size > 1) { cancelled.current = true; setStart(null); return }; cancelled.current = false; const p = locate(e); setStart(p); setEnd(p); setSamples([p]); if (mode === 'region' || drawing) e.currentTarget.setPointerCapture?.(e.pointerId) }}
          onPointerMove={e => { if (start) { const p = locate(e); setEnd(p); if (drawing) setSamples(v => v.length < 499 ? [...v, p] : v) } }}
          onPointerCancel={() => { pointers.current.clear(); cancelled.current = true; setStart(null); setEnd(null) }}
          onPointerUp={e => {
            pointers.current.delete(e.pointerId)
            if (cancelled.current || !start || !canAdd) { setStart(null); return }
            const p = locate(e)
            if (drawing) { if (mode !== 'text' || labelText.trim()) remember(makeShape(mode === 'text' ? [start] : mode === 'arrow' || mode === 'rect' ? [start, p] : [...samples, p])); else setError('Bạn nhập nhãn chữ trước khi chạm vào vị trí.'); setSamples([]) }
            else if (mode === 'region') { const box = proofBox(start, p); if (box.width > 1 && box.height > 1) add(box, box) }
            else if (Math.abs(p.x - start.x) < 2 && Math.abs(p.y - start.y) < 2) add(p, undefined)
            setStart(null); setEnd(null)
          }}>
          {media ?? (src ? <img src={src} alt={label} draggable={false} className="w-full h-auto block" onError={() => setError('Không tải được ảnh. Bạn tải lại tệp xem trước.')} /> : website && pageUrl && !useScreenshot ? <iframe key={`${pageUrl}:${preset}`} title={label} src={pageUrl} sandbox="allow-scripts allow-forms" referrerPolicy="no-referrer" className={`w-full h-[600px] ${mode === 'browse' ? '' : 'pointer-events-none'}`} onLoad={() => setFrameState('loaded')} onError={() => setFrameState('error')} /> : <p className="p-4 text-sm">{website ? (onCapture ? 'Bạn nhập URL rồi bấm Chụp trang (hoặc Mở trang để xem trực tiếp).' : 'Bạn mở URL hoặc chọn ảnh chụp để thêm ghi chú.') : 'Chưa có ảnh xem trước.'}</p>)}
          <svg aria-hidden="true" viewBox={`0 0 ${size.w} ${size.h}`} preserveAspectRatio="none" className="absolute inset-0 w-full h-full pointer-events-none overflow-visible">
            {visible.map(p => validProofShape(p.proof?.shape) ? <ProofShape key={p.id} shape={p.proof!.shape!} w={size.w} h={size.h} /> : null)}
            {draft && <ProofShape shape={draft} w={size.w} h={size.h} />}
            {drawing && start && end && (mode !== 'text' || labelText.trim()) && <ProofShape shape={makeShape(mode === 'text' ? [start] : mode === 'arrow' || mode === 'rect' ? [start, end] : samples)} w={size.w} h={size.h} />}
          </svg>
          {visible.map((p, i) => {
            const shaped = validProofShape(p.proof?.shape)
            return <button type="button" key={p.id} aria-label={`Ghim ${i + 1}: ${p.text || 'Chưa có nội dung'}`} aria-pressed={active === p.id} onClick={e => { e.stopPropagation(); onSelect(p.id) }} className={`absolute border-2 text-white text-xs font-semibold shadow-md focus-visible:ring-2 focus-visible:ring-ink ${p.region ? 'rounded-r bg-accent/10 border-accent' : shaped ? 'min-h-7 min-w-7 rounded-full -translate-x-1/2 -translate-y-1/2' : 'min-h-9 min-w-9 rounded-full -translate-x-1/2 -translate-y-1/2'} ${active === p.id ? (p.region ? 'border-ink ring-2 ring-ink/30' : 'bg-ink border-white') : p.region ? '' : 'bg-accent-ink border-white'}`} style={p.region ? { left: `${p.x}%`, top: `${p.y}%`, width: `${p.region.width}%`, height: `${p.region.height}%` } : { left: `${p.x}%`, top: `${p.y}%` }}>{p.region ? <span className="absolute -top-3 -left-3 size-6 rounded-full bg-accent text-white grid place-items-center">{i + 1}</span> : i + 1}</button>
          })}
          {start && end && mode === 'region' && <span className="absolute border-2 border-dashed border-accent bg-accent/10 pointer-events-none" style={{ left: `${proofBox(start, end).x}%`, top: `${proofBox(start, end).y}%`, width: `${proofBox(start, end).width}%`, height: `${proofBox(start, end).height}%` }} />}
        </div>
      </div>
    </div>
    {!readOnly && <details className="text-sm"><summary className="cursor-pointer text-xs text-ink-3 min-h-11 flex items-center">Nhập tọa độ bằng bàn phím</summary>
    <form className="flex flex-wrap gap-2 items-end pt-2" onSubmit={e => { e.preventDefault(); if (drawing && canAdd) { const shape = makeShape(mode === 'text' ? [point] : mode === 'pen' || mode === 'highlight' ? [point, ...keyboardPoints, keyboardEnd] : [point, keyboardEnd]); if (validProofShape(shape)) { add(point, undefined, shape); setKeyboardPoints([]) }; return }; if (canAdd) add(point, mode === 'region' ? { ...point, width: Math.min(20, 100 - point.x), height: Math.min(20, 100 - point.y) } : undefined) }}>
      {(['x', 'y'] as const).map(axis => <label key={axis} className="grid gap-1 text-xs">{axis.toUpperCase()} (%)<input type="number" name={`proof-${axis}`} min={0} max={100} value={point[axis]} onChange={e => setPoint(p => ({ ...p, [axis]: percent(Number(e.target.value)) }))} className={`${button} w-24`} /></label>)}
      {drawing && mode !== 'text' && <>
        {(['x', 'y'] as const).map(axis => <label key={`end-${axis}`} className="grid gap-1 text-xs">{axis.toUpperCase()} cuối (%)<input type="number" min={0} max={100} value={keyboardEnd[axis]} onChange={e => setKeyboardEnd(p => ({ ...p, [axis]: percent(Number(e.target.value)) }))} className={`${button} w-24`} /></label>)}
        {(mode === 'pen' || mode === 'highlight') && <button type="button" className={button} disabled={keyboardPoints.length >= 498} onClick={() => setKeyboardPoints(v => [...v, { ...keyboardEnd }])}>Thêm điểm nét ({keyboardPoints.length})</button>}
      </>}
      <button type="submit" className={button} disabled={!canAdd || mode === 'browse'}>Thêm ghi chú</button>
    </form></details>}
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
    {error ? <div className="flex flex-wrap gap-2 items-center"><p role="alert">{error}</p><button type="button" className={button} onClick={() => setRetry(n => n + 1)}>Tải lại ảnh xem trước</button></div> : !url && <p role="status">Đang tải ảnh…</p>}
    {url && <ProofCanvas {...props} image={url} />}
  </div>
}
