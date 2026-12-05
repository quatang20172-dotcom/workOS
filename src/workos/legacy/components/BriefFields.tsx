import { useRef, useState } from 'react'
import { visibleFields, type BriefForm, type BriefAnswers } from '@/workos/lib/brief-form'
import { uploadBriefMedia, getBriefMediaUrl } from '@/workos/actions/brief'
import { Btn, FileInput } from '../ui'

const control = 'w-full border border-line rounded-r px-3 py-2 bg-white text-sm'
export function BriefFields({ form, answers, onChange, errors = {}, customer, kits = [], preview = false, onBusy }: {
  form: BriefForm; answers: BriefAnswers; onChange: (answers: BriefAnswers) => void; errors?: Record<string, string>
  customer: string; kits?: { id: string; name: string }[]; preview?: boolean; onBusy?: (busy: boolean) => void
}) {
  const latestAnswers = useRef(answers)
  latestAnswers.current = answers
  const [uploading, setUploading] = useState('')
  const [uploadError, setUploadError] = useState('')
  const set = (key: string, value: BriefAnswers[string]) => onChange({ ...answers, [key]: value })
  return <div className="grid gap-4">{visibleFields(form, answers).map((field, index) => {
    const id = `brief-${index}-${field.key}`
    const value = answers[field.key]
    return <div key={`${index}-${field.key}`} className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">{field.label}{field.required ? ' *' : ''}</label>
      {field.help && <p id={`${id}-help`} className="text-xs text-ink-3">{field.help}</p>}
      {field.type === 'long_text' ? <textarea id={id} className={control} value={String(value ?? '')} onChange={e => set(field.key, e.target.value)} aria-describedby={`${id}-help ${id}-error`} />
        : field.type === 'multi_choice' ? <fieldset id={id} aria-label={field.label} className="grid gap-2">{field.options?.map(option => <label key={option.value} className="flex gap-2 text-sm"><input type="checkbox" checked={Array.isArray(value) && value.includes(option.value)} onChange={e => set(field.key, e.target.checked ? [...(Array.isArray(value) ? value : []), option.value] : (Array.isArray(value) ? value : []).filter(v => v !== option.value))} />{option.label}</label>)}</fieldset>
          : field.type === 'single_choice' || field.type === 'brand_kit' ? <select id={id} className={control} value={String(value ?? '')} onChange={e => set(field.key, e.target.value)}><option value="">Chọn…</option>{(field.type === 'brand_kit' ? kits.map(k => ({ value: k.id, label: k.name })) : field.options ?? []).map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
            : field.type === 'file' ? <><FileInput id={id} accept={field.accept} disabled={Boolean(uploading) || preview} onChange={async e => {
              const file = e.target.files?.[0]
              if (!file) return
              setUploading(field.key); setUploadError(''); onBusy?.(true)
              try {
                if (file.size > 10 * 1024 * 1024) throw new Error('Tệp tối đa 10 MB.')
                const dataUrl = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error('Không đọc được tệp.')); reader.readAsDataURL(file) })
                const result = await uploadBriefMedia({ customer, dataUrl })
                onChange({ ...latestAnswers.current, [field.key]: result.id })
              } catch (error) { setUploadError(error instanceof Error ? error.message : 'Không tải được tệp.') }
              finally { setUploading(''); onBusy?.(false) }
            }} />{value && <p className="text-xs">Đã tải tư liệu: {String(value)}</p>}{uploading === field.key && <p role="status">Đang tải tệp…</p>}</>
              : <input id={id} className={control} type={field.type === 'short_text' ? 'text' : field.type === 'color' ? 'text' : field.type} value={String(value ?? '')} min={field.min} max={field.max} onChange={e => {
                if (field.type === 'number' && e.target.value === '') { const next = { ...answers }; delete next[field.key]; onChange(next) }
                else set(field.key, field.type === 'number' ? Number(e.target.value) : e.target.value)
              }} />}
      {errors[field.key] && <p id={`${id}-error`} role="alert" className="text-sm text-red-600">{errors[field.key]}</p>}
    </div>
  })}{uploadError && <p role="alert" className="text-red-600 text-sm">{uploadError}</p>}</div>
}

export function BriefSummary({ form, answers, fallback, orderCode }: { form?: BriefForm; answers?: BriefAnswers; fallback: string; orderCode?: string }) {
  const [error, setError] = useState('')
  if (!form || !answers) return <p className="text-sm whitespace-pre-wrap">{fallback}</p>
  return <dl className="grid gap-3">{visibleFields(form, answers).map(field => {
    const value = answers[field.key]
    if (value === undefined || value === '') return null
    const label = (v: string | number) => field.options?.find(o => o.value === v)?.label ?? String(v)
    return <div key={field.key}><dt className="text-xs text-ink-3">{field.label}</dt><dd className="text-sm whitespace-pre-wrap break-words">{field.type === 'file' && orderCode ? <Btn onClick={async () => {
      try { const result = await getBriefMediaUrl(orderCode, String(value)); window.open(result.url, '_blank', 'noopener,noreferrer') }
      catch { setError('Không thể mở tệp. Vui lòng thử lại.') }
    }}>Mở tư liệu</Btn> : Array.isArray(value) ? value.map(label).join(', ') : label(value)}</dd></div>
  })}{error && <div role="alert">{error}</div>}</dl>
}
