import { useDialogFocus } from './lib/use-dialog-focus'
import { createContext, useContext, useId, useRef, useState, type ChangeEvent, type InputHTMLAttributes, type ReactNode } from 'react'
import { personas } from './lib/catalog'
import type { Tone } from './store'
import { Button, type ButtonVariant } from './ui/Button'
import { StatusBadge } from './ui/StatusBadge'
import { legacyTone } from './lib/status'

export { Button, IconBtn, buttonClass, type ButtonVariant } from './ui/Button'
export { StatusBadge } from './ui/StatusBadge'
export { FilterChips, type FilterChip } from './ui/FilterChips'
export { Field, Input, Select, Textarea, DateInput, DateRange, controlClass, formatDateVi } from './ui/Field'
export { ActionMenu, type MenuItem } from './ui/ActionMenu'
export { DataTable, type DataColumn, type TableSort } from './ui/DataTable'
export { AsyncState, LoadingState, EmptyState, ErrorState, useLoadTimeout, LOAD_TIMEOUT_MS } from './ui/AsyncState'
export { ConfirmDialog } from './ui/ConfirmDialog'

const paths: Record<string, ReactNode> = {
  search: <><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></>,
  bell: <><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></>,
  plus: <><path d="M5 12h14" /><path d="M12 5v14" /></>,
  grid: <><rect width="7" height="9" x="3" y="3" rx="1" /><rect width="7" height="5" x="14" y="3" rx="1" /><rect width="7" height="9" x="14" y="12" rx="1" /><rect width="7" height="5" x="3" y="16" rx="1" /></>,
  chat: <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />,
  pulse: <path d="M22 12h-4l-3 9L9 3l-3 9H2" />,
  eye: <><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></>,
  card: <><rect width="20" height="14" x="2" y="5" rx="2" /><path d="M2 10h20" /></>,
  box: <><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" /><path d="m3.3 7 8.7 5 8.7-5" /><path d="M12 22V12" /></>,
  spark: <path d="M12 3l1.9 5.8L20 10l-6.1 1.2L12 17l-1.9-5.8L4 10l6.1-1.2Z" />,
  send: <><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></>,
  clip: <path d="m21.4 11-8.6 8.6a6 6 0 0 1-8.5-8.5l8.6-8.6a4 4 0 0 1 5.7 5.7l-8.6 8.6a2 2 0 0 1-2.8-2.8l8-8" />,
  check: <path d="M20 6 9 17l-5-5" />,
  copy: <><rect width="14" height="14" x="8" y="8" rx="2" /><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" /></>,
  clock: <><circle cx="12" cy="12" r="10" /><path d="M12 6v6l4 2" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  pin: <><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></>,
  x: <><path d="M18 6 6 18" /><path d="m6 6 12 12" /></>,
  arrow: <><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></>,
  back: <path d="m15 18-6-6 6-6" />,
  down: <path d="m6 9 6 6 6-6" />,
  shield: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />,
  file: <><path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z" /><path d="M14 2v5h6" /></>,
  phone: <><rect width="14" height="20" x="5" y="2" rx="2" /><path d="M12 18h.01" /></>,
  mic: <><rect x="9" y="2" width="6" height="12" rx="3" /><path d="M5 10a7 7 0 0 0 14 0" /><path d="M12 17v5" /><path d="M8 22h8" /></>,
  camera: <><path d="M14.5 4 16 7h3a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h3l1.5-3Z" /><circle cx="12" cy="13" r="3.5" /></>,
  region: <><path d="M4 9V4h5" /><path d="M15 4h5v5" /><path d="M20 15v5h-5" /><path d="M9 20H4v-5" /></>,
  desktop: <><rect x="2" y="3" width="20" height="14" rx="2" /><path d="M8 21h8" /><path d="M12 17v4" /></>,
  tablet: <><rect x="5" y="2" width="14" height="20" rx="2" /><path d="M12 18h.01" /></>,
  refresh: <><path d="M21 12a9 9 0 0 1-15.5 6.3L3 16" /><path d="M3 12a9 9 0 0 1 15.5-6.3L21 8" /><path d="M21 3v5h-5" /><path d="M3 21v-5h5" /></>,
  more: <><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></>,
  collapse: <><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M9 3v18" /><path d="m16 15-3-3 3-3" /></>,
  expand: <><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M9 3v18" /><path d="m14 9 3 3-3 3" /></>,
  logout: <><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5" /><path d="M21 12H9" /></>,
  key: <><circle cx="7.5" cy="15.5" r="5.5" /><path d="m21 2-9.6 9.6" /><path d="m15.5 7.5 3 3L22 7l-3-3" /></>,
  split: <><rect width="18" height="18" x="3" y="3" rx="2" /><path d="M12 3v18" /></>,
}

