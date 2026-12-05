import type { ReactNode } from 'react'
import { useState } from 'react'
import type { NavTab } from '../nav'

export function SettingsLayout({ tabs, value, children, baseHref = '#/admin/cai-dat', navigationLabel = 'Mục cài đặt' }: { tabs: NavTab[]; value: string; children: ReactNode; baseHref?: string; navigationLabel?: string }) {
  const [mobileOpen, setMobileOpen] = useState(false)
  return <div className="grid md:grid-cols-[210px_minmax(0,1fr)] gap-5 min-w-0">
    <nav aria-label={navigationLabel} className={`${mobileOpen ? 'max-md:hidden' : ''} grid content-start gap-1 p-3`}>{tabs.map(tab => <a key={tab.slug} aria-current={tab.slug === value ? 'page' : undefined} className={`min-h-11 rounded-r px-3 py-3 text-sm ${tab.slug === value ? 'bg-hover' : ''}`} href={`${baseHref}/${tab.slug}`} onClick={() => setMobileOpen(true)}>{tab.label}</a>)}</nav>
    <div className={`${mobileOpen ? '' : 'max-md:hidden'} min-w-0`}><button type="button" className="md:hidden min-h-11 px-4 text-sm" onClick={() => setMobileOpen(false)}>← Các mục cài đặt</button>{children}</div>
  </div>
}

export function StickySaveBar({ reason, children }: { reason?: string; children: ReactNode }) {
  return <section role="region" aria-label="Lưu cài đặt" className="sticky bottom-0 max-md:bottom-[60px] bg-background border-t border-line py-3 grid gap-2">
    <div className="flex flex-wrap items-center gap-2">{children}</div>
    {reason && <p role="status" className="text-xs text-ink-3">{reason}</p>}
  </section>
}
