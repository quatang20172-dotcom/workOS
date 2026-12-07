import { useEffect, useMemo, useState } from 'react'
import { getQualityScorecard } from '@/workos/actions/insights'
import { SCORE_PERIODS, qualityScorecard, sortScoreRows, usdText, vndFromUsd, type ScorePeriod, type ScoreRow, type ScoreSortKey, type ScoredOrder, type ScorecardFacts } from '@/workos/lib/quality-scorecard'
import { spanLabel } from '../../lib/work-card'
import { jobHref } from '../../lib/job-detail'
import { AsyncState, Btn, DataTable, EmptyState, Page, PageHead, StatRow, StatusBadge, Tabs, type DataColumn } from '../../ui'

type View = 'agents' | 'people'
const dur = (ms: number | null) => ms === null ? '—' : spanLabel(ms)
const pct = (n: number | null) => n === null ? '—' : `${n}%`
const rounds = (n: number | null) => n === null ? '—' : n.toLocaleString('vi-VN', { maximumFractionDigits: 1 })
const passTone = (n: number | null, orders: number) => n === null || orders < 3 ? 'neutral' as const : n >= 70 ? 'ok' as const : n >= 50 ? 'warn' as const : 'danger' as const

/**
 * Chất lượng: first-pass approval, review rounds, time per stage and AI cost per approved deliverable,
 * per AI assistant or per specialist. Computed from orders, review rounds and the AI spend ledger.
 */
