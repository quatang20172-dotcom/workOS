import { PipelineSummary } from '../../components/PipelineSummary'
import { useProductionPlanning } from '../../components/ProductionPlanning'
import { useMemo, useState } from 'react'
import { findService } from '../../lib/catalog'
import { JOB_STAGE_LABELS } from '../../lib/job-machine'
import { canStaff, useStore } from '../../store'
import { Box, Btn, DataTable, Empty, ErrorState, FilterChips, Icon, Page, PageHead, StatRow, StatusBadge, useLoadTimeout, vnd, when, type DataColumn } from '../../ui'
import { usePendingWork } from '../../components/PendingWork'
import { QUOTE_STATUS_LABEL } from '../../lib/quote-status'
import { attentionCounts, isLate, qcQueue } from '../../lib/attention'
import { groupPendingWork, groupRows, periodStart, sortQueue, type KpiPeriod, type QueueRow } from '../../lib/today-queue'
import { orderStatus } from '../../lib/status'
import { CareCustomersBox } from '../../components/ClientHealth'

const PERIODS: { id: `${KpiPeriod}`; label: string }[] = [{ id: '1', label: 'Hôm nay' }, { id: '7', label: '7 ngày' }, { id: '30', label: '30 ngày' }]
const ALERT_STAGES = ['on_hold', 'stalled', 'failed', 'escalated']

