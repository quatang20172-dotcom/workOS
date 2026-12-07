import type { ReactNode } from 'react'
import type { Badge } from '../lib/work-card'
import { StatusBadge } from '../ui/StatusBadge'

export type JobCardOwner = { name: string; kind: 'human' | 'ai' | 'none' }

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(-2).map(w => w[0]).join('').toUpperCase() || '?'
const vnd = (n: number) => n.toLocaleString('vi-VN') + 'đ'

/**
 * One work card for Bảng việc and both pipelines: code + status, title, service · customer,
 * deadline/SLA as badges, owner (a person vs an AI assistant look different) and value.
 * The title link covers the card; anything in `children` (buttons) stays clickable above it.
 */
export function JobCard({ code, title, subtitle, href, onOpen, status, badges = [], owner, value, highlight, children, headingLevel = 3 }: {
  code: string; title: ReactNode; subtitle?: ReactNode; href?: string; onOpen?: () => void; status?: Badge | null; badges?: (Badge | null | undefined)[]
  owner?: JobCardOwner; value?: number; highlight?: 'danger' | 'warn'; children?: ReactNode; headingLevel?: 2 | 3
}) {
  const H = headingLevel === 2 ? 'h2' : 'h3'
  const stretch = 'after:absolute after:inset-0 after:content-[""] focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-accent focus-visible:after:rounded-r2'
  const shown = badges.filter((b): b is Badge => Boolean(b))
  return <article data-job-card={code} className={`relative bg-white border rounded-r2 p-3 grid gap-2 min-w-0 text-left transition-colors hover:border-ink-3 ${highlight === 'danger' ? 'border-danger/40' : highlight === 'warn' ? 'border-warn/40' : 'border-line'}`} style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 150px' }}>
    <div className="flex items-center gap-2 min-w-0">
      <span className="font-mono text-2xs text-ink-3 truncate">{code}</span>
      {status && <StatusBadge tone={status.tone} className="ml-auto max-w-[60%] truncate">{status.label}</StatusBadge>}
    </div>
    <div className="min-w-0">
      <H className="text-ui font-medium leading-snug truncate">
        {href ? <a href={href} aria-label={typeof title === 'string' ? `${code} · ${title}` : undefined} className={`hover:text-accent ${stretch}`}>{title}</a>
          : onOpen ? <button type="button" onClick={onOpen} className={`text-left hover:text-accent ${stretch}`}>{title}</button> : title}
      </H>
      {subtitle && <p className="text-xs text-ink-3 truncate">{subtitle}</p>}
    </div>
    {shown.length > 0 && <div className="flex flex-wrap gap-1.5">{shown.map(b => <StatusBadge key={b.label} tone={b.tone}>{b.label}</StatusBadge>)}</div>}
    {children && <div className="relative z-10 grid gap-1.5 text-xs min-w-0">{children}</div>}
    {(owner || value !== undefined) && <div className="pt-2 border-t border-line flex items-center gap-2 min-w-0">
      {owner && (owner.kind === 'ai'
        ? <span className="inline-flex items-center gap-1 min-w-0 text-xs text-ink-2"><span className="font-mono text-2xs rounded border border-accent/30 bg-accent-soft text-accent-ink px-1 leading-4 shrink-0">AI</span><span className="truncate">{owner.name}</span></span>
        : owner.kind === 'human'
          ? <span className="inline-flex items-center gap-1.5 min-w-0 text-xs text-ink-2"><span aria-hidden="true" className="size-5 rounded-full bg-hover grid place-items-center text-2xs font-medium shrink-0">{initials(owner.name)}</span><span className="truncate">{owner.name}</span></span>
          : <span className="text-xs text-warn-ink">{owner.name}</span>)}
      {value !== undefined && <span className="ml-auto font-mono text-xs tabular-nums shrink-0">{vnd(value)}</span>}
    </div>}
  </article>
}

/** Board column: full width when it has cards, a narrow header with 0 when empty (so empty stages don't eat the board). */
export function BoardColumn({ title, note, count, total, empty, dot, children }: { title: string; note?: string; count: number; total?: ReactNode; empty: boolean; dot?: string; children?: ReactNode }) {
  if (empty) return <section aria-label={`${title}: không có việc`} className="w-40 max-md:w-auto shrink-0 bg-side/60 border border-dashed border-line rounded-r2 px-3 py-2.5 self-start">
    <div className="flex items-center gap-2 min-w-0">{dot && <span className={`size-2 rounded-full shrink-0 ${dot}`} />}<h2 className="text-ui text-ink-2 truncate">{title}</h2><span className="ml-auto text-xs text-ink-3 tabular-nums">0</span></div>
  </section>
  return <section className="w-[300px] max-w-[320px] max-md:w-[85vw] shrink-0 bg-side border border-line rounded-r2 p-2 grid gap-2 content-start self-start">
    <div className="px-1.5 pt-1 pb-1 flex items-start gap-2 min-w-0">
      {dot && <span className={`mt-1.5 size-2 rounded-full shrink-0 ${dot}`} />}
      <div className="min-w-0"><h2 className="text-ui font-medium truncate">{title}</h2>{(note || total) && <p className="text-xs text-ink-3 truncate">{note}{note && total ? ' · ' : ''}{total}</p>}</div>
      <span className="ml-auto min-w-6 h-6 px-1.5 rounded-full bg-white border border-line grid place-items-center text-xs tabular-nums">{count}</span>
    </div>
    {children}
  </section>
}
