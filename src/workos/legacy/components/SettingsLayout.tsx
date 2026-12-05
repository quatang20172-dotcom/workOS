import type { ReactNode } from 'react'
import { HubPage } from '../ui'
import type { NavTab } from '../nav'

export function SettingsLayout({ tabs, value, children }: { tabs: NavTab[]; value: string; children: ReactNode }) {
  return <HubPage title="Cài đặt" base="#/admin/cai-dat" tabs={tabs} value={value}>{children}</HubPage>
}

export function StickySaveBar({ reason, children }: { reason?: string; children: ReactNode }) {
  return <section role="region" aria-label="Lưu cài đặt" className="sticky bottom-0 max-md:bottom-[60px] bg-background border-t border-line py-3 grid gap-2">
    <div className="flex flex-wrap items-center gap-2">{children}</div>
    {reason && <p role="status" className="text-xs text-ink-3">{reason}</p>}
  </section>
}
