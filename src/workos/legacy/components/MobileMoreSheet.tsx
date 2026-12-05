import { useId } from 'react'
import type { NavItem } from '../nav'
import { useDialogFocus } from '../lib/use-dialog-focus'
import { CountBadge, Icon } from '../ui'

export function MobileMoreSheet({ items, active, admin, onClose }: { items: NavItem[]; active: string; admin: boolean; onClose: () => void }) {
  const ref = useDialogFocus(onClose)
  const titleId = useId()
  const groups = [...new Set(items.map(item => item.group))]
  return <div className="md:hidden fixed inset-0 z-[60] bg-ink/40" onClick={onClose}>
    <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="enter absolute inset-x-0 bottom-0 bg-white rounded-t-[14px] p-3 pb-[calc(12px+env(safe-area-inset-bottom))] grid gap-1 max-h-[85dvh] overflow-y-auto" onClick={event => event.stopPropagation()}>
      <header className="flex items-center justify-between px-3"><h2 id={titleId} className="text-base">Thêm</h2><button type="button" aria-label="Đóng" onClick={onClose} className="size-11 grid place-items-center rounded-r hover:bg-soft"><Icon name="x" /></button></header>
      <nav aria-label="Điều hướng bổ sung">{groups.map(group => <section key={group} className="grid gap-1">
        <h3 className="text-xs text-ink-3 px-3 pt-3">{group}</h3>
        {items.filter(item => item.group === group).map(item => <a key={item.id} href={item.href} onClick={onClose} aria-current={active === item.id ? 'page' : undefined} className={`flex items-center gap-3 min-h-12 px-3 rounded-r text-sm ${active === item.id ? 'bg-hover font-medium' : ''}`}><Icon name={item.icon} />{item.label}<span className="ml-auto"><CountBadge count={item.count} /></span></a>)}
      </section>)}</nav>
      {!admin && <a href="#/app/dat-viec" onClick={onClose} className="mt-1 flex items-center justify-center gap-2 min-h-12 rounded-r bg-accent text-white text-sm font-medium"><Icon name="plus" size={15} />Đặt việc mới</a>}
    </div>
  </div>
}
