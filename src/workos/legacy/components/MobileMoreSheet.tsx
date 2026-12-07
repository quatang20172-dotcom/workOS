import { useId } from 'react'
import type { NavItem } from '../nav'
import { useDialogFocus } from '../lib/use-dialog-focus'
import { CountBadge, Icon } from '../ui'

/** Phone "Thêm" sheet: every section with its sub-pages, so any screen is two taps away. Sections already in the bottom bar list only their sub-pages. */
export function MobileMoreSheet({ items, primary = [], active, activeTab, admin, onClose }: { items: NavItem[]; primary?: string[]; active: string; activeTab?: string; admin: boolean; onClose: () => void }) {
  const ref = useDialogFocus(onClose)
  const titleId = useId()
  const groups = [...new Set(items.map(item => item.group))]
  return <div className="md:hidden fixed inset-0 z-[60] bg-ink/40" onClick={onClose}>
    <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} className="enter absolute inset-x-0 bottom-0 bg-white rounded-t-[14px] p-3 pb-[calc(12px+env(safe-area-inset-bottom))] grid gap-1 max-h-[85dvh] overflow-y-auto" onClick={event => event.stopPropagation()}>
      <header className="flex items-center justify-between px-3"><h2 id={titleId} className="text-base">Thêm</h2><button type="button" aria-label="Đóng" onClick={onClose} className="size-11 grid place-items-center rounded-r hover:bg-soft"><Icon name="x" /></button></header>
      <nav aria-label="Điều hướng bổ sung">{groups.map(group => {
        const list = items.filter(item => item.group === group && (!primary.includes(item.id) || item.tabs.length > 1))
        if (!list.length) return null
        return <section key={group} className="grid gap-1">
          <h3 className="text-2xs uppercase tracking-wide text-ink-3 px-3 pt-3">{group}</h3>
          {list.map(item => <div key={item.id} className="grid">
            <a href={item.href} onClick={onClose} aria-current={active === item.id && !item.tabs.length ? 'page' : undefined} className={`flex items-center gap-3 min-h-12 px-3 rounded-r text-sm ${active === item.id ? 'text-accent font-medium' : ''}`}><Icon name={item.icon} />{item.label}<span className="ml-auto"><CountBadge count={item.count} /></span></a>
            {item.tabs.length > 1 && <ul aria-label={`Các mục trong ${item.label}`} className="flex flex-wrap gap-1.5 pl-10 pr-3 pb-2">{item.tabs.map(tab => {
              const on = active === item.id && activeTab === tab.slug
              return <li key={tab.slug}><a href={`${item.href}/${tab.slug}`} onClick={onClose} aria-current={on ? 'page' : undefined} className={`inline-flex items-center gap-1.5 min-h-10 px-3 rounded-full border text-ui whitespace-nowrap ${on ? 'border-accent bg-accent-soft text-accent font-medium' : 'border-line text-ink-2'}`}>{tab.label}<CountBadge count={tab.count} /></a></li>
            })}</ul>}
          </div>)}
        </section>
      })}</nav>
      {!admin && <a href="#/app/dat-viec" onClick={onClose} className="mt-1 flex items-center justify-center gap-2 min-h-12 rounded-r bg-accent text-white text-sm font-medium"><Icon name="plus" size={15} />Đặt việc mới</a>}
    </div>
  </div>
}
