import { orderStatus } from '../../lib/status'
import { ACTIVE_ORDER_LABEL, isActiveOrder } from '../../lib/admin-presentation'
import { useMemo, useState } from 'react'
import { CATALOG, findService, type ServiceCode } from '../../lib/catalog'
import { jobHref } from '../../lib/job-detail'
import { downloadOrdersCsv, ordersCsv } from '../../lib/orders-csv'
import { customerName, orderStatusAdmin, useStore, type Order } from '../../store'
import { hashParam, navigate as go } from '../../router'
import { periodStart, type KpiPeriod } from '../../lib/today-queue'
import { Btn, DataTable, EmptyState, FilterChips, Icon, Page, PageHead, StatusBadge, controlClass, day, vnd, type DataColumn } from '../../ui'

const COST_PCT: Record<ServiceCode, number> = { logo: 0.08, post: 0.07, video: 0.16, landing: 0.1 }
type Sort = 'createdAt' | 'total' | 'margin'
const GROUPS: [string, (o: Order) => boolean][] = [
  ['Tất cả', () => true], ['Chờ cọc', (o) => o.status === 'awaiting_deposit'], [ACTIVE_ORDER_LABEL, isActiveOrder],
  ['Chờ thanh toán cuối', (o) => o.status === 'awaiting_final'], ['Hoàn tất', (o) => o.status === 'completed'], ['Đã hủy', (o) => o.status === 'canceled'],
]

