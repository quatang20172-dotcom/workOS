// Tăng trưởng: customer groups (Nhóm khách), promotions and codes (Chương trình & mã), overview and reports.
// "Gửi ưu đãi" only prepares an editable draft to copy or paste in the chat — nothing here messages customers.
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { archiveSegment, generatePromotionCodes, getGrowthData, savePromotion, saveSegment, setPromotionStatus, type GrowthData } from '@/workos/actions/growth'
import {
  BUYER_LABEL, EMPTY_RULES, GROWTH_PERIODS, PROMO_KIND_LABEL, PROMO_STATE_LABEL, PROMO_STATE_TONE, REDEMPTION_LABEL,
  describeRules, discountLabel, formatViDate, growthReport, monthLabel, offerDraft, promoState, redemptionState, reportCsv, segmentMembers,
  type BuyerKind, type CustomerFacts, type GrowthPeriod, type PromoKind, type PromoState, type Promotion, type Segment, type SegmentRules,
} from '@/workos/lib/growth'
import { HEALTH_LABEL, type HealthLevel } from '@/workos/lib/client-health'
import { navigate } from '../../router'
import {
  ActionMenu, AsyncState, Btn, DataTable, DateInput, EmptyState, Field, FilterChips, Icon, Input, ListToolbar, Modal, Page, PageHead,
  Select, StatRow, StatusBadge, Tabs, Textarea, controlClass, vnd, type DataColumn,
} from '../../ui'

type View = 'overview' | 'programs' | 'segments' | 'reports'
const fold = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase()
const isoFromVi = (vi: string) => { const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(vi); return m ? `${m[3]}-${m[2]}-${m[1]}` : '' }
const viFromIso = (iso: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso); return m ? `${m[3]}/${m[2]}/${m[1]}` : '' }
const pct = (n: number | null) => n === null ? '—' : `${n}%`
const roiText = (n: number | null) => n === null ? '—' : `${n.toLocaleString('vi-VN', { maximumFractionDigits: 2 })}×`
const BASE = '#/admin/tang-truong'

function useGrowth() {
  const [data, setData] = useState<GrowthData | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let alive = true
    setError('')
    getGrowthData().then(d => { if (alive) setData(d) }).catch(e => { if (alive) setError(e instanceof Error ? e.message : 'Không tải được dữ liệu tăng trưởng.') })
    return () => { alive = false }
  }, [attempt])
  return { data, error, reload: () => setAttempt(n => n + 1) }
}

export default function Growth({ view }: { view: View }) {
  const { data, error, reload } = useGrowth()
  return <AsyncState loading={!data && !error} error={error || undefined} onRetry={reload} loadingLabel="Đang tải dữ liệu tăng trưởng…">
    {data && (view === 'overview' ? <Overview data={data} />
      : view === 'programs' ? <Programs data={data} reload={reload} />
      : view === 'segments' ? <Segments data={data} reload={reload} />
      : <Reports data={data} />)}
  </AsyncState>
}

// ── Overview ────────────────────────────────────────────────────────────────
function Overview({ data }: { data: GrowthData }) {
  const r = useMemo(() => growthReport(data, 30), [data])
  const k = r.kpi
  const running = r.programs.filter(p => p.state === 'active')
  const top = r.programs.filter(p => p.redemptions || p.state === 'active').sort((a, b) => b.revenue - a.revenue).slice(0, 5)
  return <Page max={1280}>
    <PageHead title="Tăng trưởng" sub="Ưu đãi, nhóm khách và kết quả 30 ngày gần nhất." end={<><Btn onClick={() => navigate('/admin/tang-truong/nhom-khach?tao=1')}>Tạo nhóm khách</Btn><Btn kind="primary" onClick={() => navigate('/admin/tang-truong/chuong-trinh?tao=1')}><Icon name="plus" size={14} />Tạo chương trình</Btn></>} />
    <StatRow items={[
      { label: 'Lượt dùng mã', value: k.redemptions, hint: `${k.used} đã thành đơn · ${k.pending} đang giữ`, href: `${BASE}/chuong-trinh` },
      { label: 'Tiền đã giảm', value: vnd(k.discount), hint: `doanh thu có ưu đãi ${vnd(k.revenue)}` },
      { label: 'Khách mới', value: k.newCustomers, hint: `${k.newViaPromo} nhờ ưu đãi`, href: `${BASE}/bao-cao` },
      { label: 'Tỷ lệ quay lại', value: pct(k.repeatRate), hint: `${k.repeatCustomers}/${k.activeCustomers} khách có đơn trong kỳ` },
    ]} />
    <div className="grid grid-cols-[minmax(0,1fr)_360px] max-lg:grid-cols-1 gap-5">
      <section className="grid gap-3 content-start min-w-0" aria-label="Chương trình nổi bật">
        <header className="flex items-center gap-2"><h2 className="text-sm font-medium flex-1">Chương trình ({running.length} đang chạy)</h2><a className="text-ui text-accent hover:underline" href={`${BASE}/chuong-trinh`}>Xem tất cả</a></header>
        <DataTable label="Chương trình nổi bật" rows={top} rowKey={p => p.id} columns={[
          { key: 'name', header: 'Chương trình', minWidth: 180, mobile: 'title', render: p => <a className="font-medium text-accent hover:underline" href={`${BASE}/chuong-trinh?xem=${encodeURIComponent(p.id)}`}>{p.name}</a>, secondary: p => PROMO_KIND_LABEL[p.kind] },
          { key: 'state', header: 'Trạng thái', minWidth: 110, render: p => <StatusBadge tone={PROMO_STATE_TONE[p.state]}>{PROMO_STATE_LABEL[p.state]}</StatusBadge> },
          { key: 'used', header: 'Lượt dùng', align: 'end', nowrap: true, minWidth: 90, className: 'tabular-nums', render: p => p.redemptions },
          { key: 'revenue', header: 'Doanh thu', align: 'end', nowrap: true, minWidth: 120, className: 'tabular-nums', render: p => vnd(p.revenue), secondary: p => p.discount ? `giảm ${vnd(p.discount)}` : null },
        ]} empty={<EmptyState title="Chưa có chương trình ưu đãi." hint="Bạn tạo mã ưu đãi cho một nhóm khách hoặc vài khách cụ thể, rồi áp dụng trên báo giá." />} />
      </section>
      <section className="grid gap-3 content-start" aria-label="Nhóm khách">
        <header className="flex items-center gap-2"><h2 className="text-sm font-medium flex-1">Nhóm khách</h2><a className="text-ui text-accent hover:underline" href={`${BASE}/nhom-khach`}>Quản lý</a></header>
        {r.segments.length ? <ul className="grid divide-y divide-line border border-line rounded-r2 bg-white">
          {r.segments.slice(0, 6).map(s => <li key={s.id} className="flex items-center gap-3 px-3 py-2.5 text-ui"><span className="flex-1 min-w-0 truncate">{s.name}</span><span className="tabular-nums text-ink-2">{s.members} khách</span></li>)}
        </ul> : <EmptyState title="Chưa có nhóm khách." hint="Ví dụ: khách “Rủi ro” lâu chưa đặt lại, hoặc khách chi trên 5 triệu." />}
        <p className="text-xs text-ink-3">Số liệu tính theo đơn và báo giá có mã ưu đãi. Chi tiết theo kỳ ở mục Báo cáo.</p>
      </section>
    </div>
  </Page>
}