export function Icon({ name, size = 16, className = '' }: { name: keyof typeof paths | string; size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" className={`flex-none ${className}`} fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round">
      {paths[name]}
    </svg>
  )
}

/** Legacy action button: `ghost` is the bordered secondary style and `plain` the borderless one. New code may use Button. */
export function Btn({ kind = 'ghost', size = 'm', ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'primary' | 'ghost' | 'plain' | 'secondary' | 'danger' | 'link'; size?: 's' | 'm' | 'l' }) {
  const variant: ButtonVariant = kind === 'ghost' ? 'secondary' : kind === 'plain' ? 'ghost' : kind
  return <Button variant={variant} size={size} {...p} />
}

/** Legacy dot status; renders the shared StatusBadge so status looks the same everywhere. */
export function StatusDot({ status, children }: { status: Tone; children: ReactNode }) {
  return <StatusBadge tone={legacyTone[status]}>{children}</StatusBadge>
}

export function Avatar({ id, size = 28 }: { id?: string | null; size?: number }) {
  const p = id && id in personas ? personas[id as keyof typeof personas] : null
  if (p) return <img src={p.img} alt="" width={size} height={size} className="rounded-full object-cover flex-none" style={{ width: size, height: size }} />
  return (
    <span className="rounded-full bg-ink text-white grid place-items-center flex-none" style={{ width: size, height: size }}>
      <Icon name="spark" size={Math.round(size * 0.46)} />
    </span>
  )
}

export function AIBadge() {
  return <span className="font-mono text-[11px] text-ink-3 border border-line rounded px-1 leading-4">AI</span>
}

export function Box({ title, count, action, children, className = '' }: { title?: ReactNode; count?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`border border-line rounded-r2 min-w-0 bg-white ${className}`}>
      {title && (
        <header className="flex items-baseline gap-2 px-4 py-3 border-b border-line">
          <h2 className="text-sm">{title}</h2>
          {count != null && <span className="text-[13px] text-ink-3 tabular-nums">{count}</span>}
          {action && <div className="ml-auto">{action}</div>}
        </header>
      )}
      {children}
    </section>
  )
}

export function Bar({ pct }: { pct: number }) {
  return (
    <div className="flex items-center gap-2.5 min-w-[120px]">
      <div className="flex-1 h-1 rounded-sm bg-hover overflow-hidden">
        <i className="block h-full rounded-sm bg-accent transition-[width] duration-700" style={{ width: `${pct}%` }} />
      </div>
      <span className="font-mono text-xs text-ink-3 w-9 text-right">{pct}%</span>
    </div>
  )
}

type EmptyProps = { text: string } & ({ cta: ReactNode; hint?: string } | { cta?: never; hint: string })

export function Empty({ text, cta, hint }: EmptyProps) {
  return (
    <div className="p-4 grid justify-items-start gap-2 text-[13px] text-ink-3">
      <p>{text}</p>
      {cta}
      {hint && <p>{hint}</p>}
    </div>
  )
}

export function SkRows({ n = 3 }: { n?: number }) {
  return (
    <div aria-busy="true" aria-label="Đang tải">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3">
          <span className="sk size-7 rounded-full" />
          <div className="flex-1 grid gap-[7px]">
            <span className="sk h-3 w-2/5" />
            <span className="sk h-2.5 w-3/5" />
          </div>
        </div>
      ))}
    </div>
  )
}

// Inside a HubPage the hub name is the page h1, so screen titles render as h2 — and are hidden when they only repeat the hub or tab name.
type HubHeading = { inHub: boolean; names: string[] }
const HubHeadingContext = createContext<HubHeading>({ inHub: false, names: [] })
const headingKey = (v: unknown) => typeof v === 'string' ? v.replace(/\s*\(\d+\)\s*$/, '').replace(/&/g, 'và').trim().toLowerCase() : null

