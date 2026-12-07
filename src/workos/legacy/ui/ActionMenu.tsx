import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Button } from './Button'

export type MenuItem = { id: string; label: ReactNode; onSelect?: () => void; href?: string; danger?: boolean; disabled?: boolean; hint?: string }

/**
 * "…" menu for secondary row/page actions. Items are real buttons/links; the menu closes on choice, outside click or Escape.
 * Destructive items are listed last and coloured; their onSelect should open a ConfirmDialog, never act directly.
 */
export function ActionMenu({ label, items, trigger, align = 'end', className = '' }: { label: string; items: MenuItem[]; trigger?: ReactNode; align?: 'start' | 'end'; className?: string }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top?: number; bottom?: number; left?: number; right?: number }>({})
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()
  useEffect(() => {
    if (!open) return
    const onDown = (e: Event) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); (ref.current?.querySelector('[aria-haspopup]') as HTMLElement | null)?.focus() } }
    const onScroll = (e: Event) => { if (!ref.current?.querySelector('[role="menu"]')?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', onDown); document.addEventListener('touchstart', onDown); document.addEventListener('keydown', onKey)
    window.addEventListener('scroll', onScroll, true); window.addEventListener('resize', onScroll)
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('touchstart', onDown); document.removeEventListener('keydown', onKey); window.removeEventListener('scroll', onScroll, true); window.removeEventListener('resize', onScroll) }
  }, [open])
  useEffect(() => { if (open) (ref.current?.querySelector('[role="menuitem"]:not([aria-disabled="true"])') as HTMLElement | null)?.focus() }, [open])
  const visible = items.filter(Boolean)
  const visibleCount = visible.length
  if (!visible.length) return null
  const itemCls = (danger?: boolean, disabled?: boolean) => `flex w-full items-center gap-2 px-3 min-h-10 max-md:min-h-11 text-left text-ui whitespace-nowrap ${disabled ? 'text-ink-3 cursor-not-allowed' : danger ? 'text-danger-ink hover:bg-danger-soft' : 'text-ink hover:bg-soft'} focus-visible:outline-none focus-visible:bg-soft`
  return <div ref={ref} className={`relative inline-flex ${className}`}>
    <Button aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} onClick={e => {
      // Fixed position from the trigger so the menu is never clipped by a scrolling table or card.
      const r = e.currentTarget.getBoundingClientRect(), vh = window.innerHeight || 800, vw = window.innerWidth || 1200
      const up = r.bottom + 8 + Math.min(visibleCount * 44 + 16, 360) > vh && r.top > vh / 2
      setPos({ ...(up ? { bottom: vh - r.top + 4 } : { top: r.bottom + 4 }), ...(align === 'end' ? { right: Math.max(8, vw - r.right) } : { left: Math.max(8, r.left) }) })
      setOpen(v => !v)
    }} className={trigger ? '' : 'min-w-10 !px-0'}>
      {trigger ?? <svg viewBox="0 0 24 24" width={16} height={16} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth={1.6}><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></svg>}
    </Button>
    {open && <div id={id} role="menu" aria-label={label} style={{ position: 'fixed', ...pos }} className="z-[80] min-w-52 max-w-[calc(100vw-16px)] max-h-[360px] overflow-y-auto bg-white border border-line rounded-r shadow-lg py-1"
      onKeyDown={e => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
        e.preventDefault()
        const list = [...(ref.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
        const i = list.indexOf(document.activeElement as HTMLElement)
        list[(i + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length]?.focus()
      }}>
      {visible.map((item, i) => {
        const sep = item.danger && i > 0 && !visible[i - 1].danger ? 'border-t border-line mt-1 pt-1' : ''
        return <div key={item.id} className={sep}>
          {item.href && !item.disabled
            ? <a role="menuitem" href={item.href} className={itemCls(item.danger)} onClick={() => { setOpen(false); item.onSelect?.() }}>{item.label}</a>
            : <button role="menuitem" type="button" aria-disabled={item.disabled || undefined} title={item.hint} className={itemCls(item.danger, item.disabled)} onClick={() => { if (item.disabled) return; setOpen(false); item.onSelect?.() }}>{item.label}</button>}
        </div>
      })}
    </div>}
  </div>
}
