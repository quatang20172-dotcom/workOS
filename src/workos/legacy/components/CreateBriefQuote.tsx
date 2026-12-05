import { useEffect, useState } from 'react'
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
  return <section className="border border-line rounded-r2 p-5 grid gap-4" aria-label="Tạo yêu cầu mới">
    <h2 className="text-lg">{review ? 'Xem lại yêu cầu' : 'Yêu cầu chi tiết (brief)'}</h2>
    {!review ? <>
      <label className="grid gap-1 text-sm">Dịch vụ<select disabled={uploading || busy} className="border border-line rounded-r p-2 min-h-11" value={code} onChange={e => setCode(e.target.value)}>{choices.map(s => <option key={s.code} value={s.code}>{s.name}</option>)}</select></label>
      <label className="grid gap-1 text-sm">Tên thương hiệu<input className="border border-line rounded-r p-2" maxLength={160} value={brand} onChange={e => setBrand(e.target.value)} /></label>
      {initialDraft && <>
        <p className="text-sm text-ink-3">Đã sao chép brief. Kiểm tra lại câu hỏi theo dịch vụ hiện tại trước khi gửi.</p>
        {form && initialDraft.brief && <details className="text-sm"><summary className="cursor-pointer min-h-11">Xem brief đơn cũ để đối chiếu</summary><p className="whitespace-pre-wrap break-words">{initialDraft.brief}</p></details>}
        <label className="grid gap-1 text-sm">Bộ thương hiệu<select className="border border-line rounded-r p-2 min-h-11" value={brandKit} onChange={e => { setBrandKit(e.target.value); setAnswers(prev => ({ ...prev, ...Object.fromEntries((form?.fields ?? []).filter(f => f.type === 'brand_kit').map(f => [f.key, e.target.value])) })) }}><option value="">Dùng bộ mặc định hiện tại</option>{brandKit && !kits.some(k => k.id === brandKit) && <option value={brandKit}>Bộ cũ không còn hoạt động — chọn lại</option>}{kits.map(k => <option key={k.id} value={k.id}>{k.name}</option>)}</select></label>
      </>}
      {form ? <BriefFields form={form} answers={answers} onChange={values => { setAnswers(values); if (initialDraft) { const field = form.fields.find(f => f.type === 'brand_kit'); if (field) setBrandKit(String(values[field.key] ?? '')) } }} errors={errors} customer={customer.id} kits={kits} onBusy={setUploading} /> : <label className="grid gap-1">Mô tả yêu cầu<textarea className="border border-line rounded-r p-2" value={legacy} maxLength={4000} onChange={e => setLegacy(e.target.value)} /></label>}
      <label className="text-sm flex gap-2"><input type="checkbox" checked={draft} onChange={e => { setDraft(e.target.checked); if (!e.target.checked) { try { localStorage.removeItem(storageKey) } catch { setError('Không thể xóa nháp.') } } }} />Lưu nháp trên thiết bị này (có thể chứa thông tin riêng tư)</label>
    </> : <><p className="text-sm">{service?.name} · {brand}</p><BriefSummary form={form} answers={answers} fallback={legacy} /></>}
    {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    <div className="flex flex-wrap gap-2">
      <Btn disabled={busy || uploading} onClick={review ? () => setReview(false) : onClose}>{review ? 'Quay lại' : closeLabel}</Btn>
      <Btn kind="primary" disabled={busy || uploading || ready !== readyKey} onClick={async () => {
        setError('')
        if (initialDraft && brandKit && !kits.some(k => k.id === brandKit)) { setError('Bộ thương hiệu cũ không còn hoạt động. Vui lòng chọn lại.'); return }
        if (!brand.trim()) { setError('Vui lòng nhập tên thương hiệu.'); return }
        const nextErrors = form ? validateBrief(form, answers) : {}
        setErrors(nextErrors)
        if (Object.keys(nextErrors).length || (!form && !legacy.trim())) { setError('Vui lòng hoàn tất các câu hỏi.'); return }
        if (!review) { setReview(true); return }
        setBusy(true)
        try {
          const quoteCode = requestCode
          const result = await persistQuote({ code: quoteCode, serviceCode: code, brand, ...(initialDraft && brandKit ? { brandKit } : {}), brief: form ? 'Brief theo dịch vụ' : legacy, ...(form ? { briefAnswers: cleanBriefAnswers(form, answers), briefFormVersion: form.version } : {}), options: [], rush: false })
          if (!result.ok) { setError(result.error); setReview(false); return }
          try { localStorage.removeItem(storageKey) } catch { /* Submission succeeded even if storage is unavailable. */ }
          setDraft(false); await syncApp(); if (onCreated) onCreated(quoteCode); else { navigate(`/app/bao-gia/${quoteCode}`); onClose() }
        } catch (e) { setError(e instanceof Error ? e.message : 'Không thể gửi yêu cầu.'); setReview(false) }
        finally { setBusy(false) }
      }}>{busy ? 'Đang gửi…' : review ? 'Gửi yêu cầu báo giá' : 'Xem lại'}</Btn>
    </div>
  </section>
}
