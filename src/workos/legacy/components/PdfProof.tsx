import { useEffect, useState } from 'react'
import { getOrderAssetUrl } from '@/workos/actions/delivery'
import type { ProofContext } from '@/workos/lib/proof-annotation'
import { OrderProofCanvas, ProofCanvas, type ProofPin } from './ProofCanvas'

export type PdfPageImage = { id: string; page: number; url?: string }
type Mark = ProofPin & { page?: number }
const control = 'min-h-11 min-w-11 border border-line rounded-r px-3 hover:bg-soft disabled:opacity-40'

/** A PDF proof: each page is shown as an image (rendered server-side or uploaded by the studio) and marks
 *  store the page number with %-coordinates on that page. Without page images it falls back to the PDF
 *  viewer plus a page-level comment. */
export function PdfProof({ code, pdf, pages, marks, active, onSelect, onAdd, readOnly = false, page: controlledPage, onPage }: {
  code?: string; pdf: { id: string; label: string; url?: string }; pages: PdfPageImage[]; marks: Mark[]; active?: number | null
  onSelect: (id: number) => void
  onAdd?: (point: { x: number; y: number }, region: ProofPin['region'] | undefined, proof: ProofContext, page: number) => void
  readOnly?: boolean; page?: number; onPage?: (page: number) => void
}) {
  const sorted = [...pages].sort((a, b) => a.page - b.page)
  const [ownPage, setOwnPage] = useState(controlledPage ?? sorted[0]?.page ?? 1)
  const page = controlledPage ?? ownPage
  const setPage = (n: number) => { const v = Math.max(1, Math.min(sorted.length ? sorted[sorted.length - 1].page : 10000, Math.round(n) || 1)); setOwnPage(v); onPage?.(v) }
  const [pdfUrl, setPdfUrl] = useState(pdf.url ?? '')
  useEffect(() => {
    const selected = marks.find(m => m.id === active)
    if (selected?.page && selected.page !== page) setPage(selected.page)
  }, [active])
  useEffect(() => {
    if (pdf.url || sorted.length || !code) return
    let alive = true
    void getOrderAssetUrl({ code, asset: pdf.id }).then(r => { if (alive) setPdfUrl(r.url) }).catch(() => undefined)
    return () => { alive = false }
  }, [pdf.id, pdf.url, code, sorted.length])
  const image = sorted.find(p => p.page === page)
  const onPageMarks = marks.filter(m => (m.page ?? 1) === page)
  const add = onAdd && ((p: { x: number; y: number }, region: ProofPin['region'] | undefined, proof: ProofContext) => onAdd(p, region, proof, page))
  const total = sorted.length
  return <section className="grid gap-3 min-w-0" aria-label={`PDF ${pdf.label}`}>
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Chọn trang PDF">
      <button type="button" className={control} disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Trang trước">‹</button>
      <label className="flex items-center gap-2 text-sm">Trang<input aria-label="Trang PDF đang xem" type="number" min={1} max={total || 10000} value={page} onChange={e => setPage(Number(e.target.value))} className={`${control} w-20`} /></label>
      {total > 0 && <span className="text-sm text-ink-3">/ {total}</span>}
      <button type="button" className={control} disabled={total > 0 && page >= sorted[total - 1].page} onClick={() => setPage(page + 1)} aria-label="Trang sau">›</button>
      {total > 0 && <span className="text-xs text-ink-3">{marks.filter(m => m.page).length} ghi chú · {[...new Set(marks.map(m => m.page).filter(Boolean))].sort((a, b) => a! - b!).map(n => `tr.${n}`).join(', ')}</span>}
    </div>
    {total > 0 && total <= 40 && <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1" aria-label="Trang có góp ý">{sorted.map(p => { const count = marks.filter(m => m.page === p.page).length; return <button type="button" key={p.id} aria-pressed={p.page === page} onClick={() => setPage(p.page)} className={`${control} flex-none text-xs ${p.page === page ? 'border-accent bg-accent/5' : ''}`}>{p.page}{count ? ` · ${count}` : ''}</button> })}</div>}
    {image ? (image.url
      ? <ProofCanvas key={image.id} image={image.url} label={`${pdf.label} · trang ${page}`} pins={onPageMarks} active={active} onSelect={onSelect} onAdd={add} readOnly={readOnly || !onAdd} />
      : code && <OrderProofCanvas key={image.id} code={code} assetId={image.id} label={`${pdf.label} · trang ${page}`} pins={onPageMarks} active={active} onSelect={onSelect} onAdd={add} readOnly={readOnly || !onAdd} />)
      : total > 0 ? <p role="status" className="text-sm">Trang {page} chưa có ảnh xem trước.</p>
      : <div className="grid gap-2">
        {pdfUrl ? <iframe key={`${pdfUrl}#${page}`} src={`${pdfUrl}#page=${page}&view=Fit`} title={pdf.label} className="w-full h-[60vh] border border-line rounded-r2" /> : <p role="status" className="text-sm">Đang tải PDF…</p>}
        <p className="text-xs text-ink-3">PDF này chưa có ảnh từng trang nên chưa ghim chính xác được; góp ý sẽ gắn với số trang. Studio có thể thêm ảnh trang để ghim/vẽ trên trang.</p>
        {add && !readOnly && <button type="button" className={control} onClick={() => add({ x: 50, y: 50 }, undefined, { preset: 'desktop', viewportWidth: 1280, scrollY: 0 })}>Góp ý cho trang {page}</button>}
      </div>}
  </section>
}
