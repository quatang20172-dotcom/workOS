import { SlaBadge, WorkloadPanel, useProductionPlanning } from '../../components/ProductionPlanning'
import type { ProductionOrder } from '@/workos/lib/production-planning'
import { ReviewRoundSummary } from '../../components/ReviewRoundPanel'
import { useEffect, useState } from 'react'
import { findService, personas } from '../../lib/catalog'
import { hashParam, navigate } from '../../router'
import { adminLabel, customerName, useStore, type Order } from '../../store'
import { Avatar, Btn, FilterChips, Icon, ListToolbar, Page, PageHead, day, left, vnd } from '../../ui'
import { JOB_STAGE_LABELS } from '../../lib/job-machine'

const COLS: { name: string; note: string; states: string[]; tone: string }[] = [
  { name: 'Tiếp nhận', note: 'Cọc & xếp hàng', states: ['_deposit', 'queued', 'offered', 'assigned'], tone: 'bg-idle' },
  { name: 'Sản xuất', note: 'Trợ lý AI đang thực hiện', states: ['running', 'revision_requested', 'input_required', 'on_hold'], tone: 'bg-accent' },
  { name: 'Kiểm tra', note: 'Kiểm tra chất lượng & duyệt', states: ['submitted', 'qc_review', 'pending_approval'], tone: 'bg-warn' },
  { name: 'Khách duyệt', note: 'Phản hồi & thanh toán', states: ['client_review', '_final'], tone: 'bg-accent' },
  { name: 'Hoàn tất', note: 'Đã chốt & bàn giao', states: ['accepted', 'completed'], tone: 'bg-ok' },
]
const colOf = (o: Order) => o.status === 'awaiting_deposit' ? '_deposit' : o.status === 'awaiting_final' ? '_final' : o.job
type Filter = 'all' | 'attention' | 'late' | 'mine'
const reviewLate = (o: Order, now: number) => o.reviewRounds?.some(r => r.version === o.version && r.status === 'pending' && r.dueAt && Date.parse(r.dueAt) < now) ?? false
const needsAttention = (o: Order, now: number) => reviewLate(o, now) || o.dueAt < now || o.capHit || ['input_required', 'on_hold', 'pending_approval', 'client_review'].includes(o.job) || o.status === 'awaiting_final'
const priority = (o: Order, now: number) => (reviewLate(o, now) || o.dueAt < now ? -10_000_000_000 : 0) + (o.capHit ? -5_000_000_000 : 0) + (['input_required', 'pending_approval'].includes(o.job) ? -2_000_000_000 : 0) + o.dueAt