export default function AdminDashboard() {
  const { db, syncApp } = useStore()
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [period, setPeriod] = useState<`${KpiPeriod}`>('1')
  const pendingWork = usePendingWork()
  const showSla = canStaff(db, 'work.read')
  const now = Date.now()
  const counts = attentionCounts(db, pendingWork.data)
  const customer = (id: string) => (db.customers ?? []).find(c => c.id === id)?.name || 'Khách'

  const kpi = useMemo(() => {
    const start = periodStart(Number(period) as KpiPeriod)
    const revenue = (db.payments ?? []).filter(p => p.status === 'paid' && p.paidAt && p.paidAt >= start).reduce((n, p) => n + p.amount, 0)
    const created = (db.orders ?? []).filter(o => o.status !== 'canceled' && o.createdAt >= start).length
    const late = (db.orders ?? []).filter(o => isLate(o)).length
    return { revenue, created, late }
  }, [db.orders, db.payments, period])
  const periodLabel = PERIODS.find(p => p.id === period)!.label.toLowerCase()
  const financeRange = period === '30' ? 30 : 7

  const recent = useMemo(() => (db.orders ?? []).slice().sort((a, b) => b.createdAt - a.createdAt).slice(0, 5), [db.orders])
  const pendingQuotes = (db.quotes ?? []).filter(q => q.status === 'sent' && q.expiresAt > now).sort((a, b) => b.createdAt - a.createdAt)
  const newCustomers = (db.customers ?? []).filter(c => c.createdAt > now - 7 * 24 * 3600_000).sort((a, b) => b.createdAt - a.createdAt)

  return <Page max={1440}>
    <PageHead title="Tổng quan studio" sub="Việc cần làm trước, số liệu sau · giờ Việt Nam" end={<Btn size="s" aria-label="Làm mới" title="Làm mới" className="max-sm:min-w-11 max-sm:!px-0" disabled={refreshing} onClick={async () => { setRefreshing(true); setError(''); try { await syncApp(); pendingWork.reload() } catch { setError('Không tải được dữ liệu. Bạn hãy thử lại.') } finally { setRefreshing(false) } }}><Icon name="refresh" size={15} className={refreshing ? 'animate-spin' : ''} /><span className="max-sm:hidden">Làm mới</span></Btn>} />
    <div role="status" className="sr-only">{refreshing ? 'Đang cập nhật tổng quan…' : ''}</div>
    {error && <p role="alert" className="text-sm text-warn-ink">{error}</p>}
    <TodayQueue pendingWork={pendingWork} counts={counts} showSla={showSla} />
    <section aria-label="Chỉ số" className="grid gap-2 min-w-0">
      <div className="flex flex-wrap items-center gap-2"><h2 className="text-sm flex-1 whitespace-nowrap">Chỉ số {periodLabel}</h2><FilterChips label="Khoảng thời gian" items={PERIODS} value={period} onChange={setPeriod} /></div>
      <StatRow items={[
        { label: `Doanh thu đã thu · ${periodLabel}`, value: vnd(kpi.revenue), hint: 'Thanh toán đã xác nhận', href: `#/admin/tai-chinh/giao-dich?ky=${financeRange}` },
        { label: `Đơn mới · ${periodLabel}`, value: kpi.created, hint: 'Không tính đơn đã hủy', href: `#/admin/viec/don-hang?ky=${period}` },
        { label: 'Chờ kiểm tra chất lượng', value: counts.qc, hint: 'Hiện tại', href: '#/admin/hop-thu/duyet' },
        { label: 'Trễ hạn', value: kpi.late, hint: kpi.late ? 'Hiện tại · ưu tiên xử lý' : 'Hiện tại · đúng tiến độ', href: '#/admin/viec/bang-viec?loc=late' },
      ]} />
    </section>
    <div className="grid grid-cols-2 max-lg:grid-cols-1 gap-4 items-start">
      <PipelineSummary />
      <div className="grid gap-4 min-w-0">
        <Box title="Báo giá đang chờ khách" count={pendingQuotes.length} action={<a className="text-sm text-accent min-h-11 inline-flex items-center" href="#/admin/ban-hang/bao-gia">Tất cả báo giá</a>}>{pendingQuotes.length === 0 ? <Empty text="Không có báo giá đang chờ." hint="Báo giá mới từ khách hoặc từ hội thoại sẽ hiện ở đây." /> : <ul>{pendingQuotes.slice(0, 5).map(q => <li key={q.code} className="border-t border-line first:border-0"><a href={`#/admin/bao-gia/${encodeURIComponent(q.code)}`} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 min-h-11 text-sm"><div className="flex-1 min-w-0"><p className="truncate" title={`${customer(q.customer)} · ${q.packageSnapshot?.name ?? findService(q.service)?.name ?? q.service}`}>{customer(q.customer)} · {q.packageSnapshot?.name ?? findService(q.service)?.name ?? q.service}</p><p className="text-xs text-ink-3"><span className="font-mono">{q.code}</span> · {QUOTE_STATUS_LABEL.sent} · {when(q.createdAt)}</p></div><span className="tabular-nums">{vnd(q.price.total)}</span></a></li>)}</ul>}</Box>
        <CareCustomersBox />
        <Box title="Khách mới 7 ngày" count={newCustomers.length} action={<a className="text-sm text-accent min-h-11 inline-flex items-center" href="#/admin/khach-hang/danh-sach">Danh sách khách</a>}>{newCustomers.length === 0 ? <Empty text="Chưa có khách mới trong 7 ngày." hint="Khách đăng ký sẽ hiện ở đây." /> : <ul>{newCustomers.slice(0, 5).map(c => <li key={c.id} className="border-t border-line first:border-0"><a href={`#/admin/khach-hang/${encodeURIComponent(c.id)}/thong-tin`} className="flex items-center gap-3 px-4 py-3 min-h-11 text-sm"><div className="flex-1 min-w-0"><p className="truncate" title={c.name || 'Khách mới'}>{c.name || 'Khách mới'}</p><p className="text-xs text-ink-3 truncate" title={c.email}>{c.email}</p></div><span className="text-xs text-ink-3">{when(c.createdAt)}</span></a></li>)}</ul>}</Box>
      </div>
    </div>
    <section aria-label="Đơn gần đây" className="grid gap-2 min-w-0">
      <div className="flex items-center gap-2"><h2 className="text-sm flex-1">Đơn gần đây</h2><a className="text-sm text-accent min-h-11 inline-flex items-center" href="#/admin/viec/don-hang">Tất cả đơn</a></div>
      <DataTable label="Đơn gần đây" rows={recent} rowKey={o => o.code} empty={<Empty text="Chưa có đơn hàng." cta={<a className="text-accent min-h-11 inline-flex items-center" href="#/admin/viec">Mở Sản xuất</a>} />} columns={[
        { key: 'code', header: 'Mã', minWidth: 130, nowrap: true, className: 'font-mono text-xs', render: o => <a href={`#/admin/viec/${encodeURIComponent(o.code)}`} className="text-accent hover:underline">{o.code}</a> },
        { key: 'customer', header: 'Khách · dịch vụ', minWidth: 220, mobile: 'title', render: o => customer(o.customer), secondary: o => findService(o.service)?.name ?? o.service },
        { key: 'status', header: 'Trạng thái', minWidth: 150, render: o => <StatusBadge {...orderStatus(o)} /> },
        { key: 'created', header: 'Tạo lúc', minWidth: 130, nowrap: true, mobile: 'hide', render: o => when(o.createdAt) },
        { key: 'total', header: 'Tổng', align: 'end', minWidth: 110, nowrap: true, className: 'tabular-nums', render: o => vnd(o.price.total) },
      ] satisfies DataColumn<(typeof recent)[number]>[]} />
    </section>
  </Page>
}

function TodayQueue({ pendingWork, counts, showSla }: { pendingWork: ReturnType<typeof usePendingWork>; counts: ReturnType<typeof attentionCounts>; showSla: boolean }) {
  const { db } = useStore()
  const planning = useProductionPlanning(undefined, !showSla)
  const { data, error, reload } = pendingWork
  const timedOut = useLoadTimeout(!data && !error)
  const now = Date.now()
  const customer = (id: string) => (db.customers ?? []).find(c => c.id === id)?.name || 'Khách'
  const orderRef = (o: { code: string; customer: string }) => ({ label: `${o.code} · ${customer(o.customer)}`, href: `#/admin/viec/${encodeURIComponent(o.code)}` })
  const rows = useMemo(() => {
    const extra: QueueRow[] = []
    const qc = qcQueue(db)
    if (qc.length) extra.push({ key: 'qc', type: 'Kiểm tra chất lượng', tone: 'accent', title: 'Bản nháp chờ studio kiểm tra', count: qc.length, refs: qc.map(o => ({ ...orderRef(o), href: `#/admin/viec/${encodeURIComponent(o.code)}/duyet` })), overdue: qc.some(o => o.dueAt < now), dueAt: Math.min(...qc.map(o => o.dueAt)), action: { label: 'Kiểm tra', href: '#/admin/hop-thu/duyet' } })
    const unread = (db.threads ?? []).filter(t => t.unread > 0)
    if (unread.length) extra.push({ key: 'chat', type: 'Hội thoại', tone: 'info', title: 'Tin nhắn khách chưa đọc', count: counts.unread, refs: unread.map(t => ({ label: customer(t.customer), href: `#/admin/hop-thu/${t.id}` })), overdue: false, action: { label: 'Trả lời', href: unread.length === 1 ? `#/admin/hop-thu/${unread[0].id}` : '#/admin/hop-thu/hoi-thoai' } })
    const sla = planning.data?.orders ?? []
    const late = sla.filter(o => o.risk === 'late'), tight = sla.filter(o => o.risk === 'tight')
    const orderOf = (code: string) => (db.orders ?? []).find(o => o.code === code)
    if (late.length) extra.push({ key: 'sla-late', type: 'SLA', tone: 'danger', title: 'Có nguy cơ trễ hạn (ước lượng SLA)', count: late.length, refs: late.map(o => orderRef(orderOf(o.code) ?? { code: o.code, customer: '' })), overdue: false, action: { label: 'Phân công lại', href: '#/admin/viec/bang-viec?loc=late' } })
    if (tight.length) extra.push({ key: 'sla-tight', type: 'SLA', tone: 'warn', title: 'Sát hạn', count: tight.length, refs: tight.map(o => orderRef(orderOf(o.code) ?? { code: o.code, customer: '' })), overdue: false, action: { label: 'Xem bảng việc', href: '#/admin/viec/bang-viec?loc=attention' } })
    const alerts: QueueRow[] = [
      ...(db.orders ?? []).filter(o => o.status !== 'canceled' && o.status !== 'awaiting_deposit' && (o.capHit || ALERT_STAGES.includes(o.job))).map(o => ({ key: `alert-${o.code}`, type: 'Cảnh báo', tone: 'danger' as const, title: o.capHit ? 'Chạm trần chi phí AI' : JOB_STAGE_LABELS[o.job], count: 1, refs: [orderRef(o)], overdue: false, action: { label: 'Mở', href: `#/admin/viec/${encodeURIComponent(o.code)}` }, listHref: '#/admin/viec/bang-viec?loc=attention' })),
      ...(db.runtimes ?? []).filter(r => ['paused', 'disconnected'].includes(r.status)).map(r => ({ key: `runtime-${r.id}`, type: 'Cảnh báo', tone: 'danger' as const, title: r.status === 'paused' ? 'Kết nối AI đang dừng khẩn cấp' : 'Kết nối AI chưa kết nối', count: 1, refs: [{ label: r.name, href: '#/admin/agent/ket-noi' }], overdue: false, action: { label: 'Mở', href: '#/admin/agent/ket-noi' }, listHref: '#/admin/agent/ket-noi' })),
      ...(db.agents ?? []).filter(a => a.capDay > 0 && a.spentToday >= a.capDay * 0.8).map(a => ({ key: `agent-${a.id}`, type: 'Cảnh báo', tone: 'warn' as const, title: 'Trợ lý AI gần chạm trần chi phí ngày', count: 1, refs: [{ label: `${a.name} · ${Math.round(a.spentToday / a.capDay * 100)}%`, href: '#/admin/agent' }], overdue: false, action: { label: 'Mở', href: '#/admin/agent' }, listHref: '#/admin/agent' })),
      ...(db.offers ?? []).filter(o => o.status === 'delivered').map(o => ({ key: `offer-${o.id}`, type: 'Đối tác', tone: 'accent' as const, title: 'Đối tác đã giao, cần kiểm tra', count: 1, refs: [{ label: o.title || o.id, href: `#/admin/viec/doi-tac/viec/${o.id}` }], overdue: false, action: { label: 'Kiểm tra', href: `#/admin/viec/doi-tac/viec/${o.id}` }, listHref: '#/admin/viec/doi-tac' })),
      ...(db.providers ?? []).filter(p => p.status === 'pending').map(p => ({ key: `partner-${p.id}`, type: 'Đối tác', tone: 'neutral' as const, title: 'Hồ sơ đối tác chờ duyệt', count: 1, refs: [{ label: p.name, href: '#/admin/viec/doi-tac' }], overdue: false, action: { label: 'Duyệt', href: '#/admin/viec/doi-tac' }, listHref: '#/admin/viec/doi-tac' })),
    ]
    return sortQueue([...groupPendingWork(data?.items ?? [], data?.userId), ...extra, ...groupRows(alerts)])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, db, planning.data, counts.unread])
  const [all, setAll] = useState(false)
  const visible = all ? rows : rows.slice(0, 8)
  const loading = !data && !error && !timedOut
  return <section aria-labelledby="today-queue" className="border border-line rounded-r2 bg-white min-w-0">
    <header className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 max-sm:px-3 pt-3 pb-2">
      <h2 id="today-queue" className="text-base flex-1 min-w-[12rem]">Việc cần bạn xử lý hôm nay</h2>
      <nav aria-label="Hàng việc" className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-3">
        <a href="#/admin/hop-thu/viec-cho" className="inline-flex items-center gap-1 min-h-8 hover:text-ink">Việc chờ của bạn <b className="text-ink tabular-nums font-medium">{counts.pending ?? '…'}</b></a>
        <a href="#/admin/hop-thu/duyet" className="inline-flex items-center gap-1 min-h-8 hover:text-ink">Chờ kiểm tra <b className="text-ink tabular-nums font-medium">{counts.qc}</b></a>
        <a href="#/admin/hop-thu/hoi-thoai" className="inline-flex items-center gap-1 min-h-8 hover:text-ink">Tin chưa đọc <b className="text-ink tabular-nums font-medium">{counts.unread}</b></a>
      </nav>
    </header>
    {(error || timedOut) && <div className="px-4 max-sm:px-3 pb-3"><ErrorState message={error || 'Không tải được việc chờ: máy chủ phản hồi quá lâu.'} onRetry={reload} /></div>}
    {!rows.length && loading ? <p role="status" className="px-4 pb-4 text-ui text-ink-3">Đang tải việc chờ…</p>
      : !rows.length ? <div className="px-4 pb-4"><Empty text="Không có việc cần xử lý." hint="Hôm nay mọi việc đang chạy đúng tiến độ." cta={<a href="#/admin/viec/bang-viec" className="min-h-11 inline-flex items-center text-accent">Xem bảng việc</a>} /></div>
      : <ul className="border-t border-line">{visible.map(row => <QueueItem key={row.key} row={row} />)}</ul>}
    {loading && rows.length > 0 && <p role="status" className="px-4 py-2 text-xs text-ink-3 border-t border-line">Đang tải thêm việc chờ…</p>}
    {rows.length > 8 && <div className="border-t border-line px-4 py-1"><Btn kind="plain" size="s" onClick={() => setAll(v => !v)}>{all ? 'Thu gọn' : `Xem thêm ${rows.length - 8} mục`}</Btn></div>}
  </section>
}

function QueueItem({ row }: { row: QueueRow }) {
  const shown = row.refs.slice(0, 3)
  return <li className="flex items-center gap-3 max-sm:gap-2 px-4 max-sm:px-3 py-3 border-t border-line first:border-0 min-w-0 max-sm:flex-wrap">
    <div className="flex-1 min-w-0 grid gap-1">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
        <StatusBadge tone={row.tone} label={row.type} />
        <p className="text-sm font-medium min-w-0 [overflow-wrap:anywhere]">{row.title}</p>
        {row.count > 1 && <span className="rounded-full bg-soft px-2 py-0.5 text-xs tabular-nums" aria-label={`${row.count} mục`}>×{row.count}</span>}
        {row.overdue && <StatusBadge tone="danger" label="Quá hạn" />}
        {row.mine === false && <span className="text-xs text-ink-3">Đang chờ {row.owner ?? 'người khác'}</span>}
      </div>
      <p className="text-xs text-ink-3 min-w-0 [overflow-wrap:anywhere]">
        {shown.map((ref, i) => <span key={ref.label + i}>{i > 0 && ', '}<a href={ref.href} className="hover:text-ink hover:underline underline-offset-4">{ref.label}</a></span>)}
        {row.refs.length > shown.length && <span>{` và ${row.refs.length - shown.length} mục khác`}</span>}
        {row.owner && row.mine !== false && <span>{' · Phụ trách: '}{row.owner}</span>}
        {row.dueAt !== undefined && Number.isFinite(row.dueAt) && <span>{row.overdue ? ' · Hạn ' : ' · Hạn '}{when(row.dueAt)}</span>}
      </p>
    </div>
    <a href={row.action.href} className={`inline-flex items-center justify-center min-h-9 max-md:min-h-11 px-3 rounded-r text-ui font-medium whitespace-nowrap shrink-0 max-sm:w-full ${row.overdue || row.tone === 'danger' ? 'bg-accent text-white hover:bg-accent-ink' : 'border border-line bg-white hover:bg-soft'}`}>{row.action.label}</a>
  </li>
}
