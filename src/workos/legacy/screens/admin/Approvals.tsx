import { useState } from 'react'
import { findService } from '../../lib/catalog'
import { JOB_STAGE_LABELS } from '../../lib/job-machine'
import { needsStudioCheck, qcQueue } from '../../lib/attention'
import { jobTone } from '../../lib/status'
import { navigate } from '../../router'
import { customerName, useStore, type Order } from '../../store'
import { Btn, DataTable, EmptyState, FilterChips, ListToolbar, StatusBadge, controlClass, Page, PageHead, when, type DataColumn } from '../../ui'

type View = 'studio' | 'client'
const waited = (since: number, now: number) => {
  const minutes = Math.max(0, Math.floor((now - since) / 60_000))
  return minutes >= 1440 ? `${Math.floor(minutes / 1440)} ngày` : minutes >= 60 ? `${Math.floor(minutes / 60)} giờ` : `${minutes} phút`
}

/** Kiểm tra chất lượng: one table of work waiting on the studio's check, with the action on each row. */
export default function Approvals({ selected }: { selected?: string }) {
  const { db } = useStore()
  const [search, setSearch] = useState('')
  const [all, setAll] = useState(false)
  const now = Date.now()
  const specialist = db.session.staff === 'specialist'
  const studio = qcQueue(db, all)
  const client = db.orders.filter(o => o.status !== 'canceled' && o.job === 'client_review' && !needsStudioCheck(o) && (!specialist || all || o.reviewer === db.session.member))
  // Open on the queue that has work in it; "Chờ studio" wins whenever it has anything.
  const [view, setView] = useState<View>(() => !studio.length && client.length ? 'client' : 'studio')
  const term = search.trim().toLowerCase()
  const rows = (view === 'studio' ? studio : client)
    .filter(o => !term || `${o.code} ${o.brand} ${customerName(db, o.customer)}`.toLowerCase().includes(term))
    .sort((a, b) => Number(b.code === selected) - Number(a.code === selected) || a.dueAt - b.dueAt)
  const staffName = (id?: string) => id ? db.staff.find(s => s.id === id)?.name ?? 'Nhân sự đã nghỉ' : 'Chưa phân công'
  const stepLabel = (o: Order) => o.reviewRounds?.some(r => r.minorChangesStatus === 'pending_studio') ? { label: 'Khách xin sửa nhỏ', tone: 'warn' as const } : { label: JOB_STAGE_LABELS[o.job], tone: jobTone[o.job] }
  const open = (o: Order) => navigate(`/admin/viec/${encodeURIComponent(o.code)}/duyet`)
  const columns: DataColumn<Order>[] = [
    { key: 'code', header: 'Đơn', minWidth: 140, nowrap: true, className: 'font-mono text-xs', render: o => <a href={`#/admin/viec/${encodeURIComponent(o.code)}/duyet`} className="text-accent hover:underline">{o.code}</a>, secondary: o => <span className="font-sans">v{o.version}</span> },
    { key: 'customer', header: 'Khách · dịch vụ', minWidth: 200, mobile: 'title', render: o => customerName(db, o.customer), secondary: o => [o.brand !== customerName(db, o.customer) ? o.brand : '', findService(o.service)?.name ?? o.service].filter(Boolean).join(' · ') },
    { key: 'step', header: 'Bước', minWidth: 160, render: o => <StatusBadge {...stepLabel(o)} /> },
    { key: 'owner', header: 'Người giữ', minWidth: 140, render: o => view === 'client' ? 'Khách hàng' : staffName(o.reviewer) },
    { key: 'wait', header: 'Đã chờ', minWidth: 90, nowrap: true, render: o => waited(o.lastStep || o.createdAt, now) },
    { key: 'due', header: 'Hạn', minWidth: 140, nowrap: true, render: o => o.dueAt < now ? <span className="text-danger-ink">Quá hạn · {when(o.dueAt)}</span> : when(o.dueAt) },
    { key: 'action', header: 'Thao tác', minWidth: 150, align: 'end', nowrap: true, render: o => <Btn size="s" kind={view === 'studio' ? 'primary' : 'ghost'} className="whitespace-nowrap max-sm:w-full" onClick={() => open(o)}>{view === 'studio' ? 'Kiểm tra' : 'Xem vòng duyệt'}</Btn> },
  ]
  return <Page max={1440}>
    <PageHead title="Kiểm tra chất lượng" sub={`${studio.length} việc chờ studio kiểm tra · ${client.length} việc đang chờ khách duyệt`} />
    <ListToolbar
      search={<input type="search" aria-label="Tìm vòng duyệt" placeholder="Tìm mã đơn, khách hoặc thương hiệu…" value={search} onChange={e => setSearch(e.target.value)} className={controlClass} />}
      filters={<div className="flex flex-wrap items-center gap-2">
        <FilterChips label="Hàng kiểm tra" items={[{ id: 'studio' as const, label: 'Chờ studio', count: studio.length }, { id: 'client' as const, label: 'Đang chờ khách', count: client.length }]} value={view} onChange={setView} />
        {specialist && <label className="flex items-center gap-2 min-h-11 text-ui"><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} />Cả việc giao cho người khác</label>}
      </div>} />
    <DataTable label="Danh sách chờ kiểm tra" rows={rows} rowKey={o => o.code} columns={columns}
      empty={<EmptyState title={term ? 'Không có việc khớp từ khóa.' : view === 'studio' ? 'Không có việc nào chờ kiểm tra chất lượng.' : 'Không có việc nào đang chờ khách duyệt.'} hint={term ? 'Bạn thử từ khóa khác hoặc xóa ô tìm kiếm.' : 'Việc sẽ hiện ở đây khi chuyên viên hoặc trợ lý AI nộp bản nháp, khi bản nháp chờ duyệt nội bộ, hoặc khi khách yêu cầu chỉnh sửa nhỏ cần studio xử lý.'} action={<Btn onClick={() => navigate('/admin/viec/bang-viec')}>Xem bảng việc</Btn>} />} />
  </Page>
}
