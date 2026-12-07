import { getModules, type ModuleSnapshot } from '@/workos/actions/modules'
import { AiSpendStatus } from '../../components/AiSpendStatus'
import { PipelineSummary } from '../../components/PipelineSummary'
import { ProductionSummary } from '../../components/ProductionPlanning'
import { useEffect, useMemo, useState } from 'react'
import { findService } from '../../lib/catalog'
import { JOB_STAGE_LABELS, JOB_STATES } from '../../lib/job-machine'
import { canStaff, useStore } from '../../store'
import { Box, Btn, Empty, Icon, Page, PageHead, Section, StatRow, vnd, when } from '../../ui'
import PendingWork from '../../components/PendingWork'
import { QUOTE_STATUS_LABEL } from '../../lib/quote-status'

const COST_PCT: Record<string, number> = { logo: 0.08, post: 0.07, video: 0.16, landing: 0.1 }
const stages = JOB_STATES.filter(stage => stage !== 'canceled')

export default function AdminDashboard() {
  const { db, syncApp } = useStore()
  const [refreshing, setRefreshing] = useState(false)
  const [revision, setRevision] = useState(0)
  const [spend, setSpend] = useState<ModuleSnapshot['spend']>()
  const [spendError, setSpendError] = useState(false)
  const showAiSpend = canStaff(db, 'agents.read')
  useEffect(() => {
    if (!showAiSpend) return
    let current = true
    void getModules().then(result => { if (current) { setSpend(result.spend); setSpendError(false) } }).catch(() => { if (current) setSpendError(true) })
    return () => { current = false }
  }, [showAiSpend, revision])
  const [error, setError] = useState('')
  const date = (t: number) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })
  const today = db.payments.filter(p => p.status === 'paid' && p.paidAt && date(p.paidAt) === date(Date.now())).reduce((n, p) => n + p.amount, 0)
  const { live, recent, stageCounts, running, sales, cost } = useMemo(() => {
    const live = db.orders.filter(order => order.status !== 'canceled' && order.status !== 'awaiting_deposit')
    const stageCounts = new Map<string, number>()
    let running = 0
    let sales = 0
    let cost = 0
    for (const order of live) {
      stageCounts.set(order.job, (stageCounts.get(order.job) ?? 0) + 1)
      if (!['accepted', 'completed', 'failed'].includes(order.job)) running++
      sales += order.price.total
      cost += order.price.total * (COST_PCT[order.service] ?? 0.1)
    }
    const recent = db.orders.slice().sort((first, second) => second.createdAt - first.createdAt).slice(0, 5)
    return { live, recent, stageCounts, running, sales, cost }
  }, [db.orders])
  const alerts = [
    ...live.filter(o => o.capHit || ['on_hold', 'stalled', 'failed', 'escalated'].includes(o.job)).map(o => ({ id: o.code, text: `${o.code} · ${o.brand} · ${o.capHit ? 'Chạm trần chi phí' : JOB_STAGE_LABELS[o.job]}`, href: `#/admin/viec/${o.code}` })),
    ...db.runtimes.filter(r => ['paused', 'disconnected'].includes(r.status)).map(r => ({ id: `runtime-${r.id}`, text: `${r.name} · ${r.status === 'paused' ? 'Đang dừng khẩn cấp' : 'Chưa kết nối'}`, href: '#/admin/agent' })),
    ...db.agents.filter(a => a.capDay > 0 && a.spentToday >= a.capDay * 0.8).map(a => ({ id: `agent-${a.id}`, text: `${a.name} · Đã dùng ${Math.round(a.spentToday / a.capDay * 100)}% trần chi phí ngày`, href: '#/admin/agent' })),
    ...db.offers.filter(o => o.status === 'delivered').map(o => ({ id: `offer-${o.id}`, text: `${o.id} · Đối tác đã giao, cần QC`, href: `#/admin/viec/doi-tac/viec/${o.id}` })),
    ...db.providers.filter(p => p.status === 'pending').map(p => ({ id: `partner-${p.id}`, text: `${p.name} · Hồ sơ đối tác chờ duyệt`, href: '#/admin/viec/doi-tac' })),
  ]
  const now = Date.now()
  const pendingQuotes = (db.quotes ?? []).filter(q => q.status === 'sent' && q.expiresAt > now).sort((a, b) => b.createdAt - a.createdAt)
  const newCustomers = (db.customers ?? []).filter(c => c.createdAt > now - 7 * 24 * 3600_000).sort((a, b) => b.createdAt - a.createdAt)
  const customer = (id: string) => db.customers.find(c => c.id === id)?.name || 'Khách'
  return <Page max={1440}>
    <PageHead title="Tổng quan studio" sub="Số liệu từ đơn hàng và thanh toán · giờ Việt Nam" end={<Btn size="s" aria-label="Làm mới" title="Làm mới" className="max-sm:min-w-11 max-sm:!px-0" disabled={refreshing} onClick={async () => { setRefreshing(true); setError(''); try { await syncApp(); setRevision(v => v + 1) } catch { setError('Không tải được dữ liệu. Bạn hãy thử lại.') } finally { setRefreshing(false) } }}><Icon name="refresh" size={15} className={refreshing ? 'animate-spin' : ''} /><span className="max-sm:hidden">Làm mới</span></Btn>} />
    <div role="status" className="sr-only">{refreshing ? 'Đang cập nhật tổng quan…' : ''}</div>
    {error && <p role="alert" className="text-sm text-warn">{error}</p>}
    <StatRow items={[
      { label: 'Doanh thu hôm nay', value: vnd(today) },
      { label: 'Việc đang chạy', value: running, href: '#/admin/viec/bang-viec' },
      { label: 'Chờ duyệt', value: stageCounts.get('pending_approval') ?? 0, href: '#/admin/hop-thu/duyet' },
      { label: 'Biên lãi ước tính', value: sales ? `${Math.round((sales - cost) / sales * 100)}%` : '—', hint: 'Ước tính theo chi phí AI' },
    ]} />
    {showAiSpend && (spendError ? <p role="status" className="text-sm text-warn">Không tải được chi phí AI tháng này.</p> : spend ? <AiSpendStatus spend={spend} compact /> : null)}
    <PipelineSummary key={`pipeline-${revision}`} />
    <PendingWork key={revision} compact />
    <ProductionSummary key={`sla-${revision}`} />
    <div className="grid grid-cols-2 max-lg:grid-cols-1 gap-4">
      <Box title="Báo giá đang chờ khách" count={pendingQuotes.length} action={<a className="text-sm text-accent min-h-11 inline-flex items-center" href="#/admin/ban-hang/bao-gia">Tất cả báo giá</a>}>{pendingQuotes.length === 0 ? <Empty text="Không có báo giá đang chờ." hint="Báo giá mới từ khách hoặc từ hội thoại sẽ hiện ở đây." /> : <ul>{pendingQuotes.slice(0, 5).map(q => <li key={q.code} className="border-t border-line first:border-0"><a href={`#/admin/bao-gia/${encodeURIComponent(q.code)}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 min-h-11 text-sm"><div className="flex-1 min-w-0"><p className="truncate" title={`${customer(q.customer)} · ${q.packageSnapshot?.name ?? findService(q.service)?.name ?? q.service}`}>{customer(q.customer)} · {q.packageSnapshot?.name ?? findService(q.service)?.name ?? q.service}</p><p className="text-xs text-ink-3"><span className="font-mono">{q.code}</span> · {QUOTE_STATUS_LABEL.sent} · {when(q.createdAt)}</p></div><span className="tabular-nums">{vnd(q.price.total)}</span><span className="text-xs text-ink-3 tabular-nums">cọc {vnd(q.price.depositAmount)}</span></a></li>)}</ul>}</Box>
      <Box title="Khách mới 7 ngày" count={newCustomers.length} action={<a className="text-sm text-accent min-h-11 inline-flex items-center" href="#/admin/khach-hang/danh-sach">Danh sách khách</a>}>{newCustomers.length === 0 ? <Empty text="Chưa có khách mới trong 7 ngày." hint="Khách đăng ký sẽ hiện ở đây." /> : <ul>{newCustomers.slice(0, 5).map(c => <li key={c.id} className="border-t border-line first:border-0"><a href={`#/admin/khach-hang/${encodeURIComponent(c.id)}/thong-tin`} className="flex items-center gap-3 px-4 py-3 min-h-11 text-sm"><div className="flex-1 min-w-0"><p className="truncate" title={c.name || 'Khách mới'}>{c.name || 'Khách mới'}</p><p className="text-xs text-ink-3 truncate" title={c.email}>{c.email}</p></div><span className="text-xs text-ink-3">{when(c.createdAt)}</span></a></li>)}</ul>}</Box>
    </div>
    <Section title="Việc theo trạng thái"><div className="flex gap-2 overflow-x-auto pb-1">{stages.map(stage => <a key={stage} href={`#/admin/viec/bang-viec?stage=${stage}`} className="inline-flex shrink-0 whitespace-nowrap items-center gap-2 min-h-11 border border-line rounded-full px-3 text-sm">{JOB_STAGE_LABELS[stage]}<span className="tabular-nums">{stageCounts.get(stage) ?? 0}</span></a>)}</div></Section>
    {alerts.length > 0 && <Box title="Cảnh báo" count={alerts.length}><ul>{alerts.map(item => <li key={item.id}><a className="flex flex-wrap gap-2 px-4 py-3 text-sm min-h-11" href={item.href}>{item.text}</a></li>)}</ul></Box>}
    <Box title="Đơn gần đây">{!db.orders.length ? <Empty text="Chưa có đơn hàng." cta={<a className="text-accent min-h-11 inline-flex items-center" href="#/admin/viec">Mở Sản xuất</a>} /> : <ul>{recent.map(o => <li key={o.code} className="border-t border-line first:border-0"><a href={`#/admin/viec/${o.code}`} className="flex items-center gap-3 px-4 py-3 min-h-11 text-sm"><div className="flex-1 min-w-0"><p className="truncate" title={`${findService(o.service)?.name ?? o.service} · ${o.brand}`}>{findService(o.service)?.name ?? o.service} · {o.brand}</p><p className="text-xs text-ink-3 truncate">{o.code} · {when(o.createdAt)}</p></div><div className="flex items-center gap-3 max-sm:grid max-sm:gap-0.5 max-sm:justify-items-end shrink-0 text-right"><span className="max-sm:order-2 max-sm:text-xs max-sm:text-ink-3">{o.status === 'awaiting_deposit' ? 'Chờ cọc' : JOB_STAGE_LABELS[o.job]}</span><span className="tabular-nums">{vnd(o.price.total)}</span></div></a></li>)}</ul>}</Box>
  </Page>
}