// ── Programs ────────────────────────────────────────────────────────────────
type PromoFilter = 'all' | PromoState
function Programs({ data, reload }: { data: GrowthData; reload: () => void }) {
  const now = data.generatedAt
  const params = new URLSearchParams(location.hash.split('?')[1] ?? '')
  const [filter, setFilter] = useState<PromoFilter>('all')
  const [q, setQ] = useState('')
  const [editing, setEditing] = useState<Promotion | 'new' | null>(params.get('tao') ? 'new' : null)
  const [open, setOpen] = useState<string | null>(params.get('xem'))
  const [codesFor, setCodesFor] = useState<Promotion | null>(null)
  const [offerFor, setOfferFor] = useState<Promotion | null>(null)
  const [notice, setNotice] = useState('')
  const quotes = useMemo(() => new Map(data.quotes.map(x => [x.id, x])), [data])
  const orderByQuote = useMemo(() => new Map(data.orders.filter(o => o.quote).map(o => [o.quote, o])), [data])
  const usage = (p: Promotion) => data.redemptions.filter(r => r.promotion === p.id && redemptionState(r, quotes, orderByQuote, now) !== 'released').length
  const codeCount = (p: Promotion) => data.codes.filter(c => c.promotion === p.id).length
  const segName = (id: string | null) => data.segments.find(s => s.id === id)?.name ?? 'Nhóm đã xóa'
  const target = (p: Promotion) => p.kind === 'referral' ? `Khách mới được ${data.customers.find(c => c.id === p.referrer)?.name ?? 'khách'} giới thiệu` : p.target === 'all' ? 'Tất cả khách' : p.target === 'segment' ? `Nhóm: ${segName(p.segment)}` : `${p.customers.length} khách cụ thể`
  const rows = data.promotions.slice().sort((a, b) => b.updatedAt - a.updatedAt)
    .filter(p => filter === 'all' || promoState(p, now) === filter)
    .filter(p => !q.trim() || fold(`${p.name} ${p.code} ${data.codes.filter(c => c.promotion === p.id).map(c => c.code).join(' ')}`).includes(fold(q.trim())))
  const count = (f: PromoFilter) => f === 'all' ? data.promotions.length : data.promotions.filter(p => promoState(p, now) === f).length
  const setStatus = async (p: Promotion, status: 'active' | 'paused') => {
    setNotice('')
    const r = await setPromotionStatus(p.id, status)
    setNotice(r.ok ? (status === 'active' ? `Đã chạy “${p.name}”.` : `Đã tạm dừng “${p.name}”.`) : r.error)
    if (r.ok) reload()
  }
  const columns: DataColumn<Promotion>[] = [
    { key: 'name', header: 'Chương trình', minWidth: 200, mobile: 'title', render: p => <button type="button" aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? null : p.id)} className="text-left font-medium text-accent hover:underline underline-offset-4">{p.name}</button>, secondary: p => `${PROMO_KIND_LABEL[p.kind]} · ${p.codeMode === 'shared' ? p.code : `${codeCount(p)} mã riêng`}` },
    { key: 'offer', header: 'Ưu đãi', minWidth: 170, render: p => discountLabel(p), secondary: p => [p.minOrder ? `đơn từ ${vnd(p.minOrder)}` : '', p.stackable ? 'dùng chung được' : ''].filter(Boolean).join(' · ') || null },
    { key: 'target', header: 'Đối tượng', minWidth: 170, render: p => target(p) },
    { key: 'time', header: 'Thời gian', minWidth: 150, nowrap: true, render: p => p.startsAt && p.endsAt ? `${formatViDate(p.startsAt)} – ${formatViDate(p.endsAt)}` : p.endsAt ? `Đến ${formatViDate(p.endsAt)}` : p.startsAt ? `Từ ${formatViDate(p.startsAt)}` : 'Không giới hạn' },
    { key: 'usage', header: 'Lượt dùng', align: 'end', nowrap: true, minWidth: 96, className: 'tabular-nums', render: p => `${usage(p)}${p.totalLimit ? `/${p.totalLimit}` : ''}`, secondary: p => p.perCustomerLimit ? `${p.perCustomerLimit}/khách` : null },
    { key: 'state', header: 'Trạng thái', minWidth: 110, render: p => { const s = promoState(p, now); return <StatusBadge tone={PROMO_STATE_TONE[s]}>{PROMO_STATE_LABEL[s]}</StatusBadge> } },
    { key: 'actions', header: 'Thao tác', align: 'end', minWidth: 64, className: 'w-16', render: p => <ActionMenu label={`Thao tác ${p.name}`} items={[
      { id: 'edit', label: 'Sửa', onSelect: () => setEditing(p) },
      ...(p.status !== 'active' ? [{ id: 'run', label: 'Chạy chương trình', onSelect: () => void setStatus(p, 'active') }] : [{ id: 'pause', label: 'Tạm dừng', onSelect: () => void setStatus(p, 'paused') }]),
      ...(p.codeMode === 'unique' ? [{ id: 'codes', label: 'Tạo mã riêng…', onSelect: () => setCodesFor(p) }] : []),
      { id: 'offer', label: 'Gửi ưu đãi (soạn nháp)…', onSelect: () => setOfferFor(p) },
      { id: 'detail', label: 'Xem lượt dùng', onSelect: () => setOpen(p.id) },
    ]} /> },
  ]
  const selected = data.promotions.find(p => p.id === open) ?? null
  return <Page max={1440}>
    <PageHead title="Chương trình & mã" sub="Mã ưu đãi cho tất cả, một nhóm khách hoặc vài khách cụ thể; ưu đãi đơn đầu và giới thiệu bạn." end={<Btn kind="primary" onClick={() => setEditing('new')}><Icon name="plus" size={14} />Tạo chương trình</Btn>} />
    {notice && <p role="status" className="text-xs text-ok-ink">{notice}</p>}
    <ListToolbar search={<input type="search" value={q} onChange={e => setQ(e.target.value)} aria-label="Tìm chương trình hoặc mã" placeholder="Tìm tên hoặc mã…" className={controlClass} />}
      filters={<FilterChips label="Lọc trạng thái chương trình" value={filter} onChange={setFilter} items={(['all', 'active', 'scheduled', 'draft', 'paused', 'expired'] as PromoFilter[]).map(f => ({ id: f, label: f === 'all' ? 'Tất cả' : PROMO_STATE_LABEL[f], count: count(f) }))} />} />
    <DataTable label="Chương trình ưu đãi" columns={columns} rows={rows} rowKey={p => p.id} rowClass={p => p.id === open ? 'bg-accent-soft/40' : undefined}
      empty={<EmptyState title={data.promotions.length ? 'Không có chương trình khớp bộ lọc.' : 'Chưa có chương trình ưu đãi.'} hint={data.promotions.length ? 'Bạn thử đổi bộ lọc.' : 'Tạo một mã giảm % hoặc số tiền, chọn đối tượng và thời gian, rồi áp dụng trên báo giá của khách.'} />} />
    {selected && <ProgramDetail data={data} promo={selected} onClose={() => setOpen(null)} />}
    <p className="text-xs text-ink-3">Mã chỉ áp dụng trên báo giá đang chờ khách chấp nhận và chưa có thanh toán; số tiền đã thanh toán không bao giờ bị đổi. Lượt dùng trên báo giá hết hạn hoặc bị từ chối được trả lại.</p>
    {editing && <PromotionEditor data={data} promo={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={msg => { setEditing(null); setNotice(msg); reload() }} />}
    {codesFor && <CodesDialog promo={codesFor} onClose={() => setCodesFor(null)} onDone={msg => { setCodesFor(null); setNotice(msg); reload() }} />}
    {offerFor && <OfferDraft data={data} promo={offerFor} onClose={() => setOfferFor(null)} />}
  </Page>
}

