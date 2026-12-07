import { smePackage } from '@/workos/lib/sme-packages'
import BriefFormBuilder from '../../components/BriefFormBuilder'
import { useRef, useState } from 'react'
import { BriefFields } from '../../components/BriefFields'
import type { BriefAnswers } from '@/workos/lib/brief-form'
import { StickySaveBar } from '../../ui'
import { updateManagedService } from '@/workos/actions/staff'
import { findService } from '../../lib/catalog'
import { price } from '../../lib/pricing'
import { serviceOf, useStore, type PriceRow } from '../../store'
import { QuoteLines } from '../../components/QuoteLines'
import { Avatar, Btn, Icon, Page, PageHead, vnd } from '../../ui'

export default function ServiceDetail({ row, tab = 'gia', backTab = 'dich-vu' }: { row: PriceRow; tab?: string; backTab?: string }) {
  const { db, savePrice, syncApp } = useStore()
  const [f, setF] = useState<PriceRow>(row)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const inFlight = useRef(false)
  const [baseline, setBaseline] = useState(row)
  const [answers, setAnswers] = useState<BriefAnswers>({})
  const [error, setError] = useState('')
  const base = findService(row.code)
  if (!base) return null
  const dirty = JSON.stringify(f) !== JSON.stringify(baseline)
  const num = (v: string) => Math.max(0, Number(v.replace(/\D/g, '')) || 0)
  const pack = smePackage(row.code)
  const preview = price({ service: { ...serviceOf(db, row.code), ...f }, optionCodes: f.options.map((o) => o.code), depositPct: pack?.depositPct ?? db.settings.depositPct, smallOrderThreshold: pack ? 0 : db.settings.smallOrder })
  const field = 'h-8 max-md:h-11 px-2.5 border border-line rounded-r text-[13px] font-mono tabular-nums outline-none focus:border-accent w-full text-right'
  const reason = !Number.isInteger(f.basePrice) || f.basePrice < 100_000 ? 'Giá gốc tối thiểu 100.000đ.'
    : !Number.isInteger(f.includedRevisions) || f.includedRevisions < 0 || f.includedRevisions > 10 ? 'Lượt sửa phải là số nguyên từ 0 đến 10.'
    : f.options.some(o => !o.label.trim()) ? 'Tên tùy chọn không được để trống.' : undefined
  const save = async () => {
    if (inFlight.current || !dirty || reason) return
    inFlight.current = true; setSaving(true); setError('')
    try {
      const result = await updateManagedService(f)
      if (!result.ok) { setError(result.error); return }
      savePrice(f); setBaseline(f); setSaved(true)
    } catch { setError('Không thể lưu dịch vụ. Vui lòng thử lại.') }
    finally { inFlight.current = false; setSaving(false) }
  }
  const brief = row.briefForm ?? base.briefForm
  const currentTab = ['gia', 'brief', 'xem-truoc'].includes(tab) ? tab : 'gia'
  const path = `#/admin/dich-vu/${backTab}/${encodeURIComponent(row.code)}`
  return (
    <Page max={1180}>
      <PageHead title={base.name} sub="Thay đổi áp dụng cho yêu cầu mới; báo giá đã gửi giữ snapshot." />
      <a className="text-sm underline" href={`#/admin/dich-vu/${backTab}`}>← Danh sách</a>
      <nav aria-label="Chi tiết dịch vụ" className="flex flex-wrap gap-4 my-4">{[['gia', 'Giá & tùy chọn'], ['brief', 'Form brief'], ['xem-truoc', 'Xem trước']].map(([id, label]) => <a key={id} href={`${path}/${id}`} aria-current={currentTab === id ? 'page' : undefined} className={currentTab === id ? 'font-medium text-accent underline' : 'text-sm'}>{label}</a>)}</nav>
      <section className="border border-line rounded-r2 p-5 grid gap-4">
      <fieldset disabled={saving} style={currentTab !== 'gia' ? { display: 'none' } : undefined} className="grid gap-4 content-start min-w-0">
        <div className="flex items-center gap-3">
          <Avatar id={base.agent} size={28} />
          <div className="min-w-0"><h2 className="text-sm">{base.name}</h2><p className="text-xs text-ink-3">{row.code} · Hạn giao {base.slaDays} ngày</p></div>
          <label className="ml-auto flex items-center gap-2 text-[13px] cursor-pointer">{f.active ? 'Đang bán' : 'Tạm ẩn'}
            <button type="button" role="switch" aria-label="Đang bán" aria-checked={f.active} onClick={() => { setF({ ...f, active: !f.active }); setSaved(false) }} className={`w-9 h-5 rounded-full relative transition-colors ${f.active ? 'bg-accent' : 'bg-[#d4d4d4]'}`}><span className={`absolute top-0.5 size-4 rounded-full bg-white transition-all ${f.active ? 'left-[18px]' : 'left-0.5'}`} /></button>
          </label>
        </div>
        <div className="grid grid-cols-3 max-sm:grid-cols-1 gap-3">
          <label className="grid gap-1.5"><span className="text-xs text-ink-3">Giá gốc</span><input value={f.basePrice.toLocaleString('vi-VN')} onChange={(e) => { setF({ ...f, basePrice: num(e.target.value) }); setSaved(false) }} inputMode="numeric" className={field} /></label>
          <label className="grid gap-1.5"><span className="text-xs text-ink-3">Phụ phí giao gấp</span><input disabled={Boolean(pack)} value={f.rushSurcharge.toLocaleString('vi-VN')} onChange={(e) => { setF({ ...f, rushSurcharge: num(e.target.value) }); setSaved(false) }} inputMode="numeric" className={field} /></label>
          <label className="grid gap-1.5"><span className="text-xs text-ink-3">Lượt sửa miễn phí</span><input type="number" min={0} max={10} value={f.includedRevisions} onChange={(e) => { setF({ ...f, includedRevisions: Math.min(10, Math.max(0, Number(e.target.value))) }); setSaved(false) }} className={field} /></label>
        </div>
        {!pack && <div className="grid gap-2">
          <p className="text-xs text-ink-3">Tùy chọn thêm</p>
          {f.options.map((o, i) => (
            <div key={o.code} className="grid grid-cols-[minmax(0,1fr)_100px_40px] gap-2 items-center">
              <input value={o.label} onChange={(e) => { const opts = [...f.options]; opts[i] = { ...o, label: e.target.value }; setF({ ...f, options: opts }); setSaved(false) }} aria-label="Tên tùy chọn" className="h-8 max-md:h-11 px-2.5 border border-line rounded-r text-[13px] outline-none focus:border-accent" />
              <input value={o.price.toLocaleString('vi-VN')} onChange={(e) => { const opts = [...f.options]; opts[i] = { ...o, price: num(e.target.value) }; setF({ ...f, options: opts }); setSaved(false) }} inputMode="numeric" aria-label={`Giá ${o.label}`} className={field} />
              <Btn aria-label={`Xóa tùy chọn ${o.label}`} title="Xóa tùy chọn" onClick={() => { setF({ ...f, options: f.options.filter((_, at) => at !== i) }); setSaved(false) }}><Icon name="x" /></Btn>
            </div>
          ))}
          <div><Btn disabled={f.options.length >= 30} onClick={() => { setF({ ...f, options: [...f.options, { code: `opt-${crypto.randomUUID().slice(0, 8)}`, label: '', price: 0 }] }); setSaved(false) }}><Icon name="plus" />Thêm tùy chọn</Btn></div>
        </div>}
        <p className="text-xs text-ink-3">{pack ? `Cọc gói SME: ${pack.depositPct}%` : `Cọc theo cài đặt chung: ${db.settings.depositPct}% (đơn dưới ${vnd(db.settings.smallOrder)} trả 100%)`}</p>
        {reason && <p role="alert" className="text-[13px] text-danger-ink">{reason}</p>}
      </fieldset>
      <div hidden={currentTab !== 'brief'}><BriefFormBuilder code={row.code} initial={brief} onSaved={syncApp} /></div>
      {currentTab === 'xem-truoc' && <div className="grid gap-5">
        <div><h2 className="text-sm font-medium">{base.name}</h2><p className="text-sm text-ink-3">{base.desc}</p><ul className="list-disc pl-5 text-sm">{base.deliverables.map((label, i) => <li key={i}>{label}</li>)}</ul></div>
        {brief && <BriefFields form={brief} answers={answers} onChange={setAnswers} customer="" preview kits={[{ id: 'preview', name: 'Thương hiệu mẫu' }]} />}
      <aside className="bg-side rounded-r2 p-4 grid gap-3 content-start">
        <p className="text-xs text-ink-3">Xem trước báo giá đủ tùy chọn</p>
        <QuoteLines price={preview} compact />
        <p className="text-xs text-ink-3">{pack ? `Cọc gói SME: ${pack.depositPct}%` : `Cọc theo cài đặt hiện tại: ${db.settings.depositPct}% (đơn dưới ${vnd(db.settings.smallOrder)} trả 100%)`}</p>
      </aside>
      </div>}
      {error && <p role="alert" className="text-warn text-sm">{error}</p>}
      {saved && !dirty && <p role="status" className="text-sm text-ok">Đã áp dụng cho báo giá mới</p>}
      {!dirty && <p className="text-xs text-ink-3">Chưa có thay đổi giá & tùy chọn.</p>}
      </section>
      <StickySaveBar dirty={dirty} saving={saving} disabledReason={reason} onSave={() => { void save() }} onCancel={() => { setF(baseline); setError('') }} />
    </Page>
  )
}
