import { pipelineCalendar, pipelineCsv, type PipelineMode } from '../../lib/pipeline-view'
import { useEffect, useState } from 'react'
import { getPipeline } from '@/workos/actions/pipeline'
import { commandOrderWorkflow, initializeOrderWorkflow } from '@/workos/actions/workflow'
import { commercialStages, commercialLabels, type PipelineCard, type PipelineView } from '@/workos/lib/pipeline'
import { workflowStatusLabels } from '@/workos/lib/workflow'
import { JOB_STAGE_LABELS } from '../../lib/job-machine'
import { Btn, ConfirmDialog, DateInput, Modal, Page, PageHead, Tabs, vnd } from '../../ui'
import { BoardColumn, JobCard } from '../../components/JobCard'
import { dueBadge, type Badge } from '../../lib/work-card'
import type { StatusTone } from '../../lib/status'

type Command = 'start' | 'advance' | 'reject' | 'retry' | 'sync' | 'initialize'
const commandLabels: Record<Command, string> = { start: 'Bắt đầu', advance: 'Duyệt', reject: 'Yêu cầu sửa', retry: 'Thử lại', sync: 'Đồng bộ AgentRun', initialize: 'Khởi tạo quy trình' }
const control = 'min-h-11 min-w-0 border border-line rounded-r bg-white p-2 text-sm focus-visible:ring-2 focus-visible:ring-accent'
function actions(card: PipelineCard, view: PipelineView): Command[] {
  if (card.blocked) return []
  const run = card.workflow
  if (!run) return card.group === 'workflow:done' ? [] : view.canManage ? ['initialize'] : []
  if (run.kind === 'customer_review') return []
  if (run.status === 'pending' && view.canManage && (run.kind !== 'agent' || view.canRun)) return ['start']
  if (run.status === 'failed' && view.canManage) return ['retry']
  if (run.status === 'running' && run.kind === 'agent' && view.canManage && view.canRun) return ['sync']
  if (run.status === 'waiting_approval' && (run.kind === 'deliver' ? view.canManage : view.canApprove)) return ['advance', ...(view.canApprove ? ['reject' as const] : [])]
  if (run.status === 'running' && run.kind === 'deliver' && view.canManage) return ['advance']
  return []
}
const workflowTone: Record<string, StatusTone> = { pending: 'neutral', running: 'accent', waiting_approval: 'warn', failed: 'danger', done: 'ok', rejected: 'warn' }
const groupLabel = (card: PipelineCard) => card.workflow || card.group === 'workflow:done' ? card.groupLabel : JOB_STAGE_LABELS[card.groupLabel as keyof typeof JOB_STAGE_LABELS] ?? card.groupLabel
export default function Pipeline({ production = false }: { production?: boolean }) {
  const [data, setData] = useState<PipelineView | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(Date.now())
  const storageKey = `workos:pipeline:v2:${production ? 'production' : 'sales'}`
  const [mode, setMode] = useState<PipelineMode>('board')
  const [filters, setFilters] = useState(() => {
    const params = new URLSearchParams(window.location.hash.split('?')[1] ?? '')
    let saved: Record<string, string> = {}
    try { saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}') ?? {} } catch { /* Storage is optional. */ }
    return { search: params.get('q') ?? '', service: params.get('service') ?? (typeof saved.service === 'string' ? saved.service : ''), assignee: params.get('assignee') ?? (typeof saved.assignee === 'string' ? saved.assignee : ''), date: params.get('date') ?? (typeof saved.date === 'string' ? saved.date : ''), stage: params.get('stage') ?? (typeof saved.stage === 'string' ? saved.stage : '') }
  })
  const [draftCard, setDraftCard] = useState<PipelineCard | null>(null)
  const [selection, setSelection] = useState<{ card: PipelineCard; command: Command } | null>(null)
  const [reason, setReason] = useState('')
  function filter(change: Partial<typeof filters>) {
    setNotice('')
    const next = { ...filters, ...change }; setFilters(next)
    try { const { search: _search, ...saved } = next; localStorage.setItem(storageKey, JSON.stringify(saved)) } catch { /* Storage is optional. */ }
    const params = new URLSearchParams()
    Object.entries(next).forEach(([key, value]) => { if (value) params.set(key === 'search' ? 'q' : key, value) })
    window.history.replaceState(null, '', window.location.hash.split('?')[0] + (params.size ? '?' + params.toString() : ''))
  }
  useEffect(() => {
    let alive = true
    setLoading(true); setError('')
    void getPipeline().then(result => { if (alive) { setData(result); setNow(result.generatedAt) } }).catch(e => { if (alive) setError(e instanceof Error ? e.message : 'Không tải được bảng theo dõi. Bạn hãy tải lại.') }).finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [refresh])
  useEffect(() => {
    const timer = window.setInterval(() => { setNow(Date.now()); setRefresh(n => n + 1) }, 30000)
    return () => window.clearInterval(timer)
  }, [])
  async function perform() {
    if (!selection || busy) return
    setBusy(true); setError(''); setNotice('')
    try {
      const { card, command } = selection
      if (command === 'initialize') await initializeOrderWorkflow(card.code)
      else if (card.workflow) await commandOrderWorkflow({ code: card.code, revision: card.workflow.revision, command, reason: command === 'reject' ? reason : undefined })
      setSelection(null); setNotice('Đã cập nhật bước.'); setRefresh(n => n + 1)
    } catch (e) { setError(e instanceof Error ? e.message : 'Không cập nhật được. Bạn hãy tải lại trước khi thử lại.'); setSelection(null) }
    finally { setBusy(false) }
  }
  const source = data?.cards.filter(card => !production || card.production) ?? []
  const cards = source.filter(card => (!filters.service || card.service === filters.service) && (!filters.assignee || (filters.assignee === '_none' ? !card.assignee : card.assignee === filters.assignee)) &&
    (!filters.date || card.createdAt !== null && card.createdAt >= new Date(filters.date + 'T00:00:00+07:00').getTime()) &&
    (!filters.search || `${card.code} ${card.brand} ${card.serviceName}`.toLocaleLowerCase('vi').includes(filters.search.toLocaleLowerCase('vi'))))
  const groups = production ? [...new Map(source.map(card => [card.group, { id: card.group, label: groupLabel(card) }])).values()] : commercialStages.map(id => ({ id, label: commercialLabels[id] }))
  const groupOf = (card: PipelineCard) => production ? card.group : card.stage
  const services = [...new Map(source.map(card => [card.service, card.serviceName])).entries()]
  const assignees = [...new Map(source.filter(card => card.assignee).map(card => [card.assignee, card.assigneeName])).entries()]
  const visible = cards.filter(card => !filters.stage || groupOf(card) === filters.stage)
  function exportCsv() {
    const ordered = mode === 'calendar' ? pipelineCalendar(visible).flatMap(([, list]) => list) : visible
    const url = URL.createObjectURL(new Blob(['\ufeff' + pipelineCsv(ordered)], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a'); link.href = url; link.download = 'pipeline.csv'; link.click(); URL.revokeObjectURL(url)
  }
  function renderCard(card: PipelineCard, Heading: 'h2' | 'h3') {
    const age = production ? card.ageDays : card.commercialAgeDays ?? card.ageDays
    const estimated = production ? card.ageEstimated : card.commercialAgeEstimated ?? card.ageEstimated
    const commands = data ? actions(card, data) : []
    const due = card.dueAt ? Date.parse(card.dueAt) : null
    const ageBadge: Badge | null = age === null ? null : { label: `${estimated ? '≈ ' : ''}${age} ngày ở bước`, tone: 'neutral' }
    const wf = card.workflow
    const status: Badge | null = production && wf ? { label: `${wf.kind === 'agent' ? 'AI · ' : ''}${workflowStatusLabels[wf.status]}${wf.approval ? ' · cần duyệt' : ''}`, tone: workflowTone[wf.status] ?? 'neutral' } : null
    const ownerName = wf?.owner ?? (card.assignee ? card.assigneeName : '')
    return <JobCard key={card.id} code={card.code} headingLevel={Heading === 'h2' ? 2 : 3}
      title={card.brand || card.serviceName} subtitle={card.draftBrief !== undefined ? `${card.serviceName} · Xem yêu cầu` : card.serviceName}
      href={card.draftBrief !== undefined ? undefined : card.href} onOpen={card.draftBrief !== undefined ? () => setDraftCard(card) : undefined}
      status={status} highlight={due !== null && due < now ? 'danger' : card.blocked ? 'warn' : undefined}
      badges={[production ? (due === null ? { label: 'SLA tính khi mở bước', tone: 'neutral' } : dueBadge(due, now)) : null, ageBadge,
        card.blocked ? { label: 'Tạm dừng / chưa đủ điều kiện', tone: 'warn' } : null,
        wf?.agentState === 'failed' ? { label: 'AgentRun lỗi hoặc đã dừng', tone: 'danger' } : null]}
      owner={production ? (ownerName ? { kind: wf?.kind === 'agent' ? 'ai' : 'human', name: ownerName } : { kind: 'none', name: 'Chưa phân công' }) : undefined}
      value={card.value}>
      {production && wf?.status === 'running' && wf.agentState && wf.agentState !== 'running' && <p className="text-warn-ink">Cần đồng bộ AgentRun trước khi chuyển bước.</p>}
      {production && wf?.kind === 'customer_review' && <a className="min-h-11 inline-flex items-center text-ui text-accent" href={card.href + '/duyet'}>Mở vòng khách duyệt</a>}
      {production && commands.length > 0 && <Btn size="s" aria-label={`Chuyển bước ${card.code}`} disabled={busy} onClick={() => { setSelection({ card, command: commands[0] }); setReason('') }}>{commandLabels[commands[0]]}{commands.length > 1 ? '…' : ''}</Btn>}
    </JobCard>
  }
  return <Page max={1600}>
    <PageHead title={production ? 'Bảng theo dõi sản xuất' : 'Bảng theo dõi bán hàng'} sub={production ? 'Theo bước quy trình đang chạy; đơn chưa có quy trình dùng trạng thái công việc.' : 'Từ báo giá đến bàn giao. Báo giá đã tạo đơn chỉ tính một lần.'} end={<Btn disabled={loading || busy} onClick={() => setRefresh(n => n + 1)}>Làm mới</Btn>} />
    {error && <p role="alert" className="text-warn">{error} <Btn onClick={() => setRefresh(n => n + 1)}>Tải lại</Btn></p>}
    <div className="grid gap-2 grid-cols-[minmax(0,2fr)_repeat(4,minmax(0,1fr))] max-lg:grid-cols-2 max-sm:grid-cols-1 items-end">
      <label className="grid gap-1 text-xs text-ink-3">Tìm kiếm<input name="pipeline-search" type="search" autoComplete="off" className={control} placeholder="Mã đơn, thương hiệu…" value={filters.search} onChange={e => filter({ search: e.target.value })} /></label>
      <label className="grid gap-1 text-xs text-ink-3">Dịch vụ<select className={control} value={filters.service} onChange={e => filter({ service: e.target.value })}><option value="">Mọi dịch vụ</option>{services.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      <label className="grid gap-1 text-xs text-ink-3">Người phụ trách<select className={control} value={filters.assignee} onChange={e => filter({ assignee: e.target.value })}><option value="">Mọi người</option><option value="_none">Chưa phân công</option>{assignees.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      <label className="grid gap-1 text-xs text-ink-3">Giai đoạn<select className={control} value={filters.stage} onChange={e => filter({ stage: e.target.value })}><option value="">Tất cả</option>{groups.map(group => <option key={group.id} value={group.id}>{group.label}</option>)}</select></label>
      <div className="grid gap-1 text-xs text-ink-3"><label htmlFor="pipeline-date">Tạo từ ngày</label><DateInput id="pipeline-date" name="pipeline-date" value={filters.date} onChange={e => filter({ date: e.target.value })} /></div>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <Tabs variant="segmented" label="Dạng xem bảng theo dõi" value={mode} onChange={setMode} items={(['board', 'list', 'calendar'] as const).map(value => ({ id: value, label: { board: 'Bảng', list: 'Danh sách', calendar: 'Lịch' }[value] }))} />
      <span role="status" className="text-xs text-ink-3">{notice || (loading && !data ? 'Đang tải bảng theo dõi…' : !data ? '' : `${visible.length} mục`)}</span>
      <Btn className="ml-auto" disabled={!visible.length} onClick={exportCsv}>Xuất CSV</Btn>
    </div>
    {mode === 'list' && <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{visible.map(card => renderCard(card, 'h2'))}</div>}
    {mode === 'calendar' && <section aria-label="Lịch theo hạn, giờ Việt Nam" className="grid gap-4">{pipelineCalendar(visible).map(([day, list]) => <section key={day} className="grid gap-2"><h2 className="text-sm">{day}</h2><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{list.map(card => renderCard(card, 'h3'))}</div></section>)}</section>}
    {mode === 'board' && <>
    <p className="text-xs text-ink-3 md:hidden">Bạn vuốt ngang để xem các giai đoạn.</p>
    <div role="region" aria-label="Chọn giai đoạn" tabIndex={0} className="min-w-0 flex gap-2 overflow-x-auto pb-2 md:hidden">
      <Btn aria-pressed={!filters.stage} onClick={() => filter({ stage: '' })}>Tất cả</Btn>
      {groups.map(group => <Btn key={group.id} className="shrink-0" aria-pressed={filters.stage === group.id} onClick={() => filter({ stage: group.id })}>{group.label} ({cards.filter(card => groupOf(card) === group.id).length}) · {vnd(cards.filter(card => groupOf(card) === group.id).reduce((sum, card) => sum + card.value, 0))}</Btn>)}
    </div>
    <div className="grid gap-3 md:hidden">{cards.filter(card => !filters.stage || groupOf(card) === filters.stage).map(card => renderCard(card, 'h2'))}</div>
    <div role="region" aria-label="Bảng giai đoạn" tabIndex={0} className="min-w-0 hidden md:flex gap-3 overflow-x-auto pb-3 items-start">
      {groups.filter(g => !filters.stage || g.id === filters.stage).map(group => {
        const list = cards.filter(card => groupOf(card) === group.id)
        return <BoardColumn key={group.id} title={group.label} count={list.length} total={vnd(list.reduce((sum, card) => sum + card.value, 0))} empty={!list.length}>{list.map(card => renderCard(card, 'h3'))}</BoardColumn>
      })}
    </div>
    </>}
    {!loading && data && !visible.length && <p className="text-sm">Chưa có mục phù hợp. Bạn có thể bỏ bộ lọc hoặc <a className="underline" href={production ? "#/admin/viec/bang-viec" : "#/admin/ban-hang/bao-gia"}>{production ? 'mở bảng việc' : 'mở báo giá'}</a>.</p>}
    {!production && <p className="text-xs text-ink-3">Yêu cầu mới gồm công việc qua chat đang chờ tiếp nhận (cần quyền hội thoại và agent). Bản nháp yêu cầu chỉ hiện khi khách chủ động chia sẻ với Studio; bản nháp riêng vẫn nằm trên thiết bị của khách. Dấu ≈ là tuổi ước tính khi thiếu lịch sử chuyển giai đoạn.</p>}
    {draftCard && <Modal title="Bản nháp yêu cầu đã chia sẻ" onClose={() => setDraftCard(null)}><h2>{draftCard.brand} · {draftCard.serviceName}</h2><p className="text-sm text-ink-3">Yêu cầu chưa hoàn tất; chưa có báo giá hay cam kết sản xuất.</p><p className="text-sm whitespace-pre-wrap break-words">{draftCard.draftBrief}</p><Btn onClick={() => setDraftCard(null)}>Đóng bản nháp</Btn></Modal>}
    {selection && data && <ConfirmDialog title={`Chuyển bước · ${selection.card.code}`} cancelLabel="Giữ nguyên" busy={busy} error={error || undefined}
      confirmLabel={`Xác nhận ${commandLabels[selection.command].toLocaleLowerCase('vi')}`} confirmDisabled={selection.command === 'reject' && !reason.trim()}
      onClose={() => setSelection(null)} onConfirm={() => perform()}>
      <label className="grid gap-1 text-sm">Thao tác<select disabled={busy} className={control} value={selection.command} onChange={e => setSelection({ ...selection, command: e.target.value as Command })}>{actions(selection.card, data).map(command => <option key={command} value={command}>{commandLabels[command]}</option>)}</select></label>
      <p className="text-sm">Bạn xác nhận {commandLabels[selection.command].toLocaleLowerCase('vi')}? Hệ thống sẽ kiểm tra lại quyền và phiên bản trước khi xử lý.</p>
      {selection.command === 'retry' && <p className="text-sm">Thao tác đưa bước về chờ. Bạn bấm Bắt đầu để chạy lại.</p>}
      {selection.command === 'reject' && <label className="grid gap-1 text-sm">Lý do sửa<textarea className={control} maxLength={2000} value={reason} onChange={e => setReason(e.target.value)} disabled={busy} /></label>}
    </ConfirmDialog>}
  </Page>
}
