import { useEffect, useState } from 'react'
import { getOrderAssetUrl, listOrderAssets } from '@/workos/actions/delivery'
import type { OrderAsset } from '@/workos/lib/order-delivery'
import { Btn } from '../ui'

export function VersionComparison({ code, version }: { code: string; version: number }) {
  const [files, setFiles] = useState<OrderAsset[]>([])
  const [left, setLeft] = useState('')
  const [right, setRight] = useState('')
  const [urls, setUrls] = useState<string[]>([])
  const [slider, setSlider] = useState(false)
  const [split, setSplit] = useState(50)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [refresh, setRefresh] = useState(0)
  useEffect(() => {
    let alive = true
    setFiles([]); setError(''); setLoading(true)
    void listOrderAssets(code).then(result => {
      if (!alive) return
      const previews = result.filter(f => f.kind === 'preview' && !f.pdfAsset).sort((a, b) => a.version - b.version)
      setFiles(previews)
      setLeft(previews.find(f => f.version === version - 1)?.id ?? previews[0]?.id ?? '')
      setRight(previews.find(f => f.version === version)?.id ?? previews.at(-1)?.id ?? '')
      if (!previews.length) setLoading(false)
    }).catch(e => { if (alive) { setError(e instanceof Error ? e.message : 'Không tải được tệp.'); setLoading(false) } })
    return () => { alive = false }
  }, [code, version])
  useEffect(() => {
    let alive = true
    setUrls([]); setError('')
    if (left && right) {
      setLoading(true)
      void Promise.all([left, right].map(asset => getOrderAssetUrl({ code, asset }))).then(r => { if (alive) setUrls(r.map(x => x.url)) }).catch(e => { if (alive) setError(e instanceof Error ? e.message : 'Không mở được tệp.') }).finally(() => { if (alive) setLoading(false) })
    }
    return () => { alive = false }
  }, [code, left, right, refresh])
  const pair = [files.find(f => f.id === left), files.find(f => f.id === right)]
  const images = pair.every(f => f?.mimeType.startsWith('image/'))
  return <section className="grid gap-3 border border-line rounded-r2 p-4" aria-label="So sánh phiên bản">
    <h3 className="text-sm">Phiên bản & so sánh</h3>
    <div className="flex gap-3 flex-wrap">{(['Bản bên trái', 'Bản bên phải'] as const).map((label, i) => <label key={label} className="grid gap-1 text-xs">{label}<select className="border border-line rounded-r p-2 max-w-72" value={i ? right : left} onChange={e => (i ? setRight : setLeft)(e.target.value)}><option value="">Chọn tệp</option>{files.map(f => <option value={f.id} key={f.id}>v{f.version} · {f.label}</option>)}</select></label>)}</div>
    {images && <label className="text-xs flex gap-2"><input type="checkbox" checked={slider} onChange={e => setSlider(e.target.checked)} />So sánh bằng thanh trượt</label>}
    {loading && <p role="status" className="text-xs">Đang tải bản xem trước…</p>}
    {!loading && !files.length && !error && <p className="text-xs text-ink-3">Chưa có tệp bản nháp để so sánh.</p>}
    {urls.length === 2 && (slider && images ? <>
      <div className="relative h-[420px] bg-side overflow-hidden"><img src={urls[0]} alt={`Bản trái · v${pair[0]?.version}`} className="absolute inset-0 w-full h-full object-contain" /><img src={urls[1]} alt={`Bản phải · v${pair[1]?.version}`} className="absolute inset-0 w-full h-full object-contain bg-side" style={{ clipPath: `inset(0 0 0 ${split}%)` }} /><span className="absolute top-0 bottom-0 border-l-2 border-accent pointer-events-none" style={{ left: `${split}%` }} /></div>
      <label className="grid gap-1 text-xs">Vị trí thanh so sánh ({split}%)<input type="range" min={0} max={100} value={split} onChange={e => setSplit(Number(e.target.value))} /></label>
    </> : <div className="grid grid-cols-2 max-md:grid-cols-1 gap-3">{pair.map((file, i) => file && <div key={`${i}-${file.id}`} className="min-w-0 grid gap-2"><p className="text-xs">v{file.version} · {file.label}</p>{file.mimeType.startsWith('image/') ? <img src={urls[i]} alt={file.label} className="w-full h-[420px] object-contain bg-side" /> : file.mimeType === 'video/mp4' ? <video src={urls[i]} controls className="w-full h-[420px] bg-side" /> : ['application/pdf', 'text/plain'].includes(file.mimeType) ? <iframe title={`Bản ${i + 1} · v${file.version} · ${file.label}`} src={urls[i]} sandbox="" className="w-full h-[420px] border border-line" /> : <p className="text-xs">Định dạng này cần mở hoặc tải về để xem.</p>}<a href={urls[i]} target="_blank" rel="noopener noreferrer" className="text-xs underline">Mở tệp v{file.version}</a></div>)}</div>)}
    {error && <p role="alert" className="text-xs text-warn">{error}</p>}
    <Btn size="s" disabled={!left || !right || loading} onClick={() => setRefresh(n => n + 1)}>Lấy lại liên kết xem trước</Btn>
  </section>
}
