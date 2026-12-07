import { shareBriefDraft } from '@/workos/actions/brief'
import { useEffect, useId, useRef, useState } from 'react'
import { listBrandKits } from '@/workos/actions/brand'
import { persistQuote } from '@/workos/actions/commerce'
import { validateBrief, cleanBriefAnswers, type BriefAnswers } from '@/workos/lib/brief-form'
import { CATALOG } from '../lib/catalog'
import { useMine, useStore } from '../store'
import { navigate } from '../router'
import { Btn } from '../ui'
import { BriefFields, BriefSummary } from './BriefFields'

export type RepeatBrief = { serviceCode: string; brand: string; brief: string; brandKit: string; briefAnswers: BriefAnswers }

export default function CreateBriefQuote({ onClose, serviceCode, onCreated, initialDraft, closeLabel = 'Đóng' }: { onClose: () => void; initialDraft?: RepeatBrief; serviceCode?: string; onCreated?: (code: string) => void; closeLabel?: string }) {
  const prefix = useId()
  const root = useRef<HTMLElement>(null)
  const { customer } = useMine()
  const { db, syncApp } = useStore()
  const [code, setCode] = useState(serviceCode ?? CATALOG[0]?.code ?? '')
  const [brand, setBrand] = useState(customer.name)
  const [answers, setAnswers] = useState<BriefAnswers>({})
  const [legacy, setLegacy] = useState('')
  const [brandKit, setBrandKit] = useState(initialDraft?.brandKit ?? '')
  const [review, setReview] = useState(false)
  const [draft, setDraft] = useState(false)
  const [ready, setReady] = useState('')
  const [kits, setKits] = useState<{ id: string; name: string }[]>([])
  const [shareNotice, setShareNotice] = useState('')
  const [error, setError] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const service = CATALOG.find(s => s.code === code)
  // Pre-selected service (e.g. the package suggested after onboarding) stays editable: customers can switch service here.
  const choices = CATALOG.filter(s => s.code === code || !(db.catalog ?? []).length || (db.catalog ?? []).some(row => row.code === s.code && row.active))
  const form = service?.briefForm
  const storageKey = `workos:brief:${customer.id}:${code}`
  const readyKey = `${storageKey}:${form?.version ?? 0}`
  const [requestCode] = useState(() => `BG-${crypto.randomUUID().slice(0, 8).toUpperCase()}`)
  useEffect(() => {
    let alive = true
    listBrandKits(customer.id).then(rows => { if (alive) setKits(rows.filter(k => k.status === 'active')) }).catch(() => { if (alive) setError('Không tải được bộ thương hiệu. Vui lòng đóng và mở lại form.') })
    return () => { alive = false }
  }, [customer.id])
  useEffect(() => {
    setReady(''); setBrand(customer.name); setAnswers(customer.goal7Days ? { goal: customer.goal7Days } : {}); setLegacy(''); setReview(false); setDraft(false); setErrors({})
    try {
      if (initialDraft && code === initialDraft.serviceCode) {
        setBrand(initialDraft.brand); setAnswers({ ...structuredClone(initialDraft.briefAnswers), ...Object.fromEntries((form?.fields ?? []).filter(f => f.type === 'brand_kit' && initialDraft.brandKit).map(f => [f.key, initialDraft.brandKit])) }); setLegacy(initialDraft.brief); setBrandKit(initialDraft.brandKit)
        setReady(readyKey); return
      }
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
      if (saved && saved.version === form?.version) { setAnswers(saved.answers ?? {}); setBrand(saved.brand ?? customer.name); setLegacy(saved.legacy ?? ''); setDraft(true) }
    } catch { setError('Không khôi phục được nháp cục bộ.') }
    setReady(readyKey)
  }, [storageKey, readyKey, form?.version, customer.name, customer.goal7Days, initialDraft, code])
  useEffect(() => {
    if (ready !== readyKey || !draft) return
    try { localStorage.setItem(storageKey, JSON.stringify({ version: form?.version, brand, answers, legacy })) }
    catch { setError('Trình duyệt không cho lưu nháp.') }
  }, [ready, readyKey, draft, storageKey, form?.version, brand, answers, legacy])
  useEffect(() => {
    if (!error) return
    const invalid = root.current?.querySelector<HTMLElement>('[aria-invalid="true"]')
    const target = invalid?.matches('fieldset') ? invalid.querySelector<HTMLElement>('input, select, textarea') : invalid
    ;(target ?? root.current?.querySelector<HTMLElement>('[role="alert"]'))?.focus()
  }, [error, errors, review])
  return <section ref={root} className="border border-line rounded-r2 p-5 grid gap-4" aria-label="Tạo yêu cầu mới">
    <h2 className="text-lg">{review ? 'Xem lại yêu cầu' : 'Yêu cầu chi tiết (brief)'}</h2>
    {!review ? <>
      <label className="grid gap-1 text-sm">Dịch vụ<select disabled={uploading || busy} className="border border-line rounded-r p-2 min-h-11" value={code} onChange={e => setCode(e.target.value)}>{choices.map(s => <option key={s.code} value={s.code}>{s.name}</option>)}</select></label>
      <label className="grid gap-1 text-sm">Tên thương hiệu<input aria-invalid={Boolean(errors._brand)} aria-describedby={errors._brand ? `${prefix}-brand-error` : undefined} className="border border-line rounded-r p-2" maxLength={160} value={brand} onChange={e => setBrand(e.target.value)} />{errors._brand && <span id={`${prefix}-brand-error`} className="text-danger-ink">{errors._brand}</span>}</label>
      {initialDraft && <>
        <p className="text-sm text-ink-3">Đã sao chép brief. Kiểm tra lại câu hỏi theo dịch vụ hiện tại trước khi gửi.</p>
        {form && initialDraft.brief && <details className="text-sm"><summary className="cursor-pointer min-h-11">Xem brief đơn cũ để đối chiếu</summary><p className="whitespace-pre-wrap break-words">{initialDraft.brief}</p></details>}
        <label className="grid gap-1 text-sm">Bộ thương hiệu<select aria-invalid={Boolean(errors._kit)} aria-describedby={errors._kit ? `${prefix}-kit-error` : undefined} className="border border-line rounded-r p-2 min-h-11" value={brandKit} onChange={e => { setBrandKit(e.target.value); setAnswers(prev => ({ ...prev, ...Object.fromEntries((form?.fields ?? []).filter(f => f.type === 'brand_kit').map(f => [f.key, e.target.value])) })) }}><option value="">Dùng bộ mặc định hiện tại</option>{brandKit && !kits.some(k => k.id === brandKit) && <option value={brandKit}>Bộ cũ không còn hoạt động — chọn lại</option>}{kits.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}</select>{errors._kit && <span id={`${prefix}-kit-error`} className="text-danger-ink">{errors._kit}</span>}</label>
      </>}
      {form ? <BriefFields form={form} answers={answers} onChange={values => { setAnswers(values); if (initialDraft) { const field = form.fields.find(f => f.type === 'brand_kit'); if (field) setBrandKit(String(values[field.key] ?? '')) } }} errors={errors} customer={customer.id} kits={kits} onBusy={setUploading} /> : <div className="grid gap-1"><label className="grid gap-1">Mô tả yêu cầu<textarea aria-invalid={Boolean(errors._legacy)} aria-describedby={errors._legacy ? `${prefix}-legacy-error` : undefined} className="border border-line rounded-r p-2" value={legacy} maxLength={4000} onChange={e => setLegacy(e.target.value)} /></label>{errors._legacy && <span id={`${prefix}-legacy-error`} className="text-danger-ink">{errors._legacy}</span>}</div>}
      <label className="text-sm flex gap-2"><input type="checkbox" checked={draft} onChange={e => { setDraft(e.target.checked); if (!e.target.checked) { try { localStorage.removeItem(storageKey) } catch { setError('Không thể xóa nháp.') } } }} />Lưu nháp trên thiết bị này (có thể chứa thông tin riêng tư)</label>
    </> : <><p className="text-sm">{service?.name} · {brand}</p><BriefSummary form={form} answers={answers} fallback={legacy} /></>}
    <div className="grid gap-2 border-t border-line pt-3"><p className="text-xs text-ink-3">Bạn có thể chia sẻ brief chưa hoàn tất để Studio xem ở Yêu cầu mới. Thao tác này chưa tạo báo giá hay bắt đầu sản xuất.</p><div className="flex flex-wrap gap-2">{[true, false].map(active => <Btn key={String(active)} disabled={busy || uploading || ready !== readyKey} onClick={async () => {
      setBusy(true); setError(''); setShareNotice('')
      try {
        const text = [legacy, ...(form?.fields ?? []).flatMap(field => { const value = answers[field.key]; return value === undefined || value === '' ? [] : [`${field.label}: ${Array.isArray(value) ? value.join(', ') : String(value)}`] })].filter(Boolean).join('\n')
        await shareBriefDraft({ serviceCode: code, code: requestCode, brand, brief: text, active })
        setShareNotice(active ? 'Đã chia sẻ brief nháp với Studio. Bạn có thể tiếp tục sửa và gửi lại bản cập nhật.' : 'Đã thu hồi brief nháp đã chia sẻ cho dịch vụ này.')
      } catch (e) { setError(e instanceof Error ? e.message : 'Không chia sẻ được brief. Bạn hãy thử lại.') }
      finally { setBusy(false) }
    }}>{active ? 'Chia sẻ brief nháp với Studio' : 'Thu hồi brief đã chia sẻ'}</Btn>)}</div><p role="status" className="text-sm">{shareNotice}</p></div>
    {error && <p role="alert" tabIndex={-1} className="text-sm text-danger-ink">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <Btn disabled={busy || uploading} onClick={review ? () => setReview(false) : onClose}>{review ? 'Quay lại' : closeLabel}</Btn>
      <Btn kind="primary" disabled={busy || uploading || ready !== readyKey} onClick={async () => {
        setError('')
        const nextErrors: Record<string, string> = form ? validateBrief(form, answers) : legacy.trim() ? {} : { _legacy: 'Bạn hãy mô tả yêu cầu.' }
        if (!brand.trim()) nextErrors._brand = 'Bạn hãy nhập tên thương hiệu.'
        const invalidKit = initialDraft && brandKit && !kits.some(k => k.id === brandKit)
        if (invalidKit) nextErrors._kit = 'Bạn hãy chọn lại bộ thương hiệu.'
        setErrors(nextErrors)
        if (Object.keys(nextErrors).length) {
          setError(invalidKit ? 'Bộ thương hiệu cũ không còn hoạt động. Vui lòng chọn lại.' : !brand.trim() ? 'Vui lòng nhập tên thương hiệu.' : 'Vui lòng hoàn tất các câu hỏi.')
          setReview(false)
          return
        }
        if (!review) { setReview(true); return }
        setBusy(true)
        try {
          const quoteCode = requestCode
          const result = await persistQuote({ code: quoteCode, serviceCode: code, brand, ...(initialDraft && brandKit ? { brandKit } : {}), brief: form ? 'Brief theo dịch vụ' : legacy, ...(form ? { briefAnswers: cleanBriefAnswers(form, answers), briefFormVersion: form.version } : {}), options: [], rush: false })
          if (!result.ok) { setError(result.error); setReview(false); return }
          try { localStorage.removeItem(storageKey) } catch { /* Submission succeeded even if storage is unavailable. */ }
          setDraft(false); void syncApp().catch(() => undefined); if (onCreated) onCreated(quoteCode); else { navigate(`/app/bao-gia/${quoteCode}`); onClose() }
        } catch (e) { setError(e instanceof Error ? e.message : 'Không thể gửi yêu cầu.'); setReview(false) }
        finally { setBusy(false) }
      }}>{busy ? 'Đang gửi…' : review ? 'Gửi yêu cầu báo giá' : 'Xem lại'}</Btn>
    </div>
  </section>
}
