import type { ReactNode } from 'react'

export type FilterChip<T extends string> = { id: T; label: ReactNode; count?: number }

/** Single-choice filter chips with optional counts. Zero counts are dimmed; selection is exposed with aria-pressed. */
export function FilterChips<T extends string>({ items, value, onChange, label = 'Bộ lọc', className = '' }: { items: FilterChip<T>[]; value: T; onChange: (value: T) => void; label?: string; className?: string }) {
  return <div role="group" aria-label={label} className={`flex items-center gap-1.5 flex-wrap max-sm:flex-nowrap max-sm:overflow-x-auto no-scrollbar max-w-full min-w-0 ${className}`}>
    {items.map(item => {
      const on = item.id === value
      return <button key={item.id} type="button" aria-pressed={on} onClick={() => onChange(item.id)}
        className={`inline-flex items-center gap-1.5 shrink-0 min-h-9 max-md:min-h-11 px-3 rounded-full border text-ui whitespace-nowrap transition-colors ${on ? 'bg-accent text-white border-accent' : 'bg-white border-line text-ink-2 hover:bg-soft hover:text-ink'}`}>
        {item.label}
        {item.count !== undefined && <span className={`tabular-nums text-xs ${on ? 'text-white/90' : item.count === 0 ? 'text-ink-3/60' : 'text-ink-3'}`}>{item.count}</span>}
      </button>
    })}
  </div>
}