function ProgramDetail({ data, promo, onClose }: { data: GrowthData; promo: Promotion; onClose: () => void }) {
  const now = data.generatedAt
  const quotes = new Map(data.quotes.map(x => [x.id, x])), orderByQuote = new Map(data.orders.filter(o => o.quote).map(o => [o.quote, o]))
  const name = (id: string) => data.customers.find(c => c.id === id)?.name ?? 'Khách'
  const rows = data.redemptions.filter(r => r.promotion === promo.id).sort((a, b) => b.at - a.at)
  const codes = data.codes.filter(c => c.promotion === promo.id)
  return <section id="growth-drill" aria-label={`Lượt dùng ${promo.name}`} className="grid gap-3">
    <header className="flex items-center gap-3 flex-wrap"><h2 className="text-sm font-medium">Lượt dùng · {promo.name}</h2>{promo.kind === 'referral' && promo.referrerReward && <span className="text-xs text-ink-3">Thưởng người giới thiệu: {promo.referrerReward} (Studio tự ghi credit)</span>}<Btn size="s" kind="plain" className="ml-auto" onClick={onClose}>Đóng</Btn></header>
    <DataTable label={`Lượt dùng ${promo.name}`} rows={rows} rowKey={r => r.id} columns={[
      { key: 'quote', header: 'Báo giá', minWidth: 150, mobile: 'title', render: r => <a className="font-mono text-accent hover:underline" href={`#/admin/bao-gia/${encodeURIComponent(r.quoteCode)}`}>{r.quoteCode}</a>, secondary: r => r.code },
      { key: 'customer', header: 'Khách', minWidth: 150, render: r => name(r.customer), secondary: r => r.by === 'customer' ? 'khách tự nhập' : 'Studio áp dụng' },
      { key: 'amount', header: 'Giảm', align: 'end', nowrap: true, minWidth: 100, className: 'tabular-nums', render: r => vnd(r.amount), secondary: r => `trên ${vnd(r.gross)}` },
      { key: 'state', header: 'Trạng thái', minWidth: 150, render: r => { const s = redemptionState(r, quotes, orderByQuote, now); return <StatusBadge tone={s === 'used' ? 'ok' : s === 'pending' ? 'info' : 'neutral'}>{REDEMPTION_LABEL[s]}</StatusBadge> } },
      { key: 'at', header: 'Ngày', nowrap: true, minWidth: 104, render: r => formatViDate(r.at) },
    ]} empty={<EmptyState title="Chưa có lượt dùng." hint="Lượt dùng xuất hiện khi Studio hoặc khách áp dụng mã trên báo giá." />} />
    {codes.length > 0 && <details className="border border-line rounded-r2 bg-white p-3 text-ui"><summary className="cursor-pointer font-medium">{codes.length} mã riêng ({codes.filter(c => c.used).length} đã dùng)</summary>
      <ul className="mt-2 grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-1.5">{codes.slice(0, 300).map(c => <li key={c.id} className="flex gap-2 font-mono text-xs"><span className={c.used ? 'line-through text-ink-3' : ''}>{c.code}</span>{c.customer && <span className="font-sans text-ink-3 truncate">{name(c.customer)}</span>}</li>)}</ul>
    </details>}
  </section>
}

type PromoForm = {
  name: string; kind: PromoKind; discountType: 'percent' | 'fixed'; value: string; maxDiscount: string; minOrder: string; services: string[]
  target: 'all' | 'segment' | 'customers'; segment: string; customers: string[]; startsAt: string; endsAt: string
  totalLimit: string; perCustomerLimit: string; codeMode: 'shared' | 'unique'; code: string; stackable: boolean
  status: 'draft' | 'active' | 'paused'; referrer: string; referrerReward: string; note: string
}
const str = (n: number | null | undefined) => n === null || n === undefined ? '' : String(n)
function formOf(p: Promotion | null, segment?: string | null): PromoForm {
  return p ? {
    name: p.name, kind: p.kind, discountType: p.discountType, value: str(p.value), maxDiscount: str(p.maxDiscount), minOrder: p.minOrder ? str(p.minOrder) : '', services: p.services,
    target: p.target, segment: p.segment ?? '', customers: p.customers, startsAt: isoFromVi(formatViDate(p.startsAt)), endsAt: isoFromVi(formatViDate(p.endsAt)),
    totalLimit: str(p.totalLimit), perCustomerLimit: str(p.perCustomerLimit), codeMode: p.codeMode, code: p.code, stackable: p.stackable, status: p.status,
    referrer: p.referrer ?? '', referrerReward: p.referrerReward, note: p.note,
  } : { name: '', kind: 'code', discountType: 'percent', value: '10', maxDiscount: '', minOrder: '', services: [], target: segment ? 'segment' : 'all', segment: segment ?? '', customers: [], startsAt: '', endsAt: '', totalLimit: '', perCustomerLimit: '1', codeMode: 'shared', code: '', stackable: false, status: 'draft', referrer: '', referrerReward: '', note: '' }
}