export default function Jobs({ mine = false }: { mine?: boolean }) {
  const { db } = useStore()
  const planning = useProductionPlanning()
  const slaFor = (code: string) => planning.data?.orders.find(o => o.code === code)
  const [stage, setStage] = useState(() => new URLSearchParams(window.location.hash.split('?')[1] || '').get('stage') || '')
  useEffect(() => { const update = () => setStage(new URLSearchParams(window.location.hash.split('?')[1] || '').get('stage') || ''); window.addEventListener('hashchange', update); return () => window.removeEventListener('hashchange', update) }, [])
  const [view, setView] = useState<'board' | 'list'>('board')
  const [filter, setFilter] = useState<Filter>(() => { const loc = hashParam('loc'); return loc === 'late' || loc === 'attention' || loc === 'mine' ? loc : mine ? 'mine' : 'all' })
  useEffect(()=>{if(window.matchMedia('(max-width: 767px)').matches)setView('list')},[])
  const [service, setService] = useState('all')
  // Real studio service list (Dịch vụ & gói), plus any service an existing order still uses; never the prototype seed catalog.
  const serviceOptions = [
    ...(db.catalog ?? []).filter(s => s.active).map(s => ({ code: s.code, name: s.name || findService(s.code)?.name || s.code })),
    ...[...new Set(db.orders.map(o => o.service))].filter(code => !(db.catalog ?? []).some(s => s.code === code && s.active)).map(code => ({ code, name: (db.catalog ?? []).find(s => s.code === code)?.name || findService(code)?.name || code })),
  ]
  const [assignee, setAssignee] = useState('all')
  const now = Date.now()
  const active = db.orders.filter((o) => o.status !== 'canceled')
  const late = active.filter((o) => (reviewLate(o, now) || o.dueAt < now) && !['accepted', 'completed'].includes(o.job))
  const attention = active.filter((o) => (needsAttention(o, now) || !!slaFor(o.code)?.unassignedSince || ['late', 'tight'].includes(slaFor(o.code)?.risk ?? '')) && !['accepted', 'completed'].includes(o.job))
  const orders = active.filter(o => !stage || o.job === stage).filter(o => (service === 'all' || o.service === service) && (assignee === 'all' || (assignee === 'unassigned' ? !o.reviewer : o.reviewer === assignee)))
    .filter(o => filter === 'all' || filter === 'attention' && attention.includes(o) || filter === 'late' && late.includes(o) || filter === 'mine' && o.reviewer === db.session.member)
  const filters: { id: Filter; label: string; count: number }[] = [
    { id: 'all', label: 'Tất cả', count: active.length },
    { id: 'attention', label: 'Cần xử lý', count: attention.length },
    { id: 'late', label: 'Quá hạn', count: late.length },
    { id: 'mine', label: 'Của tôi', count: active.filter((o) => o.reviewer === db.session.member).length },
  ]
  return (
    <Page max={1600}>
      <PageHead title="Bảng việc" sub="Theo dõi toàn bộ tiến độ sản xuất và điểm nghẽn của studio" end={
        <div role="group" className="flex p-0.5 gap-0.5 border border-line rounded-r bg-side">
          {(['board', 'list'] as const).map((v) => <Btn key={v} size="s" kind="plain" aria-pressed={view === v} aria-label={v === 'board' ? 'Bảng cột' : 'Danh sách'} title={v === 'board' ? 'Bảng cột' : 'Danh sách'} onClick={() => setView(v)} className={`max-sm:min-w-11 max-sm:!px-0 ${view === v ? 'bg-white text-ink' : 'text-ink-3'}`}><Icon name={v === 'board' ? 'grid' : 'file'} size={14} /><span className="max-sm:hidden">{v === 'board' ? 'Bảng cột' : 'Danh sách'}</span></Btn>)}
        </div>} />
      {stage && <div className="flex items-center gap-3 text-sm">Trạng thái: {JOB_STAGE_LABELS[stage as keyof typeof JOB_STAGE_LABELS] || stage}<Btn onClick={() => { setStage(''); navigate('/admin/viec/bang-viec') }}>Bỏ lọc trạng thái</Btn></div>}
      <dl className="max-sm:[&>div]:p-3 max-sm:[&_.text-2xl]:text-lg max-sm:[&_dd.text-xs]:text-2xs grid grid-cols-4 max-lg:grid-cols-2 border border-line rounded-r2 overflow-hidden divide-x divide-line max-lg:divide-x-0 max-lg:[&>div:nth-child(odd)]:border-r max-lg:[&>div:nth-child(-n+2)]:border-b [&>div]:border-line">
        <div className="p-4 grid gap-1 bg-white"><dt className="text-xs text-ink-3">Đang vận hành</dt><dd className="text-2xl font-medium tabular-nums">{active.filter((o) => !['accepted', 'completed'].includes(o.job)).length}</dd><dd className="text-xs text-ink-3">trên {active.length} việc đang mở</dd></div>
        <div className="p-4 grid gap-1 bg-white"><dt className="text-xs text-ink-3">Cần xử lý</dt><dd className={`text-2xl font-medium tabular-nums ${attention.length ? 'text-accent' : ''}`}>{attention.length}</dd><dd className="text-xs text-ink-3">cần người thật can thiệp</dd></div>
        <div className="p-4 grid gap-1 bg-white"><dt className="text-xs text-ink-3">Quá hạn</dt><dd className={`text-2xl font-medium tabular-nums ${late.length ? 'text-warn' : ''}`}>{late.length}</dd><dd className="text-xs text-ink-3">{late.length ? 'ưu tiên xử lý ngay' : 'mọi việc đúng tiến độ'}</dd></div>
        <div className="p-4 grid gap-1 bg-white"><dt className="text-xs text-ink-3">Giá trị đang chạy</dt><dd className="text-2xl font-medium tabular-nums">{vnd(active.filter((o) => !['accepted', 'completed'].includes(o.job)).reduce((sum, o) => sum + o.price.total, 0))}</dd><dd className="text-xs text-ink-3">tổng giá trị đơn chưa hoàn tất</dd></div>
      </dl>
      <WorkloadPanel state={planning} />
      <ListToolbar filters={<div className="flex items-center gap-2 flex-wrap min-w-0"><FilterChips label="Lọc bảng việc" items={filters} value={filter} onChange={setFilter} className="max-sm:w-full" />
        <div className="flex items-center gap-2 max-sm:grid max-sm:grid-cols-2 max-sm:w-full">
        <select aria-label="Dịch vụ" value={service} onChange={e => setService(e.target.value)} className="h-10 max-md:h-11 min-w-0 border border-line rounded-r bg-white px-2 text-sm"><option value="all">Mọi dịch vụ</option>{serviceOptions.map(s => <option key={s.code} value={s.code}>{s.name}</option>)}</select>
        <select aria-label="Người phụ trách" value={assignee} onChange={e => setAssignee(e.target.value)} className="h-10 max-md:h-11 min-w-0 border border-line rounded-r bg-white px-2 text-sm"><option value="all">Mọi người phụ trách</option><option value="unassigned">Chưa phân công</option>{db.staff.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></div>
        <span className="text-xs text-ink-3">{orders.length} việc</span></div>} />
      {view === 'board' ? (
        <div className="grid gap-4">
          <div className="grid grid-cols-5 max-xl:grid-cols-none max-xl:grid-flow-col max-xl:auto-cols-64 gap-3 overflow-x-auto pb-3 items-start">
          {COLS.map(({ name, note, states, tone }) => {
            const list = orders.filter((o) => states.includes(colOf(o))).sort((a, b) => priority(a, now) - priority(b, now))
            return (
              <section key={name} className="bg-side border border-line rounded-r2 p-2 grid gap-2 content-start">
                <div className="px-1.5 pt-1 pb-1 flex items-start gap-2">
                  <span className={`mt-1.5 size-2 rounded-full ${tone}`} />
                  <div className="min-w-0"><p className="text-[13px] font-medium">{name}</p><p className="text-xs text-ink-3 truncate">{note}</p></div>
                  <span className="ml-auto min-w-6 h-6 px-1.5 rounded-full bg-white border border-line grid place-items-center text-xs tabular-nums">{list.length}</span>
                </div>
                {list.length ? list.map((o) => <Card key={o.code} o={o} now={now} sla={slaFor(o.code)} />) : <div className="border border-dashed border-line rounded-r2 p-3 text-xs text-ink-3 text-center">Không có việc</div>}
              </section>
            )
          })}
          </div>
        </div>
      ) : (
        <><div className="md:hidden grid gap-3">{orders.map(o=><Card key={o.code} o={o} now={now} sla={slaFor(o.code)}/>)}{!orders.length&&<p className="text-sm text-ink-3">Chưa có đơn hàng.</p>}</div><table className="max-md:hidden w-full text-[13px] border-collapse">
          <thead><tr className="text-left text-xs text-ink-3 border-b border-line [&>th]:font-normal [&>th]:py-2 [&>th]:pr-3"><th>Mã</th><th>Dịch vụ</th><th>Trợ lý AI</th><th>Trạng thái nội bộ</th><th>Tầng duyệt · người giữ · quá hạn</th><th className="text-right">Giá trị</th><th className="text-right">Đã thu</th></tr></thead>
          <tbody>{orders.map((o) => (
            <tr key={o.code} onClick={() => navigate(`/admin/viec/${o.code}`)} className="border-b border-line hover:bg-side cursor-pointer [&>td]:py-2.5 [&>td]:pr-3">
              <td className="font-mono text-xs">{o.code}</td><td>{findService(o.service)!.name} · {o.brand}</td><td>{personas[findService(o.service)!.agent].name}</td>
              <td>{o.status === 'awaiting_deposit' ? 'Chờ cọc' : o.status === 'canceled' ? 'Đã hủy' : JOB_STAGE_LABELS[o.job]}</td><td><ReviewRoundSummary o={o} /><SlaBadge order={slaFor(o.code)} /></td><td className="text-right tabular-nums">{vnd(o.price.total)}</td><td className="text-right tabular-nums">{vnd(o.paid)}</td>
            </tr>
          ))}</tbody>
        </table></>
      )}
    </Page>
  )
}

function Card({ o, now, sla }: { o: Order; now: number; sla?: ProductionOrder }) {
  const svc = findService(o.service)!
  const { db } = useStore()
  const overdue = (reviewLate(o, now) || o.dueAt < now) && !['accepted', 'completed'].includes(o.job)
  const attention = needsAttention(o, now) && !['accepted', 'completed'].includes(o.job)
  const reviewer = db.staff.find((m) => m.id === o.reviewer)
  const status = o.status === 'awaiting_deposit' ? 'Chờ cọc' : o.status === 'awaiting_final' ? 'Chờ thanh toán' : JOB_STAGE_LABELS[o.job]
  return (
    <Btn kind="ghost" onClick={() => navigate(`/admin/viec/${o.code}`)} className={`enter !h-auto !w-full !p-3 !grid !gap-2 !items-stretch !justify-stretch !whitespace-normal !text-left bg-white hover:border-ink-3 ${attention ? 'border-warn/40' : ''}`}>
      <div className="flex items-center gap-2">
        <span className="font-mono text-[11px] text-ink-3">{o.code}</span>
        {attention && <span className={`ml-auto inline-flex items-center gap-1 text-[11px] ${overdue ? 'text-warn' : 'text-accent'}`}><span className={`size-1.5 rounded-full ${overdue ? 'bg-warn' : 'bg-accent'}`} />{overdue ? 'Quá hạn' : 'Cần xử lý'}</span>}
      </div>
      <div className="min-w-0">
        <p className="text-[13px] font-medium leading-snug truncate">{o.brand}</p>
        <p className="text-xs text-ink-3 truncate">{svc.short} · {customerName(db, o.customer)}</p>
      </div>
      <div className="flex items-center gap-1.5 text-xs">
        <span className="px-1.5 py-0.5 rounded bg-soft text-ink-2 truncate">{status}</span>
        <span className={`ml-auto inline-flex items-center gap-1 tabular-nums ${overdue ? 'text-warn font-medium' : 'text-ink-3'}`}><Icon name="clock" size={12} />{overdue ? left(o.dueAt - now) : day(o.dueAt)}</span>
      </div>
      <SlaBadge order={sla} />
      {sla?.unassignedSince && <span className="text-xs text-warn">Chưa phân công hơn 4 giờ sau cọc</span>}
      <ReviewRoundSummary o={o} />
      {['running', 'revision_requested'].includes(o.job) && <div className="grid gap-1"><div className="flex text-[11px] text-ink-3"><span>Tiến độ agent</span><span className="ml-auto tabular-nums">{o.progress}%</span></div><div className="h-1 rounded-sm bg-hover overflow-hidden"><i className="block h-full bg-accent transition-[width] duration-700" style={{ width: `${o.progress}%` }} /></div></div>}
      <div className="pt-2 border-t border-line flex items-center gap-2">
        <Avatar id={svc.agent} size={20} />
        <span className="text-xs text-ink-3 truncate">{reviewer?.name ?? personas[svc.agent].name}</span>
        <span className="ml-auto font-mono text-xs tabular-nums">{vnd(o.price.total)}</span>
      </div>
    </Btn>
  )
}