/** A-05: bảng đơn có lọc, sắp xếp, xuất CSV. */
export default function AdminOrders() {
  const { db } = useStore()
  const [g, setG] = useState(0)
  // Dashboard KPI "Đơn mới" links here with ?ky=1|7|30 (created today / in the last 7 or 30 days).
  const [days, setDays] = useState<KpiPeriod | null>(() => { const ky = Number(hashParam('ky')); return ky === 1 || ky === 7 || ky === 30 ? ky : null })
  const [svc, setSvc] = useState<'all' | ServiceCode>('all')
  const [cust, setCust] = useState('all')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<Sort>('createdAt')
  const rows = useMemo(() => db.orders
    .filter(GROUPS[g][1]).filter((o) => !days || o.status !== 'canceled' && o.createdAt >= periodStart(days)).filter((o) => svc === 'all' || o.service === svc).filter((o) => cust === 'all' || o.customer === cust)
    .filter((o) => !q || (o.code + customerName(db, o.customer) + o.brand).toLowerCase().includes(q.toLowerCase()))
    .map((o) => ({ o, margin: COST_PCT[o.service] === undefined ? null : Math.round((1 - COST_PCT[o.service]) * 100) }))
    .sort((a, b) => sort === 'total' ? b.o.price.total - a.o.price.total : sort === 'margin' ? (b.margin ?? -1) - (a.margin ?? -1) : b.o.createdAt - a.o.createdAt), [db, g, svc, cust, q, sort, days])
  const sum = rows.reduce((s, r) => s + r.o.price.total, 0), got = rows.reduce((s, r) => s + r.o.paid, 0)

  const exportCsv = () => downloadOrdersCsv(ordersCsv(rows.map(row => row.o), id => customerName(db, id), code => findService(code)?.name ?? code, orderStatusAdmin))
  const sel = `${controlClass} !w-auto max-sm:!w-full max-sm:min-w-0 max-sm:text-ui max-sm:!px-2`
  type Row = (typeof rows)[number]
  const columns: DataColumn<Row>[] = [
    { key: 'code', header: 'Mã', minWidth: 130, nowrap: true, className: 'font-mono text-xs', render: ({ o }) => <a href={jobHref(o.code, 'thanh-toan')} className="text-accent hover:underline">{o.code}</a> },
    { key: 'customer', header: 'Khách', minWidth: 160, mobile: 'title', render: ({ o }) => <a href={`#/admin/khach-hang/${o.customer}`} className="hover:underline underline-offset-4">{customerName(db, o.customer)}</a>, secondary: ({ o }) => o.brand && o.brand !== customerName(db, o.customer) ? o.brand : null },
    { key: 'service', header: 'Dịch vụ', minWidth: 140, render: ({ o }) => findService(o.service)?.name ?? o.service },
    { key: 'total', header: 'Tổng', align: 'end', nowrap: true, minWidth: 110, className: 'tabular-nums', render: ({ o }) => vnd(o.price.total) },
    { key: 'paid', header: 'Đã trả', align: 'end', nowrap: true, minWidth: 110, mobile: 'hide', className: 'tabular-nums', render: ({ o }) => vnd(o.paid) },
    { key: 'due', header: 'Còn lại', align: 'end', nowrap: true, minWidth: 110, className: 'tabular-nums', render: ({ o }) => <span className={o.price.total - o.paid > 0 && o.status !== 'canceled' ? 'text-warn-ink font-medium' : 'text-ink-3'}>{vnd(o.price.total - o.paid)}</span> },
    { key: 'status', header: 'Trạng thái', minWidth: 150, render: ({ o }) => <StatusBadge {...orderStatus(o)} /> },
    { key: 'margin', header: 'Biên ước tính', align: 'end', nowrap: true, minWidth: 110, mobile: 'hide', className: 'tabular-nums', render: ({ margin }) => margin === null ? '—' : `${margin}%` },
    { key: 'date', header: 'Ngày tạo', align: 'end', nowrap: true, minWidth: 104, className: 'tabular-nums text-xs text-ink-3', render: ({ o }) => day(o.createdAt) },
  ]

  return (
    <Page max={1280}>
      <PageHead title="Đơn & thanh toán" sub={`${rows.length} đơn · giá trị ${vnd(sum)} · đã thu ${vnd(got)}`} end={<Btn onClick={exportCsv} disabled={!rows.length} aria-label="Xuất CSV" title="Xuất CSV" className="max-sm:min-w-11 max-sm:!px-0"><Icon name="file" size={14} /><span className="max-sm:hidden">Xuất CSV</span></Btn>} />
      <div className="grid gap-3">
        {days && <div className="flex flex-wrap items-center gap-2 text-ui"><StatusBadge tone="accent" label={`Đơn tạo ${days === 1 ? 'hôm nay' : `trong ${days} ngày`}`} /><Btn size="s" onClick={() => { setDays(null); go('/admin/viec/don-hang') }}>Bỏ lọc thời gian</Btn></div>}
        <FilterChips label="Lọc theo trạng thái đơn" value={String(g)} onChange={v => setG(Number(v))} items={GROUPS.map(([l, fn], i) => ({ id: String(i), label: l, count: db.orders.filter(fn).length }))} />
        <div className="flex gap-2 flex-wrap max-sm:grid max-sm:grid-cols-3">
          <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Tìm mã, khách…" aria-label="Tìm đơn" className={`${controlClass} !w-56 max-sm:!w-full max-sm:col-span-3`} />
          <select value={svc} onChange={(e) => setSvc(e.target.value as ServiceCode)} aria-label="Dịch vụ" className={sel}><option value="all">Mọi dịch vụ</option>{CATALOG.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}</select>
          <select value={cust} onChange={(e) => setCust(e.target.value)} aria-label="Khách hàng" className={sel}><option value="all">Mọi khách</option>{db.customers.map((c) => <option key={c.id} value={c.id}>{c.name || 'Khách mới'}</option>)}</select>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sắp xếp" className={`${sel} ml-auto`}><option value="createdAt">Mới nhất</option><option value="total">Giá trị cao nhất</option><option value="margin">Biên dự kiến cao nhất</option></select>
        </div>
        <DataTable label="Đơn và thanh toán" columns={columns} rows={rows} rowKey={({ o }) => o.code}
          empty={<EmptyState title={db.orders.length ? 'Không có đơn nào khớp bộ lọc.' : 'Chưa có đơn hàng.'} hint={db.orders.length ? 'Bạn thử đổi bộ lọc hoặc xóa từ khóa tìm kiếm.' : 'Đơn được tạo khi khách chấp nhận báo giá; tiền cọc và các lần thanh toán hiện ở đây.'} />} />
        <p className="text-xs text-ink-3">Biên ước tính theo tỷ lệ chi phí trung bình của từng dịch vụ, chưa phải lãi thực.</p>
      </div>
    </Page>
  )
}