function PromotionEditor({ data, promo, onClose, onSaved, segment }: { data: GrowthData; promo: Promotion | null; onClose: () => void; onSaved: (msg: string) => void; segment?: string | null }) {
  const [f, setF] = useState<PromoForm>(() => formOf(promo, segment ?? new URLSearchParams(location.hash.split('?')[1] ?? '').get('nhom')))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (patch: Partial<PromoForm>) => { setF(x => ({ ...x, ...patch })); setError('') }
  const segments = data.segments.filter(s => !s.archived)
  const reach = useMemo(() => {
    if (f.kind === 'referral' || f.kind === 'first_order') return data.customers.filter(c => c.orders === 0).length
    if (f.target === 'all') return data.customers.length
    if (f.target === 'customers') return f.customers.length
    const s = segments.find(x => x.id === f.segment)
    return s ? segmentMembers(s, data.customers, data.generatedAt).length : 0
  }, [f, data, segments])
  const save = async () => {
    setBusy(true); setError('')
    try {
      const r = await savePromotion({ ...f, id: promo?.id, startsAt: viFromIso(f.startsAt), endsAt: viFromIso(f.endsAt) })
      if (!r.ok) { setError(r.error); return }
      onSaved(promo ? `Đã lưu “${f.name}”.` : `Đã tạo “${f.name}”${f.codeMode === 'unique' ? '. Bạn tạo mã riêng trong menu Thao tác' : ''}.`)
    } catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được.') } finally { setBusy(false) }
  }
  const two = 'grid grid-cols-2 max-sm:grid-cols-1 gap-3'
  return <Modal title={promo ? `Sửa · ${promo.name}` : 'Tạo chương trình ưu đãi'} onClose={() => { if (!busy) onClose() }} wide>
    <div className="flex flex-col gap-4 [&>*]:shrink-0 max-h-[52vh] overflow-y-auto pr-1 -mr-1">
      <Field label="Tên chương trình" required><Input value={f.name} maxLength={120} onChange={e => set({ name: e.target.value })} placeholder="VD: Tri ân khách quay lại tháng 12" /></Field>
      <fieldset className="grid gap-1.5"><legend className="text-xs text-ink-3 mb-1">Loại</legend>
        <Tabs variant="segmented" label="Loại chương trình" value={f.kind} onChange={kind => set({ kind, ...(kind === 'referral' ? { codeMode: 'shared', target: 'all' } : {}), ...(kind !== 'code' ? { perCustomerLimit: '1' } : {}) })} items={(['code', 'first_order', 'referral'] as PromoKind[]).map(k => ({ id: k, label: PROMO_KIND_LABEL[k] }))} />
        <p className="text-xs text-ink-3">{f.kind === 'first_order' ? 'Chỉ khách chưa có đơn nào dùng được, mỗi khách 1 lần.' : f.kind === 'referral' ? 'Mã của một khách giới thiệu; bạn của họ (chưa có đơn) dùng cho đơn đầu. Thưởng cho người giới thiệu do Studio tự ghi credit.' : 'Mã dùng chung hoặc mã riêng cho từng khách.'}</p>
      </fieldset>
      <div className={two}>
        <Field label="Kiểu giảm"><Select value={f.discountType} onChange={e => set({ discountType: e.target.value as PromoForm['discountType'] })}><option value="percent">Giảm theo %</option><option value="fixed">Giảm số tiền (VND)</option></Select></Field>
        <Field label={f.discountType === 'percent' ? 'Mức giảm (%)' : 'Số tiền giảm (VND)'} required><Input inputMode="numeric" value={f.value} onChange={e => set({ value: e.target.value.replace(/[^\d.]/g, '') })} /></Field>
        {f.discountType === 'percent' && <Field label="Giảm tối đa (VND)" hint="Bỏ trống nếu không giới hạn"><Input inputMode="numeric" value={f.maxDiscount} onChange={e => set({ maxDiscount: e.target.value.replace(/\D/g, '') })} /></Field>}
        <Field label="Đơn tối thiểu (VND)" hint="Tính trên tổng báo giá trước giảm"><Input inputMode="numeric" value={f.minOrder} onChange={e => set({ minOrder: e.target.value.replace(/\D/g, '') })} /></Field>
      </div>
      <Field label="Dịch vụ / gói áp dụng" hint="Không chọn = mọi dịch vụ">
        <div role="group" className="flex flex-wrap gap-1.5">{data.services.map(s => { const on = f.services.includes(s.code); return <button key={s.code} type="button" aria-pressed={on} onClick={() => set({ services: on ? f.services.filter(x => x !== s.code) : [...f.services, s.code] })} className={`min-h-9 px-2.5 rounded-full border text-xs ${on ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-white text-ink-2'}`}>{s.name}</button> })}</div>
      </Field>
      {f.kind === 'referral' ? <div className={two}>
        <Field label="Khách giới thiệu" required><Select value={f.referrer} onChange={e => set({ referrer: e.target.value })}><option value="">Chọn khách…</option>{data.customers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
        <Field label="Thưởng cho người giới thiệu" hint="Ghi chú; Studio tự cộng credit khi đơn của bạn họ hoàn tất"><Input value={f.referrerReward} maxLength={200} onChange={e => set({ referrerReward: e.target.value })} placeholder="VD: 200.000đ credit" /></Field>
      </div> : f.kind === 'code' && <fieldset className="grid gap-2"><legend className="text-xs text-ink-3 mb-1">Đối tượng</legend>
        <Tabs variant="segmented" label="Đối tượng áp dụng" value={f.target} onChange={target => set({ target })} items={[{ id: 'all', label: 'Tất cả khách' }, { id: 'segment', label: 'Nhóm khách' }, { id: 'customers', label: 'Khách cụ thể' }]} />
        {f.target === 'segment' && <Field label="Nhóm khách"><Select value={f.segment} onChange={e => set({ segment: e.target.value })}><option value="">Chọn nhóm…</option>{segments.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</Select></Field>}
        {f.target === 'customers' && <CustomerPicker customers={data.customers} value={f.customers} onChange={customers => set({ customers })} />}
      </fieldset>}
      <div className={two}>
        <Field label="Bắt đầu" hint="Bỏ trống = ngay khi chạy"><DateInput value={f.startsAt} onChange={e => set({ startsAt: e.target.value })} max={f.endsAt || undefined} /></Field>
        <Field label="Kết thúc (hết ngày, giờ Việt Nam)" hint="Bỏ trống = không hết hạn"><DateInput value={f.endsAt} onChange={e => set({ endsAt: e.target.value })} min={f.startsAt || undefined} /></Field>
        <Field label="Tổng lượt dùng" hint="Bỏ trống = không giới hạn"><Input inputMode="numeric" value={f.totalLimit} onChange={e => set({ totalLimit: e.target.value.replace(/\D/g, '') })} /></Field>
        <Field label="Lượt dùng mỗi khách" hint={f.kind !== 'code' ? 'Cố định 1 lượt' : 'Bỏ trống = không giới hạn'}><Input inputMode="numeric" disabled={f.kind !== 'code'} value={f.kind !== 'code' ? '1' : f.perCustomerLimit} onChange={e => set({ perCustomerLimit: e.target.value.replace(/\D/g, '') })} /></Field>
      </div>
      {f.kind !== 'referral' && <Tabs variant="segmented" label="Cách phát mã" value={f.codeMode} onChange={codeMode => set({ codeMode })} items={[{ id: 'shared', label: 'Một mã dùng chung' }, { id: 'unique', label: 'Mã riêng hàng loạt' }]} />}
      {f.codeMode === 'shared' ? <Field label="Mã" required hint="3–32 ký tự: chữ in hoa, số, dấu gạch ngang"><Input value={f.code} maxLength={32} onChange={e => set({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, '') })} placeholder="VD: TRIAN12" className="font-mono" /></Field>
        : <p className="text-xs text-ink-3">Sau khi lưu, bạn tạo mã riêng (mỗi mã dùng 1 lần) trong menu Thao tác — theo số lượng hoặc một mã cho mỗi khách trong đối tượng.</p>}
      <label className="flex gap-2.5 items-start text-ui cursor-pointer"><input type="checkbox" className="mt-1 size-4 accent-accent" checked={f.stackable} onChange={e => set({ stackable: e.target.checked })} /><span>Cho phép dùng chung với ưu đãi khác <span className="block text-xs text-ink-3">Chỉ cộng dồn khi mọi ưu đãi trên báo giá đều cho phép.</span></span></label>
      <Field label="Ghi chú nội bộ"><Textarea rows={2} maxLength={500} value={f.note} onChange={e => set({ note: e.target.value })} /></Field>
      <Field label="Trạng thái khi lưu"><Select value={f.status} onChange={e => set({ status: e.target.value as PromoForm['status'] })}><option value="draft">Nháp</option><option value="active">Chạy ngay</option><option value="paused">Tạm dừng</option></Select></Field>
    </div>
    <p className="text-xs text-ink-2" role="status">Hiện có <b className="tabular-nums">{reach}</b> khách đủ điều kiện.</p>
    {error && <p role="alert" className="text-xs text-warn">{error}</p>}
    <div className="flex gap-2 justify-end"><Btn disabled={busy} onClick={onClose}>Hủy</Btn><Btn kind="primary" disabled={busy || !f.name.trim()} onClick={() => void save()}>{busy ? 'Đang lưu…' : 'Lưu chương trình'}</Btn></div>
  </Modal>
}

function CustomerPicker({ customers, value, onChange }: { customers: CustomerFacts[]; value: string[]; onChange: (v: string[]) => void }) {
  const [q, setQ] = useState('')
  const list = customers.filter(c => !q.trim() || fold(`${c.name} ${c.email}`).includes(fold(q.trim()))).slice(0, 200)
  return <div className="grid gap-2">
    <input type="search" aria-label="Tìm khách" value={q} onChange={e => setQ(e.target.value)} placeholder={`Tìm trong ${customers.length} khách…`} className={controlClass} />
    <ul className="max-h-48 overflow-y-auto border border-line rounded-r divide-y divide-line bg-white">
      {list.map(c => { const on = value.includes(c.id); return <li key={c.id}><label className="flex items-center gap-2.5 px-3 min-h-11 text-ui cursor-pointer hover:bg-soft"><input type="checkbox" className="size-4 accent-accent" checked={on} onChange={() => onChange(on ? value.filter(x => x !== c.id) : [...value, c.id])} /><span className="flex-1 min-w-0 truncate">{c.name}</span><span className="text-xs text-ink-3 tabular-nums">{c.orders} đơn</span></label></li> })}
      {!list.length && <li className="px-3 py-2 text-xs text-ink-3">Không có khách khớp.</li>}
    </ul>
    <p className="text-xs text-ink-3">Đã chọn {value.length} khách.</p>
  </div>
}

function CodesDialog({ promo, onClose, onDone }: { promo: Promotion; onClose: () => void; onDone: (msg: string) => void }) {
  const [mode, setMode] = useState<'count' | 'perCustomer'>(promo.target === 'all' ? 'count' : 'perCustomer')
  const [count, setCount] = useState('50')
  const [prefix, setPrefix] = useState(promo.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toUpperCase())
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async () => {
    setBusy(true); setError('')
    const r = await generatePromotionCodes(promo.id, mode === 'count' ? { count: Number(count), prefix } : { perCustomer: true, prefix }).catch(e => ({ ok: false as const, error: e instanceof Error ? e.message : 'Không tạo được mã.' }))
    setBusy(false)
    if (!r.ok) setError(r.error); else onDone(`Đã tạo ${r.added} mã riêng cho “${promo.name}”.`)
  }
  return <Modal title={`Tạo mã riêng · ${promo.name}`} onClose={() => { if (!busy) onClose() }}>
    <Tabs variant="segmented" label="Cách tạo mã" value={mode} onChange={setMode} items={[{ id: 'perCustomer', label: 'Mỗi khách một mã' }, { id: 'count', label: 'Theo số lượng' }]} />
    <p className="text-xs text-ink-3">{mode === 'perCustomer' ? 'Mỗi khách trong đối tượng áp dụng nhận một mã chỉ họ dùng được. Khách đã có mã được bỏ qua.' : 'Mã chưa gắn khách; ai trong đối tượng có mã đều dùng được, mỗi mã 1 lần.'}</p>
    <div className="grid grid-cols-2 max-sm:grid-cols-1 gap-3">
      <Field label="Tiền tố"><Input value={prefix} maxLength={12} onChange={e => setPrefix(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} className="font-mono" /></Field>
      {mode === 'count' && <Field label="Số mã (1–500)"><Input inputMode="numeric" value={count} onChange={e => setCount(e.target.value.replace(/\D/g, ''))} /></Field>}
    </div>
    {error && <p role="alert" className="text-xs text-warn">{error}</p>}
    <div className="flex gap-2 justify-end"><Btn disabled={busy} onClick={onClose}>Hủy</Btn><Btn kind="primary" disabled={busy} onClick={() => void run()}>{busy ? 'Đang tạo…' : 'Tạo mã'}</Btn></div>
  </Modal>
}

/** Editable draft only: copy it, or open the chat with that customer and paste. Never sends anything. */
function OfferDraft({ data, promo, onClose }: { data: GrowthData; promo: Promotion; onClose: () => void }) {
  const now = data.generatedAt
  const eligible = useMemo(() => {
    if (promo.kind === 'referral') return data.customers.filter(c => c.id === promo.referrer)
    if (promo.codeMode === 'unique') { const owners = new Set(data.codes.filter(c => c.promotion === promo.id && c.customer && !c.used).map(c => c.customer)); if (owners.size) return data.customers.filter(c => owners.has(c.id)) }
    if (promo.kind === 'first_order') return data.customers.filter(c => c.orders === 0)
    if (promo.target === 'customers') return data.customers.filter(c => promo.customers.includes(c.id))
    if (promo.target === 'segment') { const s = data.segments.find(x => x.id === promo.segment); return s ? segmentMembers(s, data.customers, now) : [] }
    return data.customers
  }, [data, promo, now])
  const [who, setWho] = useState(eligible[0]?.id ?? '')
  const codeFor = (id: string) => promo.codeMode === 'shared' ? promo.code : data.codes.find(c => c.promotion === promo.id && c.customer === id && !c.used)?.code ?? data.codes.find(c => c.promotion === promo.id && !c.customer && !c.used)?.code
  const build = (id: string) => {
    const c = data.customers.find(x => x.id === id)
    const base = offerDraft(promo, { customerName: c?.name, code: codeFor(id) })
    return promo.kind === 'referral' ? base.replace('Bạn được bạn bè giới thiệu nên Studio tặng', 'Cảm ơn bạn đã đồng hành! Bạn gửi mã này cho bạn bè: họ được tặng') : base
  }
  const [text, setText] = useState(() => who ? build(who) : '')
  const [copied, setCopied] = useState('')
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setCopied('Đã sao chép. Bạn dán vào hội thoại để gửi.') } catch { setCopied('Không sao chép được. Bạn hãy chọn và sao chép thủ công.') }
  }
  return <Modal title={`Gửi ưu đãi · ${promo.name}`} onClose={onClose} wide>
    <p className="text-xs text-ink-3">Bản nháp chưa được gửi. Bạn chọn khách, chỉnh nội dung, rồi sao chép hoặc mở hội thoại để tự gửi.</p>
    {eligible.length ? <Field label={`Khách (${eligible.length} người phù hợp)`}><Select value={who} onChange={e => { setWho(e.target.value); setText(build(e.target.value)); setCopied('') }}>{eligible.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
      : <p role="alert" className="text-xs text-warn">Chưa có khách phù hợp với đối tượng của chương trình.</p>}
    {promo.codeMode === 'unique' && who && !codeFor(who) && <p className="text-xs text-warn">Khách này chưa có mã riêng. Bạn tạo mã trong menu Thao tác.</p>}
    <label className="grid gap-1.5 text-ui"><span className="text-ink-3 text-xs">Nội dung</span>
      <textarea aria-label="Nội dung ưu đãi" rows={7} maxLength={2000} value={text} onChange={e => { setText(e.target.value); setCopied('') }} className="border border-line rounded-r p-2 text-ui outline-none resize-y focus-visible:ring-2 focus-visible:ring-accent" />
    </label>
    <p role="status" className={copied ? 'text-xs text-ok-ink' : 'sr-only'}>{copied}</p>
    <div className="flex gap-2 justify-end flex-wrap">
      <Btn onClick={() => void copy()} disabled={!text.trim()}><Icon name="copy" size={14} />Sao chép</Btn>
      <Btn kind="primary" disabled={!who} onClick={() => { onClose(); navigate(`/admin/hop-thu/hoi-thoai/${encodeURIComponent(who)}`) }}><Icon name="chat" size={14} />Mở hội thoại</Btn>
    </div>
  </Modal>
}

// ── Segments ────────────────────────────────────────────────────────────────
function Segments({ data, reload }: { data: GrowthData; reload: () => void }) {
  const now = data.generatedAt
  const [editing, setEditing] = useState<Segment | 'new' | null>(new URLSearchParams(location.hash.split('?')[1] ?? '').get('tao') ? 'new' : null)
  const [showArchived, setShowArchived] = useState(false)
  const [notice, setNotice] = useState('')
  const rows = data.segments.filter(s => s.archived === showArchived).sort((a, b) => b.updatedAt - a.updatedAt)
  const members = (s: Segment) => segmentMembers(s, data.customers, now).length
  const used = (s: Segment) => data.promotions.filter(p => p.target === 'segment' && p.segment === s.id).length
  const archive = async (s: Segment, archived: boolean) => {
    const r = await archiveSegment(s.id, archived)
    setNotice(r.ok ? (archived ? `Đã lưu trữ “${s.name}”.` : `Đã khôi phục “${s.name}”.`) : r.error)
    if (r.ok) reload()
  }
  const columns: DataColumn<Segment>[] = [
    { key: 'name', header: 'Nhóm khách', minWidth: 190, mobile: 'title', render: s => <button type="button" className="text-left font-medium text-accent hover:underline underline-offset-4" onClick={() => setEditing(s)}>{s.name}</button>, secondary: s => s.description || null },
    { key: 'kind', header: 'Kiểu', minWidth: 120, render: s => s.kind === 'manual' ? 'Danh sách thủ công' : 'Theo điều kiện' },
    { key: 'rules', header: 'Điều kiện', minWidth: 240, render: s => s.kind === 'manual' ? `${s.customers.length} khách được chọn` : describeRules(s.rules).join(' · ') },
    { key: 'members', header: 'Số khách', align: 'end', nowrap: true, minWidth: 90, className: 'tabular-nums', render: s => members(s), secondary: s => used(s) ? `${used(s)} chương trình` : null },
    { key: 'actions', header: 'Thao tác', align: 'end', minWidth: 64, className: 'w-16', render: s => <ActionMenu label={`Thao tác ${s.name}`} items={[
      { id: 'edit', label: 'Sửa', onSelect: () => setEditing(s) },
      ...(!s.archived ? [{ id: 'promo', label: 'Tạo chương trình cho nhóm', href: `${BASE}/chuong-trinh?tao=1&nhom=${encodeURIComponent(s.id)}` }] : []),
      s.archived ? { id: 'restore', label: 'Khôi phục', onSelect: () => void archive(s, false) } : { id: 'archive', label: 'Lưu trữ', onSelect: () => void archive(s, true) },
    ]} /> },
  ]
  return <Page max={1280}>
    <PageHead title="Nhóm khách" sub="Gom khách theo nhãn, gói, sức khỏe, chi tiêu, lần đặt gần nhất — hoặc chọn tay — để nhắm ưu đãi." end={<Btn kind="primary" onClick={() => setEditing('new')}><Icon name="plus" size={14} />Tạo nhóm</Btn>} />
    {notice && <p role="status" className="text-xs text-ok-ink">{notice}</p>}
    <FilterChips label="Hiển thị nhóm" value={showArchived ? 'archived' : 'active'} onChange={v => setShowArchived(v === 'archived')} items={[{ id: 'active', label: 'Đang dùng', count: data.segments.filter(s => !s.archived).length }, { id: 'archived', label: 'Đã lưu trữ', count: data.segments.filter(s => s.archived).length }]} />
    <DataTable label="Nhóm khách" columns={columns} rows={rows} rowKey={s => s.id}
      empty={<EmptyState title={showArchived ? 'Không có nhóm đã lưu trữ.' : 'Chưa có nhóm khách.'} hint="Ví dụ: “Khách Rủi ro chưa đặt 60 ngày”, “Chi trên 5 triệu”, “Khách mới mua 1 lần”." />} />
    {editing && <SegmentEditor data={data} segment={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={msg => { setEditing(null); setNotice(msg); reload() }} />}
  </Page>
}

type SegForm = { name: string; description: string; kind: 'rules' | 'manual'; rules: { tags: string[]; plans: string[]; services: string[]; health: HealthLevel[]; minSpend: string; maxSpend: string; lastOrderWithinDays: string; lastOrderOlderThanDays: string; buyer: BuyerKind }; customers: string[] }
const toRules = (r: SegForm['rules']): SegmentRules => {
  const n = (v: string) => v.trim() === '' ? null : Number(v)
  return { ...r, minSpend: n(r.minSpend), maxSpend: n(r.maxSpend), lastOrderWithinDays: n(r.lastOrderWithinDays), lastOrderOlderThanDays: n(r.lastOrderOlderThanDays) }
}
function SegmentEditor({ data, segment, onClose, onSaved }: { data: GrowthData; segment: Segment | null; onClose: () => void; onSaved: (msg: string) => void }) {
  const r0 = segment?.rules ?? EMPTY_RULES
  const [f, setF] = useState<SegForm>({ name: segment?.name ?? '', description: segment?.description ?? '', kind: segment?.kind ?? 'rules', customers: segment?.customers ?? [], rules: { ...r0, minSpend: str(r0.minSpend), maxSpend: str(r0.maxSpend), lastOrderWithinDays: str(r0.lastOrderWithinDays), lastOrderOlderThanDays: str(r0.lastOrderOlderThanDays) } })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const setR = (patch: Partial<SegForm['rules']>) => { setF(x => ({ ...x, rules: { ...x.rules, ...patch } })); setError('') }
  const preview = useMemo(() => segmentMembers({ kind: f.kind, rules: toRules(f.rules), customers: f.customers }, data.customers, data.generatedAt), [f, data])
  const toggle = <T extends string>(list: T[], v: T) => list.includes(v) ? list.filter(x => x !== v) : [...list, v]
  const chip = (on: boolean, label: ReactNode, onClick: () => void, key: string) => <button key={key} type="button" aria-pressed={on} onClick={onClick} className={`min-h-9 px-2.5 rounded-full border text-xs ${on ? 'border-accent bg-accent-soft text-accent' : 'border-line bg-white text-ink-2'}`}>{label}</button>
  const save = async () => {
    setBusy(true); setError('')
    try {
      const r = await saveSegment({ id: segment?.id, name: f.name, description: f.description, kind: f.kind, rules: toRules(f.rules), customers: f.customers })
      if (!r.ok) { setError(r.error); return }
      onSaved(segment ? `Đã lưu nhóm “${f.name}”.` : `Đã tạo nhóm “${f.name}” (${preview.length} khách).`)
    } catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được.') } finally { setBusy(false) }
  }
  const num = (v: string) => v.replace(/\D/g, '')
  return <Modal title={segment ? `Sửa nhóm · ${segment.name}` : 'Tạo nhóm khách'} onClose={() => { if (!busy) onClose() }} wide>
    <div className="flex flex-col gap-4 [&>*]:shrink-0 max-h-[52vh] overflow-y-auto pr-1 -mr-1">
      <div className="grid grid-cols-2 max-sm:grid-cols-1 gap-3">
        <Field label="Tên nhóm" required><Input value={f.name} maxLength={80} onChange={e => { setF({ ...f, name: e.target.value }); setError('') }} placeholder="VD: Khách quay lại chi trên 5 triệu" /></Field>
        <Field label="Mô tả"><Input value={f.description} maxLength={300} onChange={e => setF({ ...f, description: e.target.value })} /></Field>
      </div>
      <Tabs variant="segmented" label="Kiểu nhóm" value={f.kind} onChange={kind => setF({ ...f, kind })} items={[{ id: 'rules', label: 'Theo điều kiện' }, { id: 'manual', label: 'Chọn tay' }]} />
      {f.kind === 'manual' ? <CustomerPicker customers={data.customers} value={f.customers} onChange={customers => setF({ ...f, customers })} /> : <>
        <p className="text-xs text-ink-3">Khách phải thỏa mọi điều kiện đã đặt; trong một điều kiện chỉ cần khớp một lựa chọn.</p>
        <Field label="Sức khỏe khách hàng"><div role="group" className="flex flex-wrap gap-1.5">{(['ok', 'watch', 'risk'] as HealthLevel[]).map(h => chip(f.rules.health.includes(h), HEALTH_LABEL[h], () => setR({ health: toggle(f.rules.health, h) }), h))}</div></Field>
        <Field label="Lịch sử mua"><div role="group" className="flex flex-wrap gap-1.5">{(['any', 'new', 'once', 'returning'] as BuyerKind[]).map(b => chip(f.rules.buyer === b, BUYER_LABEL[b], () => setR({ buyer: b }), b))}</div></Field>
        {data.tags.length > 0 && <Field label="Nhãn khách"><div role="group" className="flex flex-wrap gap-1.5">{data.tags.map(t => chip(f.rules.tags.includes(t), t, () => setR({ tags: toggle(f.rules.tags, t) }), t))}</div></Field>}
        {data.plans.length > 0 && <Field label="Gói tháng đang dùng"><div role="group" className="flex flex-wrap gap-1.5">{data.plans.map(p => chip(f.rules.plans.includes(p.code), p.name, () => setR({ plans: toggle(f.rules.plans, p.code) }), p.code))}</div></Field>}
        <Field label="Đã đặt dịch vụ / gói"><div role="group" className="flex flex-wrap gap-1.5">{data.services.map(s => chip(f.rules.services.includes(s.code), s.name, () => setR({ services: toggle(f.rules.services, s.code) }), s.code))}</div></Field>
        <div className="grid grid-cols-2 max-sm:grid-cols-1 gap-3">
          <Field label="Tổng chi tiêu từ (VND)"><Input inputMode="numeric" value={f.rules.minSpend} onChange={e => setR({ minSpend: num(e.target.value) })} /></Field>
          <Field label="Tổng chi tiêu đến (VND)"><Input inputMode="numeric" value={f.rules.maxSpend} onChange={e => setR({ maxSpend: num(e.target.value) })} /></Field>
          <Field label="Đặt gần nhất trong (ngày)" hint="VD 30 = có đơn trong 30 ngày qua"><Input inputMode="numeric" value={f.rules.lastOrderWithinDays} onChange={e => setR({ lastOrderWithinDays: num(e.target.value) })} /></Field>
          <Field label="Không đặt từ (ngày)" hint="VD 60 = đơn gần nhất cách đây ≥ 60 ngày"><Input inputMode="numeric" value={f.rules.lastOrderOlderThanDays} onChange={e => setR({ lastOrderOlderThanDays: num(e.target.value) })} /></Field>
        </div>
      </>}
    </div>
    <section aria-label="Xem trước nhóm" className="grid gap-1.5 border border-line rounded-r2 bg-side p-3">
        <p role="status" className="text-ui"><b className="tabular-nums">{preview.length}</b> / {data.customers.length} khách thuộc nhóm</p>
        {preview.length > 0 && <p className="text-xs text-ink-2 [overflow-wrap:anywhere]">{preview.slice(0, 8).map(c => c.name).join(', ')}{preview.length > 8 ? ` và ${preview.length - 8} khách khác` : ''}</p>}
      </section>
    {error && <p role="alert" className="text-xs text-warn">{error}</p>}
    <div className="flex gap-2 justify-end"><Btn disabled={busy} onClick={onClose}>Hủy</Btn><Btn kind="primary" disabled={busy || !f.name.trim()} onClick={() => void save()}>{busy ? 'Đang lưu…' : 'Lưu nhóm'}</Btn></div>
  </Modal>
}

// ── Reports ─────────────────────────────────────────────────────────────────
function Reports({ data }: { data: GrowthData }) {
  const [period, setPeriod] = useState<GrowthPeriod>(90)
  const r = useMemo(() => growthReport(data, period), [data, period])
  const k = r.kpi
  const download = () => {
    const blob = new Blob([reportCsv(r)], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `tang-truong-${period || 'tat-ca'}-${formatViDate(Date.now()).split('/').reverse().join('')}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const programCols: DataColumn<(typeof r.programs)[number]>[] = [
    { key: 'name', header: 'Chương trình', minWidth: 190, mobile: 'title', render: p => <a className="font-medium text-accent hover:underline" href={`${BASE}/chuong-trinh?xem=${encodeURIComponent(p.id)}`}>{p.name}</a>, secondary: p => `${PROMO_KIND_LABEL[p.kind]} · ${PROMO_STATE_LABEL[p.state]}` },
    { key: 'redemptions', header: 'Lượt dùng', align: 'end', nowrap: true, minWidth: 90, className: 'tabular-nums', render: p => p.redemptions, secondary: p => p.pending ? `${p.pending} đang giữ` : null },
    { key: 'used', header: 'Thành đơn', align: 'end', nowrap: true, minWidth: 90, className: 'tabular-nums', render: p => p.used },
    { key: 'discount', header: 'Tiền giảm', align: 'end', nowrap: true, minWidth: 110, className: 'tabular-nums', render: p => vnd(p.discount) },
    { key: 'revenue', header: 'Doanh thu', align: 'end', nowrap: true, minWidth: 120, className: 'tabular-nums', render: p => vnd(p.revenue) },
    { key: 'new', header: 'Khách mới', align: 'end', nowrap: true, minWidth: 90, className: 'tabular-nums', render: p => p.newCustomers },
    { key: 'roi', header: 'ROI', align: 'end', nowrap: true, minWidth: 80, className: 'tabular-nums', render: p => p.roi === null ? '—' : <StatusBadge tone={p.roi >= 3 ? 'ok' : p.roi >= 1 ? 'info' : 'warn'}>{roiText(p.roi)}</StatusBadge> },
  ]
  const segCols: DataColumn<(typeof r.segments)[number]>[] = [
    { key: 'name', header: 'Nhóm khách', minWidth: 180, mobile: 'title', render: s => s.name },
    { key: 'members', header: 'Thành viên', align: 'end', nowrap: true, minWidth: 96, className: 'tabular-nums', render: s => s.members },
    { key: 'buyers', header: 'Khách mua', align: 'end', nowrap: true, minWidth: 96, className: 'tabular-nums', render: s => s.buyers, secondary: s => s.members ? `${Math.round(s.buyers / s.members * 100)}% nhóm` : null },
    { key: 'revenue', header: 'Doanh thu', align: 'end', nowrap: true, minWidth: 120, className: 'tabular-nums', render: s => vnd(s.revenue), secondary: s => s.avgOrder ? `TB ${vnd(s.avgOrder)}/đơn` : null },
    { key: 'redemptions', header: 'Lượt dùng mã', align: 'end', nowrap: true, minWidth: 110, className: 'tabular-nums', render: s => s.redemptions },
  ]
  return <Page max={1440}>
    <PageHead title="Báo cáo tăng trưởng" sub="Hiệu quả ưu đãi, khách mới, quay lại và giữ chân theo tháng đơn đầu." end={<Btn onClick={download}><Icon name="file" size={14} />Xuất CSV</Btn>} />
    <Tabs variant="segmented" label="Kỳ báo cáo" value={String(period)} onChange={v => setPeriod(Number(v) as GrowthPeriod)} items={GROWTH_PERIODS.map(p => ({ id: String(p.id), label: p.label }))} />
    <StatRow items={[
      { label: 'Lượt dùng mã', value: k.redemptions, hint: `${k.used} thành đơn · ${k.pending} đang giữ` },
      { label: 'Tiền đã giảm', value: vnd(k.discount), hint: `ROI ${roiText(k.roi)}` },
      { label: 'Doanh thu có ưu đãi', value: vnd(k.revenue), hint: 'đã thu trên đơn dùng mã' },
      { label: 'Khách mới', value: k.newCustomers, hint: `${k.newViaPromo} nhờ ưu đãi · quay lại ${pct(k.repeatRate)}` },
    ]} />
    <section className="grid gap-2" aria-label="Theo chương trình"><h2 className="text-sm font-medium">Theo chương trình</h2>
      <DataTable label="Hiệu quả theo chương trình" columns={programCols} rows={r.programs.filter(p => p.redemptions || p.state === 'active')} rowKey={p => p.id} empty={<EmptyState title="Chưa có lượt dùng mã trong kỳ." hint="Bạn thử chọn kỳ dài hơn." />} />
    </section>
    <section className="grid gap-2" aria-label="Theo nhóm khách"><h2 className="text-sm font-medium">Theo nhóm khách</h2>
      <DataTable label="Hiệu quả theo nhóm khách" columns={segCols} rows={r.segments} rowKey={s => s.id} empty={<EmptyState title="Chưa có nhóm khách." hint="Tạo nhóm ở mục Nhóm khách để so sánh." />} />
    </section>
    <section className="grid gap-2" aria-label="Giữ chân theo tháng đơn đầu"><h2 className="text-sm font-medium">Giữ chân theo tháng đơn đầu</h2>
      {r.cohorts.length ? <div className="overflow-x-auto rounded-r2 border border-line bg-white">
        <table className="w-full min-w-[560px] text-ui border-collapse" aria-label="Tỷ lệ khách đặt lại theo tháng">
          <thead className="bg-side text-xs text-ink-3"><tr><th scope="col" className="text-left font-normal px-3 py-2 whitespace-nowrap">Tháng đơn đầu</th><th scope="col" className="text-right font-normal px-3 py-2 whitespace-nowrap">Khách</th>{Array.from({ length: 6 }, (_, i) => <th key={i} scope="col" className="text-right font-normal px-3 py-2 whitespace-nowrap">{i === 0 ? 'Tháng đầu' : `+${i} tháng`}</th>)}</tr></thead>
          <tbody>{r.cohorts.map(c => <tr key={c.month} className="border-t border-line"><th scope="row" className="text-left font-medium px-3 py-2 whitespace-nowrap">{monthLabel(c.month)}</th><td className="text-right px-3 py-2 tabular-nums">{c.customers}</td>
            {c.retention.map((v, i) => <td key={i} className="text-right px-3 py-2 tabular-nums" style={v === null ? undefined : { background: `color-mix(in srgb, var(--color-accent, #2f6fed) ${Math.round(v * 0.35)}%, white)` }}>{v === null ? '' : `${v}%`}</td>)}</tr>)}</tbody>
        </table>
      </div> : <EmptyState title="Chưa có đơn để tính giữ chân." />}
      <p className="text-xs text-ink-3">Mỗi hàng là nhóm khách có đơn đầu trong tháng đó; ô là tỷ lệ khách có đơn trong tháng tương ứng. Doanh thu có ưu đãi = số đã thu trên đơn tạo từ báo giá có mã. ROI = (doanh thu − tiền giảm) / tiền giảm. Kỳ tính theo ngày áp dụng mã và ngày tạo đơn (giờ Việt Nam).</p>
    </section>
  </Page>
}