export default function QualityScorecard({ focus = 'agents', switchable = true }: { focus?: View; switchable?: boolean }) {
  const [facts, setFacts] = useState<ScorecardFacts | null>(null)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  const [view, setView] = useState<View>(focus)
  const [period, setPeriod] = useState<ScorePeriod>(30)
  const [sort, setSort] = useState<{ key: ScoreSortKey; dir: 'asc' | 'desc' }>({ key: 'orders', dir: 'desc' })
  const [open, setOpen] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    setError('')
    getQualityScorecard().then(f => { if (alive) setFacts(f) }).catch(e => { if (alive) setError(e instanceof Error ? e.message : 'Không tải được số liệu chất lượng.') })
    return () => { alive = false }
  }, [attempt])
  useEffect(() => { if (open) document.getElementById('quality-drill')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }) }, [open])
  const card = useMemo(() => facts ? qualityScorecard(facts, period) : null, [facts, period])
  const rate = card?.usdVndRate ?? 0
  const rows = card ? sortScoreRows(view === 'agents' ? card.agents : card.people, sort.key, sort.dir) : []
  const selected = rows.find(r => r.id === open) ?? null
  const onSort = (key: string) => setSort(s => s.key === key ? { key: s.key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key: key as ScoreSortKey, dir: key === 'name' ? 'asc' : 'desc' })
  const who = view === 'agents' ? 'Trợ lý AI' : 'Chuyên viên'
  const columns: DataColumn<ScoreRow>[] = [
    { key: 'name', header: who, sortable: true, minWidth: 170, mobile: 'title', render: r => r.orders ? <button type="button" aria-expanded={open === r.id} aria-label={`Xem đơn của ${r.name}`} onClick={() => setOpen(open === r.id ? null : r.id)} className="text-left font-medium text-accent hover:underline underline-offset-4">{r.name} <span aria-hidden="true" className="text-2xs">{open === r.id ? '▴' : '▾'}</span></button> : <span className="font-medium">{r.name}</span>, secondary: r => r.kind === 'agent' ? `${r.runs} lượt chạy${r.failedRuns ? ` · ${r.failedRuns} lỗi` : ''}` : r.qcRejections ? `${r.qcRejections} lần QC trả lại` : null },
    { key: 'orders', header: 'Đơn', sortable: true, align: 'end', nowrap: true, minWidth: 80, className: 'tabular-nums', render: r => r.orders, secondary: r => `${r.approved} đã duyệt` },
    { key: 'firstPassRate', header: 'Duyệt lần đầu', sortable: true, align: 'end', nowrap: true, minWidth: 116, render: r => <StatusBadge tone={passTone(r.firstPassRate, r.orders)}>{pct(r.firstPassRate)}</StatusBadge> },
    { key: 'avgRoundsToApproval', header: 'Vòng đến duyệt', sortable: true, align: 'end', nowrap: true, minWidth: 116, className: 'tabular-nums', render: r => rounds(r.avgRoundsToApproval) },
    { key: 'production', header: 'Sản xuất TB', sortable: true, align: 'end', nowrap: true, minWidth: 116, mobile: 'hide', className: 'tabular-nums', render: r => dur(r.avgStage.production) },
    { key: 'qc', header: 'Kiểm tra TB', sortable: true, align: 'end', nowrap: true, minWidth: 120, className: 'tabular-nums', render: r => dur(r.avgStage.qc) },
    { key: 'client', header: 'Khách duyệt TB', sortable: true, align: 'end', nowrap: true, minWidth: 124, className: 'tabular-nums', render: r => dur(r.avgStage.client) },
    { key: 'costUsd', header: 'Chi phí AI', sortable: true, align: 'end', nowrap: true, minWidth: 110, className: 'tabular-nums', render: r => usdText(r.costUsd), secondary: r => vndFromUsd(r.costUsd, rate) },
    { key: 'costPerApprovedUsd', header: 'AI / bản duyệt', sortable: true, align: 'end', nowrap: true, minWidth: 120, className: 'tabular-nums', render: r => usdText(r.costPerApprovedUsd), secondary: r => vndFromUsd(r.costPerApprovedUsd, rate) },
  ]
  const t = card?.total
  return <Page max={1440}>
    <PageHead title="Chất lượng" sub="Duyệt lần đầu, số vòng duyệt, thời gian từng bước và chi phí AI trên mỗi bản được duyệt — tính từ đơn, vòng duyệt và sổ chi phí AI." end={<Btn onClick={() => { setFacts(null); setAttempt(n => n + 1) }}>Làm mới</Btn>} />
    <div className="flex flex-wrap items-center gap-2">
      {switchable && <Tabs variant="segmented" label="Xem theo" value={view} onChange={v => { setView(v); setOpen(null) }} items={[{ id: 'agents', label: 'Theo trợ lý AI' }, { id: 'people', label: 'Theo chuyên viên' }]} />}
      <select aria-label="Sắp xếp theo" className="md:hidden min-h-11 rounded-r border border-line bg-white px-3 text-ui" value={`${sort.key}:${sort.dir}`} onChange={e => { const [key, dir] = e.target.value.split(':'); setSort({ key: key as ScoreSortKey, dir: dir as 'asc' | 'desc' }) }}>
        <option value="orders:desc">Nhiều đơn nhất</option><option value="firstPassRate:desc">Duyệt lần đầu cao nhất</option><option value="firstPassRate:asc">Duyệt lần đầu thấp nhất</option>
        <option value="avgRoundsToApproval:desc">Nhiều vòng nhất</option><option value="costPerApprovedUsd:desc">Chi phí AI / bản duyệt cao nhất</option><option value="name:asc">Tên A–Z</option>
      </select>
      <Tabs variant="segmented" label="Kỳ" value={String(period)} onChange={v => { setPeriod(Number(v) as ScorePeriod); setOpen(null) }} items={SCORE_PERIODS.map(p => ({ id: String(p.id), label: p.label }))} />
    </div>
    <AsyncState loading={!facts && !error} error={error || undefined} onRetry={() => setAttempt(n => n + 1)} loadingLabel="Đang tính số liệu chất lượng…">
      {card && t && <>
        <StatRow items={[
          { label: 'Duyệt lần đầu', value: pct(t.firstPassRate), hint: `${t.approved}/${t.orders} đơn đã được khách duyệt trong kỳ` },
          { label: 'Vòng đến khi duyệt', value: rounds(t.avgRoundsToApproval), hint: 'trung bình số bản gửi khách' },
          { label: 'Khách duyệt TB', value: dur(t.avgStage.client), hint: `kiểm tra nội bộ TB ${dur(t.avgStage.qc)}` },
          { label: 'Chi phí AI / bản duyệt', value: usdText(t.costPerApprovedUsd), hint: `${vndFromUsd(t.costPerApprovedUsd, rate)} · tổng ${usdText(t.costUsd)}` },
        ]} />
        <DataTable label={`Chất lượng theo ${who.toLocaleLowerCase('vi')}`} columns={columns} rows={rows} rowKey={r => r.id}
          sort={{ key: sort.key, dir: sort.dir, onSort }} rowClass={r => r.id === open ? 'bg-accent-soft/40' : undefined}
          empty={<EmptyState title={view === 'agents' ? 'Chưa có lượt chạy trợ lý AI trong kỳ này.' : 'Chưa có đơn có người phụ trách trong kỳ này.'} hint="Số liệu xuất hiện khi đơn có vòng duyệt và (với trợ lý AI) có lượt chạy gắn với đơn. Bạn thử chọn kỳ dài hơn." />} />
        {selected && <Drill row={selected} rate={rate} onClose={() => setOpen(null)} />}
        <p className="text-xs text-ink-3">Duyệt lần đầu: bản đầu tiên gửi khách được chấp nhận và không bị kiểm tra nội bộ trả lại. Chi phí AI lấy từ sổ chi phí (USD thực tế do nhà cung cấp báo), quy đổi theo tỷ giá tham khảo {rate ? `${rate.toLocaleString('vi-VN')} ₫/USD` : 'chưa đặt'}; lượt chưa rõ chi phí không được tính. Đơn tính vào kỳ theo ngày được duyệt (hoặc lần cập nhật gần nhất nếu chưa duyệt).</p>
      </>}
    </AsyncState>
  </Page>
}

