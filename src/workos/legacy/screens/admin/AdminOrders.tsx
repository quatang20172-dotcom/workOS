import { ResponsiveTable, TableCell } from '../../ui/ResponsiveTable'
import { ACTIVE_ORDER_LABEL, isActiveOrder } from '../../lib/admin-presentation'
import { useMemo, useState } from 'react'
import { CATALOG, findService, type ServiceCode } from '../../lib/catalog'
import { jobHref } from '../../lib/job-detail'
import { downloadOrdersCsv, ordersCsv } from '../../lib/orders-csv'
import { customerName, orderStatusAdmin, useStore, type Order } from '../../store'
import { Btn, Empty, Icon, Page, PageHead, day, vnd } from '../../ui'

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
  const [svc, setSvc] = useState<'all' | ServiceCode>('all')
  const [cust, setCust] = useState('all')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<Sort>('createdAt')
  const rows = useMemo(() => db.orders
    .filter(GROUPS[g][1]).filter((o) => svc === 'all' || o.service === svc).filter((o) => cust === 'all' || o.customer === cust)
    .filter((o) => !q || (o.code + customerName(db, o.customer) + o.brand).toLowerCase().includes(q.toLowerCase()))
    .map((o) => ({ o, margin: COST_PCT[o.service] === undefined ? null : Math.round((1 - COST_PCT[o.service]) * 100) }))
    .sort((a, b) => sort === 'total' ? b.o.price.total - a.o.price.total : sort === 'margin' ? (b.margin ?? -1) - (a.margin ?? -1) : b.o.createdAt - a.o.createdAt), [db, g, svc, cust, q, sort])
  const sum = rows.reduce((s, r) => s + r.o.price.total, 0), got = rows.reduce((s, r) => s + r.o.paid, 0)

  const exportCsv = () => downloadOrdersCsv(ordersCsv(rows.map(row => row.o), id => customerName(db, id), code => findService(code)?.name ?? code, orderStatusAdmin))
  const sel = 'h-8 max-md:h-11 px-2 border border-line rounded-r text-[13px] bg-white'

  return (
    <Page max={1280}>
      <PageHead title="Đơn & thanh toán" sub={`${rows.length} đơn · giá trị ${vnd(sum)} · đã thu ${vnd(got)}`} end={<Btn onClick={exportCsv} disabled={!rows.length}><Icon name="file" size={14} /> Xuất CSV</Btn>} />
      <div className="grid gap-3">
        <div className="flex gap-1 flex-wrap">{GROUPS.map(([l, fn], i) => <button key={l} type="button" aria-pressed={g === i} onClick={() => setG(i)} className={`h-8 max-md:h-10 px-3 rounded-r text-[13px] ${g === i ? 'bg-hover font-medium' : 'text-ink-2 hover:bg-soft'}`}>{l} <span className="text-ink-3 font-normal">{db.orders.filter(fn).length}</span></button>)}</div>
        <div className="flex gap-2 flex-wrap">
          <input value={q} onChange={(e) => setQ(e.target.value)} type="search" placeholder="Tìm mã, khách…" aria-label="Tìm đơn" className={`${sel} w-56 max-sm:w-full focus-visible:ring-2 focus-visible:ring-accent`} />
          <select value={svc} onChange={(e) => setSvc(e.target.value as ServiceCode)} aria-label="Dịch vụ" className={sel}><option value="all">Mọi dịch vụ</option>{CATALOG.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}</select>
          <select value={cust} onChange={(e) => setCust(e.target.value)} aria-label="Khách hàng" className={sel}><option value="all">Mọi khách</option>{db.customers.map((c) => <option key={c.id} value={c.id}>{c.name || 'Khách mới'}</option>)}</select>
          <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="Sắp xếp" className={`${sel} ml-auto max-sm:ml-0`}><option value="createdAt">Mới nhất</option><option value="total">Giá trị cao nhất</option><option value="margin">Biên dự kiến cao nhất</option></select>
        </div>
        {rows.length === 0 ? <Empty text="Không có đơn nào khớp bộ lọc." hint="Thử đổi bộ lọc để xem đơn hàng khác." /> : (
          <div className="overflow-x-auto">
            <ResponsiveTable label="Đơn và thanh toán">
              <thead role="rowgroup"><tr role="row" className="text-left text-xs text-ink-3 border-b border-line [&>th]:font-normal [&>th]:py-2 [&>th]:pr-3"><th scope="col">Mã</th><th scope="col">Khách</th><th scope="col">Dịch vụ</th><th scope="col" className="text-right">Tổng</th><th scope="col" className="text-right">Đã trả</th><th scope="col" className="text-right">Còn lại</th><th scope="col">Trạng thái</th><th scope="col" className="text-right">Biên lãi</th><th scope="col" className="text-right">Ngày</th></tr></thead>
              <tbody role="rowgroup">{rows.map(({ o, margin }) => (
                <tr role="row" key={o.code}>
                  <TableCell label="Mã" className="font-mono text-xs"><a href={jobHref(o.code, 'thanh-toan')} onClick={e => e.stopPropagation()} className="hover:underline">{o.code}</a></TableCell>
                  <TableCell label="Khách"><a href={`#/admin/khach-hang/${o.customer}`} onClick={(e) => e.stopPropagation()} className="hover:underline underline-offset-4">{customerName(db, o.customer)}</a></TableCell>
                  <TableCell label="Dịch vụ">{findService(o.service)!.name}</TableCell>
                  <TableCell label="Tổng" className="text-right tabular-nums">{vnd(o.price.total)}</TableCell><TableCell label="Đã trả" className="text-right tabular-nums">{vnd(o.paid)}</TableCell>
                  <TableCell label="Còn lại" className={`text-right tabular-nums ${o.price.total - o.paid > 0 && o.status !== 'canceled' ? 'text-warn' : 'text-ink-3'}`}>{vnd(o.price.total - o.paid)}</TableCell>
                  <TableCell label="Trạng thái">{orderStatusAdmin(o)}</TableCell><TableCell label="Biên lãi" className="text-right tabular-nums">{margin === null ? '—' : `${margin}%`}</TableCell><TableCell label="Ngày" className="text-right font-mono text-xs text-ink-3">{day(o.createdAt)}</TableCell>
                </tr>
              ))}</tbody>
            </ResponsiveTable>
          </div>
        )}
      </div>
    </Page>
  )
}