export function PageHead({ title, sub, end, back, level }: { title: ReactNode; sub?: ReactNode; end?: ReactNode; back?: () => void; level?: 1 | 2 }) {
  const hub = useContext(HubHeadingContext)
  const key = headingKey(title)
  const repeatsHub = hub.inHub && level === undefined && key !== null && hub.names.includes(key)
  const heading = repeatsHub ? null : level === 2 ? <h2 className="text-sm font-medium">{title}</h2> : level === 1 || !hub.inHub ? <h1 className="text-xl">{title}</h1> : <h2 className="text-base">{title}</h2>
  if (repeatsHub && !sub && !end && !back) return null
  return (
    <div className="flex items-end max-sm:items-start gap-4 max-sm:gap-3 flex-wrap max-sm:flex-nowrap">
      <div className="min-w-0 max-sm:flex-1">
        {back && (
          <button type="button" onClick={back} className="inline-flex items-center gap-1 text-ui text-ink-3 hover:text-ink mb-1.5 -ml-1 min-h-11">
            <Icon name="back" size={14} /> Quay lại
          </button>
        )}
        {heading}
        {sub && <p className="text-ui text-ink-3 mt-0.5">{sub}</p>}
      </div>
      {end && <div className="ml-auto flex flex-wrap justify-end gap-2 max-sm:shrink-0 max-sm:max-w-[55%]">{end}</div>}
    </div>
  )
}

export const vnd = (n: number) => n.toLocaleString('vi-VN') + 'đ'
export function when(t: number) {
  return new Date(t).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}
export const day = (t: number) => new Date(t).toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', day: '2-digit', month: '2-digit', year: 'numeric' })
export function left(ms: number) {
  if (ms <= 0) return 'đã hết hạn'
  const h = Math.floor(ms / 3600_000), m = Math.floor((ms % 3600_000) / 60_000)
  return h ? `còn ${h} giờ ${m} phút` : `còn ${m} phút`
}

/** 1 ngày 4 giờ / 3 giờ 20 phút — readable instead of decimal hours. */
export function duration(ms: number) {
  const totalMin = Math.round(ms / 60000), d = Math.floor(totalMin / 1440), h = Math.floor((totalMin % 1440) / 60), m = totalMin % 60
  return d ? `${d} ngày${h ? ` ${h} giờ` : ''}` : h ? `${h} giờ${m ? ` ${m} phút` : ''}` : `${m} phút`
}

export function Modal({ title, children, onClose, wide = false }: { title: ReactNode; children: ReactNode; onClose: () => void; wide?: boolean }) {
  const ref = useDialogFocus(onClose)
  const titleId = useId()
  return (
    <div className="fixed inset-0 z-[90] grid place-items-center p-4 max-sm:p-0 max-sm:place-items-end bg-ink/40" onClick={onClose}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className={`enter w-full ${wide ? 'max-w-[560px]' : 'max-w-[420px]'} max-sm:max-w-none bg-background border border-line rounded-r2 max-sm:rounded-b-none max-sm:rounded-t-[14px] max-sm:border-x-0 max-sm:border-b-0 p-5 max-sm:px-4 max-sm:pb-[calc(16px+env(safe-area-inset-bottom))] grid gap-4 relative max-h-[90dvh] overflow-auto overscroll-contain max-sm:[&_.justify-end>button]:flex-1`} onClick={(e) => e.stopPropagation()}>
        <button type="button" aria-label="Đóng" onClick={onClose} className="absolute top-2 right-2 size-10 max-md:size-11 grid place-items-center rounded-r text-ink-3 hover:bg-soft"><Icon name="x" /></button>
        <h2 id={titleId} className="text-base pr-8">{title}</h2>
        {children}
      </div>
    </div>
  )
}

/** Tabs: `underline` for page sections, `segmented` for view switches. Give items an `href` for URL-synced tabs. */
export function Tabs<T extends string>({ value, items, onChange, variant = 'underline', label }: { value: T; items: { id: T; label: ReactNode; href?: string; count?: number }[]; onChange?: (v: T) => void; variant?: 'underline' | 'segmented'; label?: string }) {
  const linked = items.some(i => i.href)
  const cls = (on: boolean) => variant === 'segmented'
    ? `shrink-0 inline-flex items-center gap-1.5 min-h-9 max-md:min-h-11 px-3 rounded-r text-ui whitespace-nowrap ${on ? 'bg-white text-ink font-medium shadow-sm' : 'text-ink-2 hover:text-ink'}`
    : `relative shrink-0 inline-flex items-center gap-1.5 pb-2.5 pt-1 text-ui whitespace-nowrap min-h-9 max-md:min-h-11 ${on ? 'text-ink font-medium after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:bg-accent' : 'text-ink-3 hover:text-ink'}`
  const wrap = variant === 'segmented' ? 'inline-flex gap-0.5 p-0.5 rounded-r bg-soft overflow-x-auto no-scrollbar max-w-full' : 'flex gap-5 max-md:gap-4 border-b border-line overflow-x-auto no-scrollbar'
  const content = (i: { label: ReactNode; count?: number }) => <>{i.label}<CountBadge count={i.count} /></>
  if (linked) return <nav aria-label={label ?? 'Các mục'} className={wrap}>{items.map(i => <a key={i.id} href={i.href} aria-current={value === i.id ? 'page' : undefined} onClick={() => onChange?.(i.id)} className={cls(value === i.id)}>{content(i)}</a>)}</nav>
  return (
    <div role="tablist" aria-label={label} className={wrap}>
      {items.map((i) => (
        <button key={i.id} role="tab" type="button" aria-selected={value === i.id} onClick={() => onChange?.(i.id)} className={cls(value === i.id)}>{content(i)}</button>
      ))}
    </div>
  )
}

export const Page = ({ children, max = 1280 }: { children: ReactNode; max?: number }) => (
  <div className="px-8 pt-7 pb-14 max-md:px-4 max-md:pt-4 flex flex-col gap-7 max-md:gap-5 w-full min-w-0 [overflow-wrap:anywhere] mx-auto" style={{ maxWidth: Math.max(max, 1280) }}>{children}</div>
)

export function CountBadge({ count = 0 }: { count?: number }) {
  return count > 0 ? <span className="rounded-full bg-hover px-2 py-0.5 text-xs tabular-nums">{count}</span> : null
}

export function SectionTabs({ base, tabs, value }: { base: string; tabs: { slug: string; label: string; count?: number }[]; value: string }) {
  return <nav aria-label="Các mục trong trang" className="flex gap-1 overflow-x-auto no-scrollbar border-b border-line px-4 max-md:px-2">
    {tabs.map(tab => <a key={tab.slug} href={base + '/' + tab.slug} aria-current={value === tab.slug ? 'page' : undefined}
      className={`min-h-11 shrink-0 whitespace-nowrap inline-flex items-center gap-2 px-3 border-b-2 text-[13px] ${value === tab.slug ? 'border-accent text-accent' : 'border-transparent text-ink-2'}`}>
      {tab.label}<CountBadge count={tab.count} />
    </a>)}
  </nav>
}

export function HubPage({ title, base, tabs, value, children }: { title: string; base: string; tabs: { slug: string; label: string; count?: number }[]; value: string; children: ReactNode; hasPageHeading?: boolean }) {
  const tabLabel = tabs.find(tab => tab.slug === value)?.label
  const names = [title, tabLabel].map(headingKey).filter((v): v is string => Boolean(v))
  return <div className="min-w-0">
    <div className="px-4 pt-5 max-md:pt-4 pb-2 max-md:pb-1"><h1 className="text-xl max-md:text-lg">{title}</h1></div>
    <SectionTabs base={base} tabs={tabs} value={value} />
    <HubHeadingContext.Provider value={{ inHub: true, names }}>{children}</HubHeadingContext.Provider>
  </div>
}

