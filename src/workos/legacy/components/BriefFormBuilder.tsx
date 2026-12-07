import { useRef, useState } from 'react'
import { briefFieldTypes, briefFormSchema, type BriefAnswers, type BriefForm } from '@/workos/lib/brief-form'
import { saveServiceBriefForm } from '@/workos/actions/brief'
import { BriefFields } from './BriefFields'
import { Btn, StickySaveBar } from '../ui'

const typeLabels: Record<BriefForm['fields'][number]['type'], string> = { short_text: 'Văn bản ngắn', long_text: 'Văn bản dài', single_choice: 'Chọn một', multi_choice: 'Chọn nhiều', number: 'Số', date: 'Ngày', url: 'Liên kết', file: 'Tệp riêng tư', color: 'Màu sắc', brand_kit: 'Bộ thương hiệu' }
const control = 'border border-line rounded-r px-2 py-2 bg-white text-sm w-full'
export default function BriefFormBuilder({ code, initial, onSaved }: { code: string; initial?: BriefForm; onSaved: () => Promise<unknown> }) {
  const [form, setForm] = useState<BriefForm>(initial ?? { version: 0, fields: [] })
  const [baseline, setBaseline] = useState(form)
  const dirty = JSON.stringify(form) !== JSON.stringify(baseline)
  const validation = briefFormSchema.safeParse({ ...form, version: form.version + 1 })
  const disabledReason = validation.success ? undefined : validation.error.issues.map(issue => issue.message).join(' ')
  const [answers, setAnswers] = useState<BriefAnswers>({})
  const [preview, setPreview] = useState(false)
  const [busy, setBusy] = useState(false)
  const inFlight = useRef(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const update = (at: number, patch: Partial<BriefForm['fields'][number]>) => { setMessage(''); setForm({ ...form, fields: form.fields.map((f, i) => i === at ? { ...f, ...patch } : f) }) }
  const move = (at: number, to: number) => { const fields = [...form.fields]; [fields[at], fields[to]] = [fields[to], fields[at]]; setForm({ ...form, fields }) }
  return <div className="grid gap-3 border-t border-line pt-4">
    <h3 className="text-sm font-medium">Form brief · phiên bản {form.version}</h3>
    {preview ? <BriefFields form={form} answers={answers} onChange={setAnswers} customer="" preview kits={[{ id: 'preview', name: 'Thương hiệu mẫu' }]} /> : form.fields.map((f, i) => <fieldset key={i} className="border border-line rounded-r p-3 grid gap-2" disabled={busy}>
      <legend className="text-xs">Câu hỏi {i + 1}</legend>
      <details><summary className="text-xs cursor-pointer">Nâng cao</summary><label className="text-xs grid gap-1">Key (a-z, 0-9, _)<input className={control} value={f.key} onChange={e => update(i, { key: e.target.value })} /></label></details>
      <label className="text-xs grid gap-1">Nhãn<input className={control} value={f.label} onChange={e => update(i, { label: e.target.value })} /></label>
      <label className="text-xs grid gap-1">Hướng dẫn<input className={control} value={f.help ?? ''} onChange={e => update(i, { help: e.target.value })} /></label>
      <label className="text-xs grid gap-1">Loại<select className={control} value={f.type} onChange={e => update(i, { type: e.target.value as typeof f.type })}>{briefFieldTypes.map(t => <option key={t} value={t}>{typeLabels[t]}</option>)}</select></label>
      <label className="flex gap-2 text-sm"><input type="checkbox" checked={f.required} onChange={e => update(i, { required: e.target.checked })} />Bắt buộc</label>
      {['single_choice', 'multi_choice'].includes(f.type) && <label className="text-xs grid gap-1">Lựa chọn (mỗi dòng: giá trị|nhãn)<textarea className={control} value={(f.options ?? []).map(o => `${o.value}|${o.label}`).join('\n')} onChange={e => update(i, { options: e.target.value.split('\n').map(line => { const [value, ...label] = line.split('|'); return { value, label: label.join('|') || value } }) })} /></label>}
      <div className="grid grid-cols-2 gap-2">{(['min', 'max'] as const).map(k => <label className="text-xs grid gap-1" key={k}>{k === 'min' ? 'Tối thiểu' : 'Tối đa'}<input type="number" className={control} value={f[k] ?? ''} onChange={e => update(i, { [k]: e.target.value === '' ? undefined : Number(e.target.value) })} /></label>)}</div>
      {f.type === 'file' && <label className="text-xs grid gap-1">MIME cho phép (phân cách dấu phẩy)<input className={control} value={f.accept ?? ''} onChange={e => update(i, { accept: e.target.value })} /></label>}
      <label className="text-xs grid gap-1">Chỉ hiện khi<select className={control} value={f.showIf?.field ?? ''} onChange={e => update(i, { showIf: e.target.value ? { field: e.target.value, operator: 'equals', value: '' } : undefined })}><option value="">Luôn hiển thị</option>{form.fields.filter((_, at) => at !== i).map((parent, at) => <option key={at} value={parent.key}>{parent.label || parent.key}</option>)}</select></label>
      {f.showIf && <div className="grid grid-cols-2 gap-2"><label className="text-xs grid gap-1">So sánh<select className={control} value={f.showIf.operator} onChange={e => update(i, { showIf: { ...f.showIf!, operator: e.target.value as 'equals' | 'not_equals' | 'includes' } })}><option value="equals">Bằng</option><option value="not_equals">Khác</option><option value="includes">Có chứa</option></select></label><label className="text-xs grid gap-1">Giá trị<input className={control} value={String(f.showIf.value)} onChange={e => update(i, { showIf: { ...f.showIf!, value: form.fields.find(p => p.key === f.showIf?.field)?.type === 'number' ? Number(e.target.value) : e.target.value } })} /></label></div>}
      <div className="flex gap-2"><Btn disabled={i === 0} onClick={() => move(i, i - 1)}>Lên</Btn><Btn disabled={i === form.fields.length - 1} onClick={() => move(i, i + 1)}>Xuống</Btn><Btn onClick={() => setForm({ ...form, fields: form.fields.filter((_, at) => at !== i) })}>Xóa</Btn></div>
    </fieldset>)}
    <div className="flex flex-wrap gap-2">
      {!preview && <Btn disabled={busy || form.fields.length >= 50} onClick={() => setForm({ ...form, fields: [...form.fields, { key: `field_${crypto.randomUUID().slice(0, 8)}`, label: 'Câu hỏi mới', type: 'short_text', required: false }] })}>Thêm câu hỏi</Btn>}
      <Btn disabled={busy} onClick={() => setPreview(!preview)}>{preview ? 'Sửa form' : 'Xem trước như khách'}</Btn>
    </div>
    <StickySaveBar dirty={dirty} saving={busy} disabledReason={disabledReason} onCancel={() => { setForm(baseline); setError('') }} onSave={() => { void (async () => {
      if (inFlight.current || !dirty || !validation.success) return
      inFlight.current = true
      setError(''); setMessage(''); setBusy(true)
      try {
        const saved = await saveServiceBriefForm(code, validation.data)
        setForm(saved); setBaseline(saved)
        await onSaved(); setMessage('Đã lưu form cho yêu cầu mới.')
      } catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được form.') }
      finally { inFlight.current = false; setBusy(false) }
    })() }} />
    {error && <p role="alert" className="text-danger-ink text-sm">{error}</p>}{message && <p role="status" className="text-sm">{message}</p>}
  </div>
}
