import { useState } from 'react'
import { findService } from '../../lib/catalog'
import { JOB_STAGE_LABELS, JOB_STATES } from '../../lib/job-machine'
import { useStore } from '../../store'
import { Box, Btn, Empty, Page, PageHead, Section, StatRow, vnd, when } from '../../ui'
import PendingWork from '../../components/PendingWork'

const COST_PCT: Record<string, number> = { logo: 0.08, post: 0.07, video: 0.16, landing: 0.1 }
const stages = JOB_STATES.filter(stage => stage !== 'canceled')

export default function AdminDashboard() {
  const { db, syncApp } = useStore()
  const [refreshing, setRefreshing] = useState(false)
  const [revision, setRevision] = useState(0)
  const [error, setError] = useState('')
  const date = (t: number) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })
  const today = db.payments.filter(p => p.status === 'paid' && p.paidAt && date(p.paidAt) === date(Date.now())).reduce((n, p) => n + p.amount, 0)
  const live = db.orders.filter(o => o.status !== 'canceled' && o.status !== 'awaiting_deposit')
  const running = live.filter(o => !['accepted', 'completed', 'failed'].includes(o.job))
  const sales = live.reduce((n, o) => n + o.price.total, 0)
  const cost = live.reduce((n, o) => n + o.price.total * (COST_PCT[o.service] ?? 0.1), 0)
  const alerts = [
    ...live.filter(o => o.capHit || ['on_hold', 'stalled', 'failed', 'escalated'].includes(o.job)).map(o => ({ id: o.code, text: `${o.code} · ${o.brand} · ${o.capHit ? 'Chạm trần chi phí' : JOB_STAGE_LABELS[o.job]}`, href: `#/admin/viec/${o.code}` })),
    ...db.runtimes.filter(r => ['paused', 'disconnected'].includes(r.status)).map(r => ({ id: `runtime-${r.id}`, text: `${r.name} · ${r.status === 'paused' ? 'Đang dừng khẩn cấp' : 'Chưa kết nối'}`, href: '#/admin/agent' })),
    ...db.agents.filter(a => a.capDay > 0 && a.spentToday >= a.capDay * 0.8).map(a => ({ id: `agent-${a.id}`, text: `${a.name} · Đã dùng ${Math.round(a.spentToday / a.capDay * 100)}% trần chi phí ngày`, href: '#/admin/agent' })),
    ...db.offers.filter(o => o.status === 'delivered').map(o => ({ id: `offer-${o.id}`, text: `${o.id} · Đối tác đã giao, cần QC`, href: `#/admin/viec/doi-tac/viec/${o.id}` })),
    ...db.providers.filter(p => p.status === 'pending').map(p => ({ id: `partner-${p.id}`, text: `${p.name} · Hồ sơ đối tác chờ duyệt`, href: '#/admin/viec/doi-tac' })),
  ]
  return <Page max={1440}>
    <PageHead title="Tổng quan studio" sub="Số liệu từ đơn hàng và thanh toán · giờ Việt Nam" end={<Btn disabled={refreshing} onClick={async () => { setRefreshing(true); setError(''); try { await syncApp(); setRevision(v => v + 1) } catch { setError('Không tải được dữ liệu. Vui lòng thử lại.') } finally { setRefreshing(false) } }}>Làm mới</Btn>} />
    {error && <p role="alert" className="text-sm text-warn">{error}</p>}
    <StatRow items={[
      { label: 'Doanh thu hôm nay', value: vnd(today) },
      { label: 'Việc đang chạy', value: running.length },
      { label: 'Chờ duyệt', value: live.filter(o => o.job === 'pending_approval').length },
      { label: 'Biên lãi ước tính', value: sales ? `${Math.round((sales - cost) / sales * 100)}%` : '—', hint: 'Theo chi phí model ước tính' },
    ]} />
    <PendingWork key={revision} compact />
    <Section title="Việc theo trạng thái"><div className="flex gap-2 overflow-x-auto pb-1">{stages.map(stage => <a key={stage} href={`#/admin/viec/bang-viec?stage=${stage}`} className="inline-flex shrink-0 whitespace-nowrap items-center gap-2 min-h-11 border border-line rounded-full px-3 text-sm">{JOB_STAGE_LABELS[stage]}<span className="tabular-nums">{live.filter(o => o.job === stage).length}</span></a>)}</div></Section>
    {alerts.length > 0 && <Box title="Cảnh báo" count={alerts.length}><ul>{alerts.map(item => <li key={item.id}><a className="flex flex-wrap gap-2 px-4 py-3 text-sm min-h-11" href={item.href}>{item.text}</a></li>)}</ul></Box>}
    <Box title="Đơn gần đây">{!db.orders.length ? <Empty text="Chưa có đơn hàng." cta={<a className="text-accent min-h-11 inline-flex items-center" href="#/admin/viec">Mở Sản xuất</a>} /> : <ul>{db.orders.slice().sort((a, b) => b.createdAt - a.createdAt).slice(0, 5).map(o => <li key={o.code} className="border-t border-line first:border-0"><a href={`#/admin/viec/${o.code}`} className="flex items-center gap-3 px-4 py-3 min-h-11 text-sm"><div className="flex-1 min-w-0"><p>{findService(o.service)?.name ?? o.service} · {o.brand}</p><p className="text-xs text-ink-3">{o.code} · {when(o.createdAt)}</p></div><span>{o.status === 'awaiting_deposit' ? 'Chờ cọc' : JOB_STAGE_LABELS[o.job]}</span><span>{vnd(o.price.total)}</span></a></li>)}</ul>}</Box>
  </Page>
}
