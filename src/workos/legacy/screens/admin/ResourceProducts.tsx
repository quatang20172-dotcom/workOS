import { useEffect, useState, type ReactNode } from 'react'
import { addCouponCodes, deleteAdminProduct, listAdminProducts, saveAdminProduct, type AdminProduct, type ProductInput } from '@/workos/actions/resourceAdmin'
import { Btn, DateInput, Empty, FileInput, ListToolbar, Modal, Page, PageHead, SkRows, vnd } from '../../ui'

type Upload = { name: string; type: string; dataUrl: string }
const typeLabel = { file: 'Tệp tải xuống', coupon: 'Coupon / mã ưu đãi', deal: 'Deal / liên kết' } as const
const blank: ProductInput = { slug: '', name: '', summary: '', description: '', type: 'file', price: 0, compareAtPrice: null, active: false, featured: false, partnerName: '', validUntil: '', tags: [], redemptionUrl: '', redemptionInstructions: '', appliesToServices: [], discountType: 'percent', discountValue: null, durationDays: 30, couponTerms: '' }
const slugify = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const read = (f: File) => new Promise<Upload>((ok, no) => { const r = new FileReader(); r.onload = () => ok({ name: f.name, type: f.type, dataUrl: String(r.result) }); r.onerror = no; r.readAsDataURL(f) })
function L({ t, children }: { t: string; children: ReactNode }) { return <label className="grid gap-1.5"><span className="text-xs text-ink-3">{t}</span>{children}</label> }
const input = 'h-9 px-2.5 border border-line rounded-r text-[13px] outline-none focus:border-accent w-full bg-transparent'

export default function ResourceProducts() {
  const [rows, setRows] = useState<AdminProduct[] | null>(null)
  const [services, setServices] = useState<{ id: string; name: string }[]>([])
  const [search, setSearch] = useState('')
  const [err, setErr] = useState('')
  const [edit, setEdit] = useState<(ProductInput & { fileName?: string; coverUrl?: string }) | null>(null)
  const [codesFor, setCodesFor] = useState<AdminProduct | null>(null)
  const load = async () => {
    try { const r = await listAdminProducts(); if (r.ok) { setRows(r.products); setServices(r.services) } else { setErr(r.error); setRows([]) } }
    catch { setErr('Chưa tải được kho tài nguyên. Vui lòng thử lại.'); setRows([]) }
  }
  useEffect(() => { void load() }, [])
  return (
    <Page max={1180}>
      <PageHead title="Kho tài nguyên" sub="Thêm tệp, coupon và deal để bán trong Kho tài nguyên của khách." />
      <ListToolbar search={<input aria-label="Tìm sản phẩm" placeholder="Tìm sản phẩm…" value={search} onChange={e => setSearch(e.target.value)} className={input} />} actions={<Btn kind="primary" onClick={() => setEdit({ ...blank })}>Thêm sản phẩm</Btn>} />
      {err && <p role="alert" className="text-[13px] text-warn mb-3">{err}</p>}
      {!rows ? <SkRows n={4} /> : rows.length === 0 ? <Empty text="Chưa có sản phẩm nào trong kho." hint="Dùng nút Thêm sản phẩm phía trên để bắt đầu." /> : !rows.some(p => p.name.toLocaleLowerCase('vi').includes(search.trim().toLocaleLowerCase('vi'))) ? <Empty text="Không có sản phẩm phù hợp." hint="Thử từ khóa khác." /> : (
        <div className="border border-line rounded-r2 divide-y divide-line">
          {rows.filter(p => p.name.toLocaleLowerCase('vi').includes(search.trim().toLocaleLowerCase('vi'))).map((p) => (
            <div key={p.id} className="flex items-center gap-4 p-4 max-md:flex-wrap">
              {p.coverUrl ? <img src={p.coverUrl} alt="" className="size-14 rounded-r object-cover border border-line" /> : <span className="size-14 rounded-r bg-soft" />}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium truncate">{p.name} {!p.active && <span className="text-xs text-ink-3 font-normal">· tạm ẩn</span>} {p.featured && <span className="text-xs text-accent font-normal">· nổi bật</span>}</p>
                <p className="text-xs text-ink-3">{typeLabel[p.type]} · {vnd(p.price)} · đã bán {p.sold}{p.type === 'file' ? ` · ${p.downloads} lượt tải` : ''}{p.type === 'coupon' ? ` · còn ${p.codes.available}/${p.codes.total} mã` : ''}</p>
              </div>
              {p.type === 'coupon' && <Btn onClick={() => setCodesFor(p)}>Nhập mã</Btn>}
              <Btn onClick={() => setEdit({ ...p })}>Sửa</Btn>
            </div>
          ))}
        </div>
      )}
      {edit && <Editor value={edit} services={services} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); void load() }} />}
      {codesFor && <Codes product={codesFor} onClose={() => setCodesFor(null)} onSaved={() => { setCodesFor(null); void load() }} />}
    </Page>
  )
}

