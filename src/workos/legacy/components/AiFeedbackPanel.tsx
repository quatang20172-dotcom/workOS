import { useState } from 'react'
import { Btn } from '../ui'
import { prioritizeFeedback, type EditItem } from '@/workos/actions/aiFeedback'

const tone: Record<EditItem['priority'], string> = { cao: 'bg-warn/15 text-warn', 'trung bình': 'bg-accent/10 text-accent', 'thấp': 'bg-soft text-ink-3' }

async function toDataUrl(file: File): Promise<string> {
  const bmp = await createImageBitmap(file)
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.82)
}

export function AiFeedbackPanel({ context, onApply }: { context: string; onApply: (text: string) => void }) {
  const [text, setText] = useState('')
  const [images, setImages] = useState<string[]>([])
  const [items, setItems] = useState<EditItem[]>([])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const add = async (files: FileList | null) => {
    if (!files) return
    const next = await Promise.all(Array.from(files).filter((f) => f.type.startsWith('image/')).map(toDataUrl))
    setImages((p) => [...p, ...next].slice(0, 4))
  }
  const run = async () => {
    setBusy(true); setErr('')
    try {
      const r = await prioritizeFeedback({ text, images, context })
      if (r.ok) setItems(r.items); else setErr(r.error)
    } catch (e) { setErr(e instanceof Error ? e.message : 'Đã có lỗi xảy ra.') } finally { setBusy(false) }
  }
  return (
    <section className="border border-line rounded-r2 p-3 grid gap-2.5">
      <h2 className="text-sm">Góp ý nhanh bằng AI</h2>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="Viết thoải mái điều anh/chị muốn đổi…" className="w-full border border-line rounded-r2 p-2.5 text-[13px] outline-none resize-none placeholder:text-ink-3" />
      <div className="flex flex-wrap gap-2 items-center">
        {images.map((src, i) => (
          <button key={i} type="button" onClick={() => setImages((p) => p.filter((_, j) => j !== i))} title="Bỏ ảnh" className="relative"><img src={src} alt={`Ảnh chụp ${i + 1}`} className="size-12 object-cover rounded-r border border-line" /><span className="absolute -top-1.5 -right-1.5 size-4 rounded-full bg-ink text-white text-[10px] grid place-items-center">×</span></button>
        ))}
        {images.length < 4 && <label className="text-xs text-ink-3 border border-dashed border-line rounded-r px-2.5 py-2 cursor-pointer hover:text-ink">+ Ảnh chụp màn hình<input type="file" accept="image/*" multiple className="hidden" onChange={(e) => { void add(e.target.files); e.target.value = '' }} /></label>}
      </div>
      <Btn disabled={busy || (!text.trim() && images.length === 0)} onClick={run}>{busy ? 'AI đang phân tích…' : 'Tạo danh sách chỉnh sửa'}</Btn>
      {err && <p role="alert" className="text-[13px] text-warn">{err}</p>}
      {items.length > 0 && (
        <>
          <ol className="grid gap-2">
            {items.map((it, i) => (
              <li key={i} className="border border-line rounded-r2 p-2.5 grid gap-1">
                <div className="flex items-center gap-2"><span className={`text-[11px] px-1.5 py-0.5 rounded-r ${tone[it.priority]}`}>{it.priority}</span><b className="text-[13px]">{it.title}</b></div>
                <p className="text-xs text-ink-2">{it.detail}</p>
                {it.area && <p className="text-[11px] text-ink-3">Vị trí: {it.area}</p>}
              </li>
            ))}
          </ol>
          <Btn onClick={() => onApply(items.map((it, i) => `${i + 1}. [${it.priority}] ${it.title}: ${it.detail}${it.area ? ` (${it.area})` : ''}`).join('\n'))}>Đưa vào ghi chú chung</Btn>
        </>
      )}
    </section>
  )
}
