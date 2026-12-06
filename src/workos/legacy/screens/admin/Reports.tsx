import { PipelineFunnel } from '../../components/PipelineFunnel'
import FeedbackReport from '../../components/FeedbackReport'
import { OperationsReport } from '../../components/OperationsReport'
import { useState } from 'react'
import { reportsCsv } from '../../lib/finance-report'
import { CATALOG, findService } from '../../lib/catalog'
import { useStore } from '../../store'
import { Btn, Icon, Page, PageHead, vnd } from '../../ui'

// Tỷ lệ chi phí model ước tính theo dịch vụ (cùng giả định với Tổng quan).
const COST_PCT: Record<string, number> = { logo: 0.08, post: 0.07, video: 0.16, landing: 0.1 }

/** Service performance and operational reporting, without duplicate sales metrics. */
export default function Reports() {
  const { db, syncApp, appLoading, appLoadError } = useStore()
  const [period, setPeriod] = useState<7 | 30 | 90 | 0>(30)
  const since = period ? Date.now() - period * 86_400_000 : 0
  if (appLoadError) return <Page><PageHead title="Báo cáo" /><p role="alert">{appLoadError}</p><Btn onClick={() => void syncApp().catch(() => undefined)}>Thử tải lại</Btn></Page>
  if (appLoading && !db.orders.length && !db.payments.length) return <Page><PageHead title="Báo cáo" /><p role="status">Đang tải báo cáo…</p></Page>
  const serviceCodes = new Set([...CATALOG.map(service => service.code), ...db.orders.map(order => order.service)])
  const rows = [...serviceCodes].map(code => {
    const s = findService(code)
    const os = db.orders.filter((o) => o.service === s.code && o.createdAt >= since && o.status !== 'canceled' && o.status !== 'awaiting_deposit')
    const done = os.filter((o) => o.job === 'completed' || o.job === 'accepted')
    const dated = done.filter(o => o.completedAt !== undefined)
    const onTime = dated.filter(o => (o.completedAt ?? Infinity) <= o.dueAt).length
    const rejected = os.filter((o) => o.rejectNote).length
    const rev = os.length ? os.reduce((n, o) => n + o.revisionsUsed, 0) / os.length : 0
    const value = os.reduce((n, o) => n + o.price.total, 0)
    return { s, n: os.length, done: done.length, dated: dated.length, onTime, rejected, rev, value, cost: Math.round(value * (COST_PCT[s.code] ?? 0.1)) }
  })
  const tot = rows.reduce((t, r) => ({ n: t.n + r.n, value: t.value + r.value, cost: t.cost + r.cost, rejected: t.rejected + r.rejected }), { n: 0, value: 0, cost: 0, rejected: 0 })

  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '—')
  const exportCsv = () => {
    const head = ['Dịch vụ', 'Đơn', 'Hoàn tất', 'Đúng hạn', 'Bị trả lại', 'Lượt sửa TB', 'Giá trị', 'Chi phí agent ước tính']
    const body = rows.map((r) => [r.s.name, r.n, r.done, pct(r.onTime, r.dated), r.rejected, r.rev.toFixed(1), r.value, r.cost])
    const csv = reportsCsv([head, ...body])
    const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `bao-cao-ai-studio-${period || 'toan-bo'}-ngay.csv`
    a.click()
    URL.revokeObjectURL(url)
  }
  return (
    <Page max={1180}>
      <PageHead title="Báo cáo" sub={`Số liệu ${period ? `${period} ngày gần nhất` : 'toàn bộ thời gian'}; chi phí model là ước tính.`} end={<Btn onClick={exportCsv}><Icon name="file" size={14} /> Xuất CSV</Btn>} />
      <div className="flex items-center gap-1 border border-line rounded-r p-1 self-start" role="group" aria-label="Khoảng thời gian báo cáo">
        {([7, 30, 90, 0] as const).map((d) => <button key={d} type="button" aria-pressed={period === d} onClick={() => setPeriod(d)} className={`min-h-8 px-3 rounded-r text-[13px] ${period === d ? 'bg-ink text-white font-medium' : 'text-ink-2 hover:bg-soft'}`}>{d ? `${d} ngày` : 'Toàn bộ'}</button>)}
      </div>
      <PipelineFunnel since={since} />
      <OperationsReport />
      <FeedbackReport since={since} />
      <section className="border border-line rounded-r2 p-4 grid gap-2"><h2 className="text-sm">Ngưỡng 1 tỷ/năm (HKD)</h2><p className="text-sm">{vnd(db.payments.filter(p => p.status === 'paid' && p.paidAt && new Date(p.paidAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).slice(0, 4) === new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).slice(0, 4)).reduce((n, p) => n + p.amount, 0))} / {vnd(1_000_000_000)}</p><p className="text-xs text-ink-3">Tiền đã thu trong năm theo giờ Việt Nam; số tham khảo để theo dõi mô hình thuế.</p></section>
      <dl className="grid grid-cols-3 max-lg:grid-cols-2 border border-line rounded-r2 divide-x divide-line max-lg:divide-x-0 [&>div]:p-4">
        <div><dt className="text-xs text-ink-3">Giá trị đơn</dt><dd className="text-xl font-mono">{vnd(tot.value)}</dd></div>
        <div><dt className="text-xs text-ink-3">Chi phí agent ước tính</dt><dd className="text-xl font-mono">{vnd(tot.cost)}</dd><dd className="text-xs text-ink-3">{pct(tot.cost, tot.value)} giá trị</dd></div>
        <div><dt className="text-xs text-ink-3">Tỷ lệ bị trả lại khi duyệt</dt><dd className="text-xl font-mono">{pct(tot.rejected, tot.n)}</dd></div>
      </dl>
      <section className="grid gap-2">
        <h2 className="text-sm">Theo dịch vụ</h2>
        <div className="overflow-x-auto border border-line rounded-r2">
          <table className="w-full text-[13px] min-w-[760px]">
            <thead><tr className="text-left text-xs text-ink-3 border-b border-line [&>th]:font-normal [&>th]:p-2.5"><th>Dịch vụ</th><th>Đơn</th><th>Hoàn tất</th><th>Đúng hạn</th><th>Bị trả lại</th><th>Lượt sửa TB</th><th className="text-right">Giá trị</th><th className="text-right">Chi phí agent ước tính</th></tr></thead>
            <tbody>{rows.map((r) => <tr key={r.s.code} className="border-b border-line last:border-0 [&>td]:p-2.5 tabular-nums"><td className="font-medium">{r.s.name}</td><td>{r.n}</td><td>{r.done}</td><td>{pct(r.onTime, r.dated)}</td><td>{r.rejected}</td><td>{r.rev.toFixed(1)}</td><td className="text-right font-mono">{vnd(r.value)}</td><td className="text-right font-mono">{vnd(r.cost)}</td></tr>)}</tbody>
          </table>
        </div>
      </section>
    </Page>
  )
}