/** Native file inputs show browser-language text ("Choose File / No file chosen"); this wraps one with Vietnamese labels. */
export function FileInput({ onChange, className, buttonText = 'Chọn tệp', ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { buttonText?: string }) {
  const ref = useRef<HTMLInputElement>(null)
  const [name, setName] = useState('')
  const change = (e: ChangeEvent<HTMLInputElement>) => { const files = e.target.files; setName(files && files.length ? Array.from(files).map(f => f.name).join(', ') : ''); onChange?.(e) }
  return <span className={`inline-flex items-center gap-2 flex-wrap text-[13px] min-w-0 ${className ?? ''}`}>
    <input ref={ref} type="file" className="sr-only peer" onChange={change} {...rest} />
    <button type="button" tabIndex={-1} aria-hidden="true" disabled={rest.disabled} onClick={() => ref.current?.click()} className="inline-flex items-center min-h-10 px-3 border border-line rounded-r bg-white enabled:hover:bg-soft disabled:opacity-50 peer-focus-visible:ring-2 peer-focus-visible:ring-accent">{buttonText}</button>
    <span className="text-ink-3 [overflow-wrap:anywhere]">{name || 'Chưa chọn tệp'}</span>
  </span>
}


/** Layout row for list screens: [search][filters…][spacer][actions]. Use FilterChips inside `filters`. */
export function ListToolbar({ search, filters, actions }: { search?: ReactNode; filters?: ReactNode; actions?: ReactNode }) {
  return <div className="flex items-center flex-wrap gap-3 max-sm:gap-2 min-w-0"><div className="min-w-0 flex-1 max-sm:basis-full">{search}</div>{filters && <div className="min-w-0 max-sm:basis-full max-w-full">{filters}</div>}<div className="ml-auto flex flex-wrap gap-2">{actions}</div></div>
}

export function StatCard({ label, value, hint, href }: { label: string; value: ReactNode; hint?: ReactNode; href?: string }) {
  const body = <><dt className="text-xs text-ink-3 truncate">{label}</dt><dd className="text-2xl max-sm:text-lg leading-tight font-medium tabular-nums [overflow-wrap:anywhere]">{value}</dd>{hint && <dd className="text-xs text-ink-3 max-sm:text-2xs max-sm:line-clamp-2" title={typeof hint === 'string' ? hint : undefined}>{hint}</dd>}</>
  const cls = 'p-4 max-sm:p-3 grid gap-1 content-start min-w-0 bg-white'
  return href ? <a href={href} className={`${cls} hover:bg-side`}>{body}</a> : <div className={cls}>{body}</div>
}

export function StatRow({ items }: { items: { label: string; value: ReactNode; hint?: ReactNode; href?: string }[] }) {
  return <dl className="grid grid-cols-4 max-lg:grid-cols-2 gap-px bg-line border border-line rounded-r2 overflow-hidden">{items.slice(0, 4).map(item => <StatCard key={item.label} {...item} />)}</dl>
}

export function Section({ title, action, children }: { title: ReactNode; action?: ReactNode; children: ReactNode }) {
  return <section className="grid gap-3 min-w-0"><header className="flex flex-wrap items-center gap-3"><h2 className="text-sm">{title}</h2><div className="ml-auto">{action}</div></header>{children}</section>
}

export function DetailLayout({ title, back, status, tabs, aside, children, compact = false }: { title: ReactNode; back?: () => void; status?: ReactNode; tabs?: ReactNode; aside?: ReactNode; children: ReactNode; compact?: boolean }) {
  return <div className="grid gap-4 min-w-0"><PageHead title={title} back={back} level={compact ? 2 : undefined} end={status} />{tabs}<div className={aside ? 'grid grid-cols-[minmax(0,1fr)_280px] max-lg:grid-cols-1 gap-5' : 'min-w-0'}><div className="min-w-0">{children}</div>{aside && <aside>{aside}</aside>}</div></div>
}

export function StickySaveBar({ dirty, onSave, onCancel, disabledReason, saving = false }: { dirty: boolean; onSave: () => void; onCancel?: () => void; disabledReason?: string; saving?: boolean }) {
  if (!dirty) return null
  return <div className="sticky bottom-0 z-10 border border-line bg-white p-3 flex flex-wrap items-center gap-3" role="region" aria-label="Lưu thay đổi"><p className="text-sm flex-1">{disabledReason || 'Bạn có thay đổi chưa lưu.'}</p>{onCancel && <Btn disabled={saving} onClick={onCancel}>Hủy thay đổi</Btn>}<Btn kind="primary" disabled={saving || Boolean(disabledReason)} title={disabledReason} onClick={onSave}>{saving ? 'Đang lưu…' : 'Lưu thay đổi'}</Btn></div>
}

export function SettingsLayout({ items, value, onChange, children, ...save }: { items: { id: string; label: string }[]; value: string; onChange: (id: string) => void; children: ReactNode } & React.ComponentProps<typeof StickySaveBar>) {
  return <div className="grid gap-4"><div className="grid grid-cols-[220px_minmax(0,1fr)] max-md:grid-cols-1 gap-5"><nav aria-label="Mục cài đặt" className="max-md:hidden">{items.map(item => <button type="button" key={item.id} aria-current={value === item.id ? 'page' : undefined} onClick={() => onChange(item.id)} className={`w-full min-h-11 text-left px-3 rounded-r ${value === item.id ? 'bg-hover font-medium' : ''}`}>{item.label}</button>)}</nav><select aria-label="Mục cài đặt" className="md:hidden min-h-11 border border-line rounded-r px-3" value={value} onChange={e => onChange(e.target.value)}>{items.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}</select><div className="grid gap-5 min-w-0">{children}</div></div><StickySaveBar {...save} /></div>
}

export function Stepper({ steps, current }: { steps: { id: string; label: string }[]; current: string }) {
  const index = steps.findIndex(step => step.id === current)
  return <ol aria-label="Tiến trình" className="flex flex-wrap gap-3">{steps.map((step, i) => <li key={step.id} aria-current={step.id === current ? 'step' : undefined} className="text-sm flex items-center gap-2 min-h-11"><span className={`rounded-full size-7 grid place-items-center ${i <= index ? 'bg-accent text-white' : 'bg-soft'}`}>{i < index ? '✓' : i + 1}</span>{step.label}</li>)}</ol>
}

export function Skeleton({ rows = 3 }: { rows?: number }) { return <SkRows n={rows} /> }
