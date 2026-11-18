import { useState } from 'react'
import { useModules, ModuleState, RefreshModules } from './ModuleWorkspace'
import { Empty, Icon } from '../ui'

export default function ModuleAttention() {
  const { data, error, busy, reload } = useModules()
  const [filter, setFilter] = useState('')
  const items = [
    ...(data?.offers.filter(o => o.status === 'delivered').map(o => ({ id: o.id, text: `${o.title} · chờ QC`, href: `#/admin/doi-tac/viec/${o.id}` })) ?? []),
    ...(data?.permissions.includes('partners.payout') ? data.offers.filter(o => o.payout?.status === 'pending').map(o => ({ id: `pay-${o.id}`, text: `${o.title} · chờ chi đối tác`, href: '#/admin/doi-tac' })) : []),
    ...(data?.partners.filter(p => p.status === 'pending').map(p => ({ id: p.id, text: `${p.name} · hồ sơ chờ duyệt`, href: '#/admin/doi-tac' })) ?? []),
    ...(data?.runtimes.filter(r => r.status === 'disconnected').map(r => ({ id: r.id, text: `${r.name} · chưa kết nối`, href: '#/admin/agent' })) ?? []),
    ...(data?.runs.filter(r => r.status === 'failed' && Date.parse(r.createdAt) > Date.now() - 86400000).map(r => ({ id: r.id, text: `${r.agentName} · lượt chạy lỗi`, href: '#/admin/trung-tam-agent' })) ?? []),
    ...(data?.sales.flatMap(s => s.help.filter(h => !h.reply).map(h => ({ id: h.id, text: `${s.name} · yêu cầu hỗ trợ`, href: `#/admin/agent-khach/${s.customer}` }))) ?? []),
  ]
  return <section className="grid gap-3 border-y border-line py-4">
    <div className="flex gap-2 items-center flex-wrap"><h2 className="text-sm flex-1">Cần xử lý · đối tác & agent ({items.length})</h2><RefreshModules reload={reload} /></div>
    <ModuleState error={error} busy={busy} loading={!data} />
    {items.length > 4 && <input aria-label="Tìm việc cần xử lý" value={filter} onChange={e => setFilter(e.target.value)} placeholder="Tìm việc cần xử lý…" className="w-full h-10 border border-line rounded-r px-3 text-[13px] bg-background" />}
    <ul className="divide-y divide-line">{items.filter(i => i.text.toLowerCase().includes(filter.toLowerCase())).map(i => <li key={i.id}><a href={i.href} className="flex items-center gap-3 py-3 text-[13px]"><Icon name="clock" className="text-warn" /><span className="flex-1 break-words min-w-0">{i.text}</span><Icon name="arrow" /></a></li>)}</ul>
    {data && !items.length && <Empty text="Không có việc đối tác hoặc agent cần xử lý." />}
  </section>
}