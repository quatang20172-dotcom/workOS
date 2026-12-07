import { cloneElement, isValidElement, useId, type InputHTMLAttributes, type ReactElement, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react'

/** One control style for inputs, selects and textareas (height, border, focus ring). */
export const controlClass = 'w-full min-h-11 rounded-r border border-line bg-white px-3 text-ui text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 disabled:bg-soft disabled:text-ink-3 aria-[invalid=true]:border-danger'

type ControlProps = { id?: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }

/** Label + control + hint/error. The control gets the id, description and invalid state wired automatically. */
export function Field({ label, hint, error, required, children, className = '' }: { label: ReactNode; hint?: ReactNode; error?: ReactNode; required?: boolean; children: ReactElement<ControlProps>; className?: string }) {
  const auto = useId()
  const id = (isValidElement(children) && children.props.id) || auto
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [children.props['aria-describedby'], hintId, errorId].filter(Boolean).join(' ') || undefined
  return <div className={`grid gap-1.5 min-w-0 ${className}`}>
    <label htmlFor={id} className="text-ui text-ink-2">{label}{required && <span aria-hidden="true" className="text-danger"> *</span>}</label>
    {cloneElement(children, { id, 'aria-describedby': describedBy, 'aria-invalid': error ? true : children.props['aria-invalid'] })}
    {hint && <p id={hintId} className="text-xs text-ink-3">{hint}</p>}
    {error && <p id={errorId} role="alert" className="text-xs text-danger-ink">{error}</p>}
  </div>
}

export function Input({ className = '', ...p }: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={`${controlClass} ${className}`} />
}
export function Select({ className = '', children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...p} className={`${controlClass} ${className}`}>{children}</select>
}
export function Textarea({ className = '', ...p }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...p} className={`${controlClass} py-2 min-h-20 ${className}`} />
}

/** yyyy-mm-dd (native value) → dd/mm/yyyy (Vietnamese display). */
export function formatDateVi(value: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value)
  return m ? `${m[3]}/${m[2]}/${m[1]}` : ''
}

/**
 * Native date picker that reads dd/mm/yyyy regardless of the browser language.
 * The native control keeps the calendar and keyboard entry; its own (often mm/dd/yyyy) text is hidden until focus.
 */
export function DateInput({ value, className = '', ...p }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'value'> & { value: string }) {
  const shown = formatDateVi(value)
  return <span className={`relative block min-w-0 ${className}`}>
    <input {...p} type="date" lang="vi" value={value} className={`${controlClass} peer text-transparent focus:text-ink [&::-webkit-datetime-edit]:opacity-0 focus:[&::-webkit-datetime-edit]:opacity-100`} />
    <span aria-hidden="true" className={`pointer-events-none absolute inset-y-0 left-3 flex items-center text-ui peer-focus:hidden ${shown ? 'text-ink' : 'text-ink-3'}`}>{shown || 'dd/mm/yyyy'}</span>
  </span>
}

/** Từ ngày – Đến ngày filter (dd/mm/yyyy display, Vietnam calendar days). Empty ends are open. */
export function DateRange({ from, to, onChange, label = 'Khoảng ngày', idPrefix = 'range' }: { from: string; to: string; onChange: (range: { from: string; to: string }) => void; label?: string; idPrefix?: string }) {
  return <fieldset className="flex items-end gap-2 min-w-0 max-sm:grid max-sm:grid-cols-[1fr_1fr_auto]">
    <legend className="sr-only">{label}</legend>
    <label className="grid gap-1 text-xs text-ink-3 min-w-0" htmlFor={`${idPrefix}-from`}>Từ ngày<DateInput id={`${idPrefix}-from`} value={from} max={to || undefined} onChange={e => onChange({ from: e.target.value, to })} className="w-36 max-sm:w-auto" /></label>
    <label className="grid gap-1 text-xs text-ink-3 min-w-0" htmlFor={`${idPrefix}-to`}>Đến ngày<DateInput id={`${idPrefix}-to`} value={to} min={from || undefined} onChange={e => onChange({ from, to: e.target.value })} className="w-36 max-sm:w-auto" /></label>
    {(from || to) && <button type="button" onClick={() => onChange({ from: '', to: '' })} className="min-h-11 px-2 text-ui text-accent hover:underline">Xóa</button>}
  </fieldset>
}