function Drill({ row, rate, onClose }: { row: ScoreRow; rate: number; onClose: () => void }) {
  const columns: DataColumn<ScoredOrder>[] = [
    { key: 'code', header: 'Mã đơn', minWidth: 140, mobile: 'title', render: i => <a href={jobHref(i.code, 'duyet')} className="font-mono text-accent hover:underline">{i.code}</a>, secondary: i => [i.brand, i.serviceName].filter(Boolean).join(' · ') || null },
    { key: 'first', header: 'Lần đầu', minWidth: 104, render: i => i.firstPass === null ? <StatusBadge tone="neutral">Chưa có kết quả</StatusBadge> : i.firstPass ? <StatusBadge tone="ok">Đạt</StatusBadge> : <StatusBadge tone="warn">Phải sửa</StatusBadge> },
    { key: 'rounds', header: 'Vòng khách', align: 'end', nowrap: true, minWidth: 96, className: 'tabular-nums', render: i => i.clientRounds, secondary: i => i.qcRejections ? `QC trả ${i.qcRejections}` : null },
    { key: 'production', header: 'Sản xuất', align: 'end', nowrap: true, minWidth: 104, className: 'tabular-nums', render: i => dur(i.production) },
    { key: 'qc', header: 'Kiểm tra', align: 'end', nowrap: true, minWidth: 104, className: 'tabular-nums', render: i => dur(i.qc) },
    { key: 'client', header: 'Khách duyệt', align: 'end', nowrap: true, minWidth: 104, className: 'tabular-nums', render: i => dur(i.client) },
    { key: 'cost', header: 'Chi phí AI', align: 'end', nowrap: true, minWidth: 104, className: 'tabular-nums', render: i => usdText(i.costUsd || null), secondary: i => i.costUsd ? vndFromUsd(i.costUsd, rate) : null },
  ]
  return <section id="quality-drill" aria-label={`Đơn của ${row.name}`} className="grid gap-3 scroll-mt-20">
    <header className="flex items-center gap-3"><h2 className="text-sm font-medium">Đơn của {row.name} · {row.orders}</h2><Btn size="s" kind="plain" className="ml-auto" onClick={onClose}>Đóng</Btn></header>
    <DataTable label={`Đơn của ${row.name}`} columns={columns} rows={row.items} rowKey={i => i.code} />
  </section>
}