function Editor({ value, services, onClose, onSaved }: { value: ProductInput & { fileName?: string; coverUrl?: string }; services: { id: string; name: string }[]; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState(value)
  const [cover, setCover] = useState<Upload | null>(null)
  const [file, setFile] = useState<Upload | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (p: Partial<ProductInput>) => { setF((x) => ({ ...x, ...p })); setErr('') }
  const save = async () => {
    setBusy(true); setErr('')
    try { const r = await saveAdminProduct({ ...f, slug: f.slug || slugify(f.name) }, cover, file); if (r.ok) onSaved(); else setErr(r.error) }
    catch (e) { setErr(e instanceof Error ? e.message : 'Không lưu được.') } finally { setBusy(false) }
  }
  const remove = async () => { if (!f.id || !confirm('Xoá sản phẩm này?')) return; const r = await deleteAdminProduct(f.id); if (r.ok) onSaved(); else setErr(r.error) }
  return (
    <Modal wide title={f.id ? 'Sửa sản phẩm' : 'Thêm sản phẩm'} onClose={onClose}>
      <div className="grid gap-3">
        <div className="grid grid-cols-2 max-sm:grid-cols-1 gap-3">
          <L t="Tên sản phẩm"><input className={input} value={f.name} onChange={(e) => set({ name: e.target.value, ...(f.id ? {} : { slug: slugify(e.target.value) }) })} /></L>
          <L t="Đường dẫn (slug)"><input className={input} value={f.slug} onChange={(e) => set({ slug: slugify(e.target.value) })} /></L>
          <L t="Loại"><select className={input} value={f.type} onChange={(e) => set({ type: e.target.value as ProductInput['type'] })}>{Object.entries(typeLabel).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></L>
          <L t="Đối tác (tuỳ chọn)"><input className={input} value={f.partnerName ?? ''} onChange={(e) => set({ partnerName: e.target.value })} /></L>
          <L t="Giá bán (đ)"><input className={input} inputMode="numeric" value={f.price || ''} onChange={(e) => set({ price: Number(e.target.value.replace(/\D/g, '')) || 0 })} /></L>
          <L t="Giá gốc (đ, tuỳ chọn)"><input className={input} inputMode="numeric" value={f.compareAtPrice ?? ''} onChange={(e) => set({ compareAtPrice: Number(e.target.value.replace(/\D/g, '')) || null })} /></L>
        </div>
        <L t="Mô tả ngắn"><input className={input} value={f.summary} onChange={(e) => set({ summary: e.target.value })} /></L>
        <L t="Mô tả chi tiết"><textarea rows={3} className={`${input} h-auto py-2 resize-none`} value={f.description} onChange={(e) => set({ description: e.target.value })} /></L>
        <div className="grid grid-cols-2 max-sm:grid-cols-1 gap-3">
          <L t="Thẻ (cách nhau bằng dấu phẩy)"><input className={input} value={f.tags.join(', ')} onChange={(e) => set({ tags: e.target.value.split(',').map((s) => s.trim()) })} /></L>
          <L t="Hết hạn (tuỳ chọn)"><DateInput aria-label="Hết hạn (tuỳ chọn)" value={(f.validUntil ?? '').slice(0, 10)} onChange={(e) => set({ validUntil: e.target.value })} /></L>
        </div>
        <L t="Ảnh bìa">
          <div className="flex items-center gap-3">{(cover?.dataUrl || f.coverUrl) && <img src={cover?.dataUrl || f.coverUrl} alt="" className="size-14 rounded-r object-cover border border-line" />}<FileInput accept="image/*" onChange={async (e) => { const x = e.target.files?.[0]; if (x) setCover(await read(x)) }} className="text-[13px]" /></div>
        </L>
        {f.type === 'file' && <L t={`Tệp giao cho khách${f.fileName && !file ? ` · hiện tại: ${f.fileName}` : ''}`}><FileInput onChange={async (e) => { const x = e.target.files?.[0]; if (!x) return; if (x.size > 20 * 1024 * 1024) { setErr('Tệp tối đa 20MB.'); return } setFile(await read(x)) }} className="text-[13px]" /></L>}
        {f.type === 'deal' && <L t="Liên kết nhận ưu đãi (https://…)"><input className={input} value={f.redemptionUrl ?? ''} onChange={(e) => set({ redemptionUrl: e.target.value })} /></L>}
        {f.type === 'coupon' && (
          <div className="grid gap-3 border border-line rounded-r2 p-3">
            <p className="text-xs text-ink-3">Áp dụng cho dịch vụ</p>
            <div className="flex flex-wrap gap-3">{services.map((s) => <label key={s.id} className="flex items-center gap-1.5 text-[13px]"><input type="checkbox" checked={f.appliesToServices.includes(s.id)} onChange={(e) => set({ appliesToServices: e.target.checked ? [...f.appliesToServices, s.id] : f.appliesToServices.filter((x) => x !== s.id) })} />{s.name}</label>)}</div>
            <div className="grid grid-cols-3 max-sm:grid-cols-1 gap-3">
              <L t="Kiểu giảm"><select className={input} value={f.discountType ?? 'percent'} onChange={(e) => set({ discountType: e.target.value as 'percent' | 'fixed' })}><option value="percent">Phần trăm</option><option value="fixed">Số tiền cố định</option></select></L>
              <L t={f.discountType === 'fixed' ? 'Mức giảm (đ)' : 'Mức giảm (%)'}><input className={input} inputMode="numeric" value={f.discountValue ?? ''} onChange={(e) => set({ discountValue: Number(e.target.value.replace(/\D/g, '')) || null })} /></L>
              <L t="Thời hạn (ngày)"><input className={input} inputMode="numeric" value={f.durationDays ?? ''} onChange={(e) => set({ durationDays: Number(e.target.value.replace(/\D/g, '')) || null })} /></L>
            </div>
            <L t="Điều kiện sử dụng"><input className={input} value={f.couponTerms ?? ''} onChange={(e) => set({ couponTerms: e.target.value })} /></L>
          </div>
        )}
        <L t="Hướng dẫn sau khi mua (tuỳ chọn)"><textarea rows={2} className={`${input} h-auto py-2 resize-none`} value={f.redemptionInstructions ?? ''} onChange={(e) => set({ redemptionInstructions: e.target.value })} /></L>
        <div className="flex flex-wrap gap-4 text-[13px]">
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={f.active} onChange={(e) => set({ active: e.target.checked })} /> Đang bán</label>
          <label className="flex items-center gap-1.5"><input type="checkbox" checked={f.featured} onChange={(e) => set({ featured: e.target.checked })} /> Nổi bật</label>
        </div>
        {err && <p role="alert" className="text-[13px] text-warn">{err}</p>}
        <div className="flex gap-2">
          <Btn kind="primary" disabled={busy || !f.name.trim() || !f.summary.trim() || !f.description.trim()} onClick={save}>{busy ? 'Đang lưu…' : 'Lưu sản phẩm'}</Btn>
          <Btn onClick={onClose}>Huỷ</Btn>
          {f.id && <Btn className="ml-auto" onClick={remove}>Xoá</Btn>}
        </div>
      </div>
    </Modal>
  )
}

function Codes({ product, onClose, onSaved }: { product: AdminProduct; onClose: () => void; onSaved: () => void }) {
  const [text, setText] = useState(''); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState('')
  return (
    <Modal title={`Nhập mã cho “${product.name}”`} onClose={onClose}>
      <div className="grid gap-3">
        <p className="text-[13px] text-ink-3">Mỗi mã một dòng. Hiện còn {product.codes.available}/{product.codes.total} mã chưa bán.</p>
        <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} className="w-full border border-line rounded-r2 p-2.5 text-[13px] font-mono outline-none resize-none" placeholder={'SALE-ABC123\nSALE-XYZ789'} />
        {msg && <p className="text-[13px] text-warn">{msg}</p>}
        <Btn kind="primary" disabled={busy || !text.trim()} onClick={async () => { setBusy(true); const r = await addCouponCodes(product.id, text); setBusy(false); if (!r.ok) setMsg(r.error); else if (r.skipped) setMsg(`Đã thêm ${r.added} mã, bỏ qua ${r.skipped} mã trùng.`); else onSaved() }}>{busy ? 'Đang thêm…' : 'Thêm mã'}</Btn>
      </div>
    </Modal>
  )
}
