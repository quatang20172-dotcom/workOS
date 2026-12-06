import { useEffect, useState, type ReactNode } from 'react'
import { brandKitInput, type BrandKit, type BrandKitData } from '@/workos/lib/brand-kit'
import { archiveBrandKit, getBrandMediaUrl, listBrandKits, saveBrandKit, setDefaultBrandKit, uploadBrandMedia } from '@/workos/actions/brand'
import { useMine } from '../../store'
import { Btn, FileInput, Page, PageHead } from '../../ui'

const field = 'w-full rounded-r border border-line bg-white px-3 py-2 text-sm'
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Không thể lưu thương hiệu.'
const splitWords = (value: string) => value.split('\n').map(text => ({ text }))
function Label({ text, children }: { text: string; children: ReactNode }) { return <label className="grid gap-1 text-sm">{text}{children}</label> }
function Logo({ kit, media }: { kit: string; media: string }) {
  const [url, setUrl] = useState('')
  useEffect(() => { let alive = true; getBrandMediaUrl(kit, media).then(r => { if (alive) setUrl(r.url) }).catch(() => undefined); return () => { alive = false } }, [kit, media])
  return url ? <img src={url} alt="Logo thương hiệu" className="h-16 max-w-full object-contain" /> : <span className="text-xs">Logo đã lưu</span>
}
export default function BrandKits() {
  const { customer } = useMine()
  return <Page max={900}><PageHead title="Thương hiệu" sub="Logo, màu sắc và giọng văn dùng cho các đơn hàng mới" /><BrandKitPanel customer={customer.id} /></Page>
}
export function BrandKitPanel({ customer, readOnly = false, staff = false }: { customer: string; readOnly?: boolean; staff?: boolean }) {
  const [kits, setKits] = useState<BrandKit[]>([])
  const [editing, setEditing] = useState<BrandKitData | null>(null)
  const [id, setId] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let alive = true; setLoading(true); setEditing(null); setError('')
    listBrandKits(customer).then(rows => { if (alive) setKits(rows) }).catch(e => { if (alive) setError(errorText(e)) }).finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [customer, revision])
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true); setError(''); setMessage('')
    try { await action(); setMessage('Đã lưu'); setRevision(v => v + 1) } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  const update = <K extends keyof BrandKitData>(key: K, value: BrandKitData[K]) => setEditing(current => current ? { ...current, [key]: value } : null)
  const upload = async (file?: File, target: 'logo' | 'reference' = 'logo') => {
    if (!file || !editing) return
    if (file.size > 2 * 1024 * 1024) { setError('Ảnh tối đa 2 MB.'); return }
    setBusy(true); setError('')
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(file) })
      const media = await uploadBrandMedia({ customer, name: file.name, dataUrl })
      setEditing(current => current ? target === 'logo' ? { ...current, logos: [...current.logos, { media: media.id, variant: 'primary', onDark: false }] } : { ...current, references: [...current.references, { media: media.id, note: '' }] } : null)
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  const edit = (kit: BrandKit) => {
    setId(kit.id)
    setEditing(brandKitInput.parse(Object.fromEntries(Object.keys(brandKitInput.shape).map(key => [key, kit[key as keyof BrandKit]]))))
    setError(''); setMessage('')
  }
  return <section className="grid gap-4">
    {loading && <p role="status">Đang tải thương hiệu…</p>}
    {error && <div role="alert" className="text-warn text-sm whitespace-pre-wrap">{error}<Btn onClick={() => setRevision(v => v + 1)}>Tải lại</Btn></div>}
    {message && <p role="status" className="text-ok">{message}</p>}
    {!loading && !kits.length && <p className="text-sm text-ink-3">{staff ? 'Khách chưa tạo bộ nhận diện.' : 'Chưa có bộ nhận diện. Tạo bộ nhận diện đầu tiên.'}</p>}
    {kits.map(kit => <article key={kit.id} className="border border-line rounded-r2 p-3 grid gap-2">
      <div className="flex gap-2 flex-wrap"><strong>{kit.name}</strong><span>{kit.status === 'active' ? 'Hoạt động' : 'Bản nháp'}{kit.isDefault ? ' · Mặc định' : ''}</span></div>
      <div className="flex gap-2 flex-wrap"><Btn disabled={busy} onClick={() => edit(kit)}>{readOnly ? 'Xem' : 'Sửa'}</Btn>{!readOnly && <><Btn disabled={busy || kit.isDefault || kit.status !== 'active'} onClick={() => void run(() => setDefaultBrandKit(kit.id))}>Đặt mặc định</Btn><Btn disabled={busy} onClick={() => { if (window.confirm('Lưu trữ thương hiệu này? Đơn cũ vẫn giữ bản đã chốt.')) void run(() => archiveBrandKit(kit.id)) }}>Lưu trữ</Btn></>}</div>
    </article>)}
    {!readOnly && <Btn disabled={busy} onClick={() => { setId(undefined); setEditing(brandKitInput.parse({ customer, name: 'Thương hiệu mới' })); setMessage('') }}>Tạo thương hiệu</Btn>}
    {editing && <form className="grid gap-4 border border-line p-4 rounded-r2" onSubmit={e => { e.preventDefault(); void run(async () => { await saveBrandKit({ ...editing, voice: { ...editing.voice, ...Object.fromEntries((['doWords', 'avoidWords', 'samplePhrases'] as const).map(key => [key, editing.voice[key].filter(w => w.text.trim())])) } }, id); setEditing(null) }) }}>
      <fieldset disabled={readOnly || busy} className="grid gap-4 min-w-0">
        <Label text="Tên thương hiệu"><input className={field} required maxLength={160} value={editing.name} onChange={e => update('name', e.target.value)} /></Label>
        <Label text="Trạng thái"><select className={field} value={editing.status} onChange={e => update('status', e.target.value as BrandKitData['status'])}><option value="draft">Bản nháp</option><option value="active">Hoạt động</option></select></Label>
        <label className="text-sm"><input type="checkbox" checked={editing.isDefault} onChange={e => update('isDefault', e.target.checked)} /> Dùng làm mặc định khi hoạt động</label>
        <Label text="Logo (PNG, JPEG, WebP, tối đa 2 MB)"><FileInput accept="image/png,image/jpeg,image/webp" disabled={editing.logos.length >= 12} onChange={e => { void upload(e.target.files?.[0]); e.target.value = '' }} /></Label>
        {editing.logos.map((logo, i) => <div key={logo.media} className="grid gap-2 border border-line p-2 rounded-r">
          {id && <Logo kit={id} media={logo.media} />}
          <Label text="Biến thể logo"><select className={field} value={logo.variant} onChange={e => update('logos', editing.logos.map((l, j) => j === i ? { ...l, variant: e.target.value as typeof l.variant } : l))}>{[['primary','Chính'],['secondary','Phụ'],['icon','Biểu tượng'],['mono','Đơn sắc']].map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></Label>
          <label><input type="checkbox" checked={logo.onDark} onChange={e => update('logos', editing.logos.map((l,j) => j === i ? { ...l, onDark: e.target.checked } : l))} /> Dùng trên nền tối</label>
          <Btn onClick={() => update('logos', editing.logos.filter((_,j) => j !== i))}>Bỏ logo</Btn>
        </div>)}
        <h3>Màu thương hiệu</h3>
        {editing.colors.map((color,i) => <div key={i} className="grid gap-2 border border-line p-2 rounded-r">
          <Label text="Tên màu"><input className={field} value={color.name} maxLength={80} onChange={e => update('colors', editing.colors.map((c,j) => j === i ? { ...c, name: e.target.value } : c))} /></Label>
          <Label text="Mã màu hex"><input className={field} pattern="#[0-9A-Fa-f]{6}" value={color.hex} onChange={e => update('colors', editing.colors.map((c,j) => j === i ? { ...c, hex: e.target.value } : c))} /></Label>
          <Label text="Chọn màu xem trước"><input type="color" value={/^#[0-9A-Fa-f]{6}$/.test(color.hex) ? color.hex : '#000000'} onChange={e => update('colors', editing.colors.map((c,j) => j === i ? { ...c, hex: e.target.value } : c))} /></Label>
          <Label text="Vai trò màu"><select className={field} value={color.role} onChange={e => update('colors', editing.colors.map((c,j) => j === i ? { ...c, role: e.target.value as typeof c.role } : c))}>{[['primary','Chính'],['secondary','Phụ'],['accent','Điểm nhấn'],['background','Nền'],['text','Chữ']].map(([v,l]) => <option key={v} value={v}>{l}</option>)}</select></Label>
          <Btn onClick={() => update('colors', editing.colors.filter((_,j) => j !== i))}>Bỏ màu</Btn>
        </div>)}
        <Btn disabled={editing.colors.length >= 20} onClick={() => update('colors', [...editing.colors, { name: '', hex: '#000000', role: 'primary' }])}>Thêm màu</Btn>
        <h3>Font chữ</h3>
        {editing.fonts.map((font,i) => <div key={i} className="grid gap-2 border border-line p-2 rounded-r">
          <Label text="Tên phông chữ"><input className={field} required maxLength={100} value={font.family} onChange={e => update('fonts', editing.fonts.map((f,j) => j === i ? { ...f, family: e.target.value } : f))} /></Label>
          <Label text="Dùng cho"><select className={field} value={font.usage} onChange={e => update('fonts', editing.fonts.map((f,j) => j === i ? { ...f, usage: e.target.value as typeof f.usage } : f))}><option value="heading">Tiêu đề</option><option value="body">Nội dung</option></select></Label>
          <Label text="Phông chữ dự phòng"><input className={field} maxLength={160} value={font.fallback} onChange={e => update('fonts', editing.fonts.map((f,j) => j === i ? { ...f, fallback: e.target.value } : f))} /></Label>
          <Btn onClick={() => update('fonts', editing.fonts.filter((_,j) => j !== i))}>Bỏ phông chữ</Btn>
        </div>)}
        <Btn disabled={editing.fonts.length >= 10} onClick={() => update('fonts', [...editing.fonts, { family: '', usage: 'body', fallback: '' }])}>Thêm phông chữ</Btn>
        <Label text="Giọng văn (tối đa 600 ký tự)"><textarea className={field} maxLength={600} value={editing.voice.tone} onChange={e => update('voice', { ...editing.voice, tone: e.target.value })} /></Label>
        <Label text="Đối tượng (tối đa 400 ký tự)"><textarea className={field} maxLength={400} value={editing.voice.audience} onChange={e => update('voice', { ...editing.voice, audience: e.target.value })} /></Label>
        {([['doWords','Từ nên dùng'],['avoidWords','Từ cấm'],['samplePhrases','Câu mẫu']] as const).map(([key,label]) => <Label key={key} text={`${label} (mỗi dòng một mục)`}><textarea className={field} value={editing.voice[key].map(w => w.text).join('\n')} onChange={e => update('voice', { ...editing.voice, [key]: splitWords(e.target.value) })} /></Label>)}
        <h3>Quy tắc</h3>
        {editing.rules.map((rule,i) => <div key={i} className="grid gap-2">
          <Label text="Loại quy tắc"><select className={field} value={rule.kind} onChange={e => update('rules', editing.rules.map((r,j) => j === i ? { ...r, kind: e.target.value as typeof r.kind } : r))}><option value="do">Nên</option><option value="dont">Không nên</option></select></Label>
          <Label text="Nội dung quy tắc"><textarea className={field} required maxLength={300} value={rule.text} onChange={e => update('rules', editing.rules.map((r,j) => j === i ? { ...r, text: e.target.value } : r))} /></Label>
          <Btn onClick={() => update('rules', editing.rules.filter((_,j) => j !== i))}>Bỏ quy tắc</Btn>
        </div>)}
        <Btn disabled={editing.rules.length >= 30} onClick={() => update('rules', [...editing.rules, { kind: 'do', text: '' }])}>Thêm quy tắc</Btn>
        <h3>Tham khảo</h3>
        <Label text="Tải ảnh tham khảo (tối đa 2 MB)"><FileInput accept="image/png,image/jpeg,image/webp" disabled={editing.references.length >= 20} onChange={e => { void upload(e.target.files?.[0], 'reference'); e.target.value = '' }} /></Label>
        {editing.references.map((ref,i) => <div key={i} className="grid gap-2">
          {ref.media && (id ? <Logo kit={id} media={ref.media} /> : <p className="text-xs">Ảnh tham khảo đã tải lên</p>)}
          <Label text="Đường dẫn HTTPS"><input className={field} type="url" value={ref.url ?? ''} onChange={e => update('references', editing.references.map((r,j) => j === i ? { ...r, url: e.target.value || undefined } : r))} /></Label>
          <Label text="Ghi chú"><input className={field} maxLength={300} value={ref.note} onChange={e => update('references', editing.references.map((r,j) => j === i ? { ...r, note: e.target.value } : r))} /></Label>
          <Btn onClick={() => update('references', editing.references.filter((_,j) => j !== i))}>Bỏ tham khảo</Btn>
        </div>)}
        <Btn disabled={editing.references.length >= 20} onClick={() => update('references', [...editing.references, { url: '', note: '' }])}>Thêm link tham khảo</Btn>
        <Label text="Ngành"><input className={field} maxLength={120} value={editing.industry} onChange={e => update('industry', e.target.value)} /></Label>
        <Label text="Thị trường"><input className={field} maxLength={120} value={editing.market} onChange={e => update('market', e.target.value)} /></Label>
        {!readOnly && <Btn kind="primary" type="submit" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu thương hiệu'}</Btn>}
      </fieldset>
      <Btn disabled={busy} onClick={() => setEditing(null)}>Đóng trình sửa</Btn>
    </form>}
  </section>
}
