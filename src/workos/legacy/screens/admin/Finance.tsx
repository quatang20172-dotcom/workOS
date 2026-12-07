import { ResponsiveTable, TableCell } from '../../ui/ResponsiveTable'
import { useState, useTransition } from 'react'
import type { StaffPermission } from '@/workos/lib/staffPermissions'
import { settleManagedPayment } from '@/workos/actions/payment'
import { AgentCostReport } from '../../components/AgentCostReport'
import { BillingPanel } from '../../components/BillingPanel'
import { financeTicks, financeWindowStart, type FinanceRange } from '../../lib/finance-report'
import { printOrderReceipt } from '../../lib/receipt'
import { canStaff, customerName, useStore, type Payment } from '../../store'
import { Btn, Empty, Page, PageHead, StatRow, vnd, when } from '../../ui'

const RANGES: FinanceRange[] = [7, 30, 90]
// These inherited service ratios are planning estimates, not provider charges.
const COST_PCT: Record<string, number> = { logo: 0.08, post: 0.07, video: 0.16, landing: 0.1 }
const statusLabels = { pending: 'Chờ thanh toán', paid: 'Đã thanh toán', expired: 'Hết hạn' }
type FinanceView = 'overview' | 'transactions' | 'costs'

export default function Finance({ view = 'overview' }: { view?: FinanceView }) {
  const { db, markPaid } = useStore()
  // Dashboard KPI links here with ?ky=7|30|90.
  const [range, setRange] = useState<FinanceRange>(() => { const ky = Number(new URLSearchParams(window.location.hash.split('?')[1] || '').get('ky')); return ky === 7 || ky === 90 ? ky : 30 })
  const [status, setStatus] = useState<Payment['status'] | ''>('')
  const [query, setQuery] = useState('')
  const [settling, startSettling] = useTransition()
  const [error, setError] = useState('')
  const now = Date.now()
  const since = financeWindowStart(range, now)
  const canManage = canStaff(db, 'finance.manage')
  const canReceipt = (['work.read', 'work.manage', 'approvals.manage', 'orders.read', 'finance.manage'] satisfies StaffPermission[]).some(p => canStaff(db, p))
  const canReadOrderSnapshot = canStaff(db, 'work.read') || canStaff(db, 'orders.read') || canStaff(db, 'approvals.manage')
  const fee = db.settings.gateway === 'SePay' ? 300 : 0
  const pays = db.payments.filter(p => p.status === 'paid' && p.method === 'qr' && (p.paidAt ?? 0) >= since && (p.paidAt ?? 0) <= now)
  const costOf = (p: Payment) => {
    const service = db.orders.find(o => o.code === p.orderCode)?.service
    return (service ? p.amount * (COST_PCT[service] ?? 0.1) : 0) + fee
  }
  const revenue = pays.reduce((sum, p) => sum + p.amount, 0)
  const booked = db.orders.filter(o => o.createdAt >= since && o.createdAt <= now && o.status !== 'canceled' && o.status !== 'awaiting_deposit').reduce((sum, o) => sum + o.price.total, 0)
  const completeEstimate = pays.length > 0 && pays.every(p => db.orders.some(o => o.code === p.orderCode))
  const estimatedCost = pays.reduce((sum, p) => sum + costOf(p), 0)
  const ticks = financeTicks(range)
  const buckets = Array.from({ length: range }, (_, index) => {
    const start = since + index * 86_400_000
    const daily = pays.filter(p => p.paidAt! >= start && p.paidAt! < start + 86_400_000)
    return { start, revenue: daily.reduce((sum, p) => sum + p.amount, 0), cost: daily.reduce((sum, p) => sum + costOf(p), 0) }
  })
  const max = Math.max(1, ...buckets.flatMap(b => [b.revenue, b.cost]))
  const filtered = db.payments.filter(p => (!status || p.status === status) && [p.ref, p.id, p.orderCode ?? ''].some(value => value.toLocaleLowerCase('vi-VN').includes(query.trim().toLocaleLowerCase('vi-VN')))).slice().sort((a, b) => b.createdAt - a.createdAt)
  const date = (time: number) => new Date(time).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', timeZone: 'Asia/Ho_Chi_Minh' })

  return <Page max={1280}>
    <PageHead title={view === 'overview' ? 'Tổng quan tài chính' : view === 'transactions' ? 'Giao dịch & đối soát' : 'Chi phí AI'} sub={view === 'overview' ? 'Giá trị đơn theo ngày tạo và tiền VietQR theo ngày nhận trong kỳ; không cộng lại thanh toán credit.' : undefined} />
    {view === 'costs' ? <>
      <AgentCostReport />
      <BillingPanel canManage={canManage} />
    </> : view === 'transactions' ? <>
      <div className="flex flex-wrap gap-3 max-sm:grid max-sm:grid-cols-[minmax(0,1fr)_auto]">
        <label className="grid gap-1 text-xs flex-1 min-w-0">Tìm mã giao dịch hoặc đơn hàng<input className="min-h-11 border border-line rounded-r px-3 text-sm" value={query} onChange={e => setQuery(e.target.value)} placeholder="Mã tham chiếu, mã đơn…" /></label>
        <label className="grid gap-1 text-xs">Trạng thái<select className="min-h-11 border border-line rounded-r px-3 text-sm" value={status} onChange={e => setStatus(e.target.value as Payment['status'] | '')}><option value="">Tất cả</option>{Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      </div>
      {error && <p role="alert" className="text-sm text-warn">{error}</p>}
      <section className="grid gap-3 min-w-0"><h2 className="text-sm">Bảng thanh toán</h2>
        {!filtered.length ? <Empty text="Không có giao dịch phù hợp." hint="Thử đổi bộ lọc hoặc từ khóa." /> : <div className="ui-data-wrap overflow-x-auto border border-line rounded-r2"><ResponsiveTable label="Giao dịch và đối soát">
          <thead role="rowgroup"><tr role="row" className="border-b border-line text-left [&>th]:p-3"><th scope="col">Mã giao dịch</th><th scope="col">Khách hàng / đơn</th><th scope="col">Thời điểm</th><th scope="col">Số tiền</th><th scope="col">Trạng thái</th><th scope="col">Thao tác</th></tr></thead>
          <tbody role="rowgroup">{filtered.map(p => <tr role="row" key={p.id}><TableCell label="Mã giao dịch" className="font-mono">{p.ref}<span className="block text-xs text-ink-3">{p.method === 'qr' ? 'VietQR' : 'Credit'}</span></TableCell><TableCell label="Khách hàng / đơn">{customerName(db, p.customer)}<span className="block text-xs text-ink-3">{p.orderCode ?? p.resourceName ?? p.planCode ?? '—'}</span></TableCell><TableCell label="Thời điểm">{when(p.paidAt ?? p.createdAt)}</TableCell><TableCell label="Số tiền" className="tabular-nums whitespace-nowrap">{vnd(p.amount)}</TableCell><TableCell label="Trạng thái">{statusLabels[p.status]}</TableCell><TableCell label="Thao tác"><div className="flex flex-wrap gap-2">
            {canManage && p.status === 'pending' && p.method === 'qr' && <Btn size="s" disabled={settling} onClick={() => startSettling(async () => {
              setError('')
              try {
                const result = await settleManagedPayment(p.id)
                if (!result.ok) { setError(result.error); return }
                if (p.kind === 'deposit') window.__lovableEvents?.track?.('project.quote_deposit_paid', { payment_method: 'bank_transfer', amount_vnd: p.amount })
                markPaid(p.id)
              } catch (e) { setError(e instanceof Error ? e.message : 'Không đối soát được giao dịch.') }
            })}>Xác nhận đã nhận</Btn>}
            {canReceipt && p.status === 'paid' && p.orderCode && <Btn size="s" onClick={() => { setError(''); void printOrderReceipt(p.orderCode!).catch(e => setError(e instanceof Error ? e.message : 'Không mở được biên nhận.')) }}>Biên nhận</Btn>}
          </div></TableCell></tr>)}</tbody>
        </ResponsiveTable></div>}
        <p className="text-xs text-ink-3">Biên nhận đơn hàng dùng chứng từ hiện có; cần quyền đọc đơn. Gói tháng và tài nguyên số chưa có biên nhận riêng.</p>
      </section>
    </> : <>
      <div role="group" aria-label="Khoảng thời gian tài chính" className="inline-flex self-start gap-0.5 p-0.5 rounded-r bg-soft max-w-full overflow-x-auto no-scrollbar">{RANGES.map(days => <button key={days} type="button" aria-pressed={range === days} onClick={() => setRange(days)} className={`shrink-0 whitespace-nowrap min-h-9 max-md:min-h-11 px-3 rounded-r text-ui ${range === days ? 'bg-white text-ink font-medium shadow-sm' : 'text-ink-2 hover:text-ink'}`}>{days} ngày</button>)}</div>
      <StatRow items={[
        { label: 'Doanh thu', value: canReadOrderSnapshot ? vnd(booked) : '—', hint: canReadOrderSnapshot ? 'Giá trị đơn đủ cọc trong kỳ; chưa phải doanh thu kế toán' : 'Cần quyền đọc đơn để xem giá trị đơn' },
        { label: 'Đã thu', value: vnd(revenue), hint: `${pays.length} giao dịch VietQR đã xác nhận` },
        { label: 'Chi phí AI', value: 'Chưa xác nhận', hint: 'Xem credit thực tế tại tab Chi phí AI; chưa có giá vốn VNĐ' },
        { label: 'Biên lãi ước tính', value: revenue && completeEstimate ? `${Math.round((revenue - estimatedCost) / revenue * 100)}%` : '—', hint: 'Trên tiền VietQR đã thu, theo tỷ lệ dịch vụ và phí cổng; chưa phải lãi thực' },
      ]} />
      <section className="grid gap-4 min-w-0"><h2 className="text-sm">Doanh thu & chi phí ước tính</h2>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-ink-3" aria-label="Chú giải biểu đồ"><span className="inline-flex items-center gap-2"><i className="size-2 bg-accent" />Doanh thu đã thu (VietQR)</span><span className="inline-flex items-center gap-2"><i className="size-2 bg-ink-3" />Chi phí ước tính</span></div>
        <p className="text-xs text-ink-3">Chi phí theo tỷ lệ model + tool kế thừa và phí cổng; chưa phải chi phí nhà cung cấp xác nhận. Gói tháng, tài nguyên chưa có ước tính model/tool.</p>
        {!pays.length ? <Empty text="Không có doanh thu trong kỳ này." hint="Chọn kỳ khác để xem doanh thu đã ghi nhận." /> : <div role="img" aria-label={`Biểu đồ tiền đã thu VietQR và chi phí ước tính ${range} ngày, đơn vị VNĐ`}>
          <div className="grid h-48 gap-px items-end border-b border-line" style={{ gridTemplateColumns: `repeat(${range}, minmax(0, 1fr))` }}>{buckets.map(b => <div key={b.start} className="h-full flex items-end gap-px" title={`${date(b.start)} · Đã thu ${vnd(b.revenue)} · Chi phí ước tính ${vnd(Math.round(b.cost))}`}><span className="flex-1 bg-accent rounded-t-sm" style={{ height: `${b.revenue / max * 100}%` }} /><span className="flex-1 bg-ink-3/60 rounded-t-sm" style={{ height: `${b.cost / max * 100}%` }} /></div>)}</div>
          <div className="relative h-7 mt-2 text-[10px] sm:text-xs tabular-nums text-ink-3">{ticks.map(index => <span key={index} className="absolute whitespace-nowrap" style={{ left: `${index / (range - 1) * 100}%`, transform: index === 0 ? undefined : index === range - 1 ? 'translateX(-100%)' : 'translateX(-50%)' }}>{date(buckets[index].start)}</span>)}</div>
        </div>}
      </section>
      <section className="grid gap-3"><h2 className="text-sm">Giao dịch gần đây</h2>{!pays.length ? <p className="text-sm text-ink-3">Chưa có giao dịch trong kỳ.</p> : <ul>{pays.slice().sort((a, b) => b.paidAt! - a.paidAt!).slice(0, 8).map(p => <li key={p.id} className="flex flex-wrap gap-x-3 gap-y-1 py-3 border-b border-line text-sm"><span className="flex-1 min-w-0 break-words">{customerName(db, p.customer)} · {p.orderCode ?? p.resourceName ?? 'Gói tháng'}</span><span className="tabular-nums">{vnd(p.amount)}</span><span className="w-full text-xs text-ink-3 break-all">{p.ref} · {when(p.paidAt!)}</span></li>)}</ul>}</section>
    </>}
  </Page>
}
