import { ReviewThreads } from '../../components/ReviewThreads'
import { useState } from 'react'
import { OrderFileList } from '../../components/OrderDelivery'
import { ReviewRoundPanel, ReviewRoundSummary } from '../../components/ReviewRoundPanel'
import { VersionComparison } from '../../components/VersionComparison'
import { navigate } from '../../router'
import { canStaff, useStore } from '../../store'
import { Btn, EmptyState, ListToolbar, controlClass, Page, PageHead } from '../../ui'

export default function Approvals({ selected }: { selected?: string }) {
  const { db } = useStore()
  const [search, setSearch] = useState('')
  const [all, setAll] = useState(false)
  const mineOnly = db.session.staff === 'specialist' && !all
  const queue = db.orders.filter(o => `${o.code} ${o.brand}`.toLowerCase().includes(search.toLowerCase())).filter(o => o.status !== 'canceled' &&
    (['pending_approval', 'qc_review', 'submitted', 'client_review'].includes(o.job) || o.reviewRounds?.some(r => r.minorChangesStatus === 'pending_studio')) &&
    (!mineOnly || o.reviewer === db.session.member))
  const o = queue.find(x => x.code === selected) ?? queue[0]
  return <Page max={1440}>
    <PageHead title="Kiểm tra chất lượng" sub={`Kiểm tra nội bộ trước khi mở vòng duyệt cho khách · ${queue.length} việc đang chờ`} />
    <ListToolbar search={<input aria-label="Tìm vòng duyệt" placeholder="Tìm đơn hoặc thương hiệu…" value={search} onChange={e => setSearch(e.target.value)} className={controlClass} />} filters={db.session.staff === 'specialist' && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} />Xem cả việc giao cho người khác</label>} />
    {!o ? <EmptyState title={search ? 'Không có việc khớp từ khóa.' : 'Không có việc nào chờ kiểm tra chất lượng.'} hint={search ? 'Bạn thử từ khóa khác hoặc xóa ô tìm kiếm.' : 'Việc sẽ hiện ở đây khi chuyên viên hoặc trợ lý AI nộp bản nháp, khi bản nháp chờ duyệt nội bộ, hoặc khi khách yêu cầu chỉnh sửa nhỏ cần Studio xử lý.'} action={<Btn onClick={() => navigate('/admin/viec/bang-viec')}>Xem bảng việc</Btn>} /> : <div className="grid grid-cols-[280px_minmax(0,1fr)] max-md:grid-cols-1 gap-5">
      <ul aria-label="Danh sách chờ duyệt" className="grid gap-2 content-start max-md:flex max-md:overflow-x-auto no-scrollbar max-md:snap-x">{queue.map(x => <li key={x.code} className="max-md:w-64 max-md:shrink-0 max-md:snap-start"><a href={`#/admin/viec/${encodeURIComponent(x.code)}/duyet`} aria-current={x === o ? 'true' : undefined} className={`block h-full p-3 border border-line rounded-r ${x === o ? 'bg-hover border-ink-3' : 'bg-white'}`}><span className="block text-sm">{x.code} · {x.brand} · v{x.version}</span><ReviewRoundSummary o={x} /></a></li>)}</ul>
      <section key={o.code} className="min-w-0 grid gap-4 content-start"><h2 className="text-sm">{o.brand} · v{o.version}</h2><div><Btn kind="primary" className="max-sm:w-full" onClick={() => navigate(`/admin/viec/${encodeURIComponent(o.code)}/duyet`)}>Mở chi tiết việc để duyệt</Btn></div><ReviewRoundPanel o={o} staff /><OrderFileList o={o} kind="preview" version={o.version} /><VersionComparison code={o.code} version={o.version} /><ReviewThreads o={o} role="owner" readOnly={!canStaff(db, 'work.manage')} /><section><h3 className="text-sm">Brief</h3><p className="text-sm text-ink-2 whitespace-pre-wrap">{o.style}</p></section></section>
    </div>}
  </Page>
}
