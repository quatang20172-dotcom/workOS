import { useEffect, useState } from 'react'
import { getPipeline } from '@/workos/actions/pipeline'
import { commandOrderWorkflow, initializeOrderWorkflow } from '@/workos/actions/workflow'
import { commercialStages, commercialLabels, type PipelineCard, type PipelineView } from '@/workos/lib/pipeline'
import { workflowStatusLabels } from '@/workos/lib/workflow'
import { JOB_STAGE_LABELS } from '../../lib/job-machine'
import { Btn, Modal, Page, PageHead, vnd } from '../../ui'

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
const groupLabel = (card: PipelineCard) => card.workflow || card.group === 'workflow:done' ? card.groupLabel : JOB_STAGE_LABELS[card.groupLabel as keyof typeof JOB_STAGE_LABELS] ?? card.groupLabel
export default function Pipeline({ production = false }: { production?: boolean }) {
  const [data, setData] = useState<PipelineView | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [now, setNow] = useState(Date.now())
  const [filters, setFilters] = useState(() => {
    const params = new URLSearchParams(window.location.hash.split('?')[1] ?? '')
    return { search: params.get('q') ?? '', service: params.get('service') ?? '', assignee: params.get('assignee') ?? '', date: params.get('date') ?? '', stage: params.get('stage') ?? '' }
  })
  const [selection, setSelection] = useState<{ card: PipelineCard; command: Command } | null>(null)
  const [reason, setReason] = useState('')
  function filter(change: Partial<typeof filters>) {
    const next = { ...filters, ...change }; setFilters(next)
    const params = new URLSearchParams()
    Object.entries(next).forEach(([key, value]) => { if (value) params.set(key === 'search' ? 'q' : key, value) })
    window.history.replaceState(null, '', window.location.hash.split('?')[0] + (params.size ? '?' + params.toString() : ''))
  }
  useEffect(() => {
    let alive = true
    setLoading(true); setError('')
    void getPipeline().then(result => { if (alive) { setData(result); setNow(result.generatedAt) } }).catch(e => { if (alive) setError(e instanceof Error ? e.message : 'Không tải được pipeline. Bạn hãy tải lại.') }).finally(() => { if (alive) setLoading(false) })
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
  function renderCard(card: PipelineCard) {
    const commands = data ? actions(card, data) : []
    const due = card.dueAt ? Date.parse(card.dueAt) : null
    return <article key={card.id} className="bg-white border border-line rounded-r p-3 grid gap-2 min-w-0 break-words" style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 210px' }}>
      <a href={card.href} className="grid gap-1 min-h-11 hover:text-accent focus-visible:ring-2 focus-visible:ring-accent"><span className="text-xs text-ink-3">{card.code}</span><h3 className="text-sm font-medium">{card.brand || card.serviceName}</h3><span className="text-xs">{card.serviceName}</span></a>
      <p className="tabular-nums text-sm">{vnd(card.value)}</p>
      <p className="text-xs text-ink-3">{card.ageDays === null ? 'Chưa có mốc bắt đầu bước' : `${card.ageEstimated ? '≈ ' : ''}${card.ageDays} ngày${card.ageEstimated ? ' từ cập nhật gần nhất' : ' ở bước này'}`}</p>
      {production && <>
        <p className="text-xs">Phụ trách: {card.workflow?.owner ?? card.assigneeName}</p>
        {card.workflow && <p className="text-xs">{card.workflow.kind === 'agent' ? 'AgentRun · ' : ''}{workflowStatusLabels[card.workflow.status]}{card.workflow.approval ? ' · Cần duyệt' : ''}</p>}
        {card.workflow?.agentState && <p className={`text-xs ${card.workflow.agentState === 'failed' ? 'text-warn' : 'text-ink-3'}`}>AgentRun: {{ running: 'Đang chạy', completed: 'Hoàn tất', failed: 'Thất bại hoặc đã dừng' }[card.workflow.agentState]}{card.workflow.status === 'running' && card.workflow.agentState !== 'running' ? ' · Cần đồng bộ trước khi chuyển bước' : ''}</p>}
        <p className={`text-xs tabular-nums ${due !== null && due < now ? 'text-warn' : 'text-ink-3'}`}>{due === null ? 'SLA bắt đầu khi mở bước' : `${due < now ? 'Quá hạn' : 'SLA còn'} ${Math.abs((due - now) / 3600000).toFixed(1)} giờ`}</p>
        {card.blocked && <p className="text-xs text-warn">Đơn đang tạm dừng hoặc chưa đủ điều kiện.</p>}
        {card.workflow?.kind === 'customer_review' && <a className="min-h-11 inline-flex items-center text-sm text-accent" href={card.href + '/duyet'}>Mở vòng khách duyệt</a>}
        {commands.length > 0 && <Btn disabled={busy} onClick={() => { setSelection({ card, command: commands[0] }); setReason('') }}>Chuyển bước</Btn>}
      </>}
    </article>
  }
  return <Page max={1600}>
    <PageHead title={production ? 'Pipeline sản xuất' : 'Pipeline bán hàng'} sub={production ? 'Theo bước quy trình đang chạy; đơn chưa có quy trình dùng trạng thái công việc.' : 'Từ báo giá đến bàn giao. Báo giá đã tạo đơn chỉ tính một lần.'} end={<Btn disabled={loading || busy} onClick={() => setRefresh(n => n + 1)}>Làm mới</Btn>} />
    <div aria-live="polite" className="text-sm">{loading ? 'Đang tải pipeline…' : notice || `${cards.length} mục`}</div>
    {error && <p role="alert" className="text-warn">{error} <Btn onClick={() => setRefresh(n => n + 1)}>Tải lại</Btn></p>}
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      <label className="grid gap-1 text-sm">Tìm kiếm<input name="pipeline-search" type="search" autoComplete="off" className={control} placeholder="Mã đơn, thương hiệu…" value={filters.search} onChange={e => filter({ search: e.target.value })} /></label>
      <label className="grid gap-1 text-sm">Dịch vụ<select className={control} value={filters.service} onChange={e => filter({ service: e.target.value })}><option value="">Mọi dịch vụ</option>{services.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      <label className="grid gap-1 text-sm">Người phụ trách<select className={control} value={filters.assignee} onChange={e => filter({ assignee: e.target.value })}><option value="">Mọi người</option><option value="_none">Chưa phân công</option>{assignees.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
      <label className="grid gap-1 text-sm">Tạo từ ngày (giờ Việt Nam)<input name="pipeline-date" type="date" className={control} value={filters.date} onChange={e => filter({ date: e.target.value })} /></label>
    </div>
    <div aria-label="Chọn giai đoạn" className="flex gap-2 overflow-x-auto pb-2 md:hidden">
      <Btn aria-pressed={!filters.stage} onClick={() => filter({ stage: '' })}>Tất cả</Btn>
      {groups.map(group => <Btn key={group.id} className="shrink-0" aria-pressed={filters.stage === group.id} onClick={() => filter({ stage: group.id })}>{group.label} ({cards.filter(card => groupOf(card) === group.id).length}) · {vnd(cards.filter(card => groupOf(card) === group.id).reduce((sum, card) => sum + card.value, 0))}</Btn>)}
    </div>
    <div className="grid gap-3 md:hidden">{cards.filter(card => !filters.stage || groupOf(card) === filters.stage).map(renderCard)}</div>
    <div className="hidden md:grid md:grid-flow-col md:auto-cols-[minmax(250px,1fr)] gap-3 overflow-x-auto pb-3 items-start">
      {groups.map(group => {
        const list = cards.filter(card => groupOf(card) === group.id)
        return <section key={group.id} className="grid gap-2 p-2 border border-line bg-side rounded-r min-w-0"><h2 className="text-sm px-1 break-words">{group.label} · {list.length}</h2><p className="text-xs px-1 tabular-nums">{vnd(list.reduce((sum, card) => sum + card.value, 0))}</p>{list.map(renderCard)}{!list.length && <p className="text-xs text-ink-3 p-3">Chưa có mục ở giai đoạn này.</p>}</section>
      })}
    </div>
    {!loading && !cards.length && <p className="text-sm">Chưa có mục phù hợp. Bạn hãy bỏ bộ lọc hoặc mở báo giá để bắt đầu.</p>}
    {!production && <p className="text-xs text-ink-3">Yêu cầu mới sẽ hiện khi có báo giá nháp; dữ liệu hiện chỉ lưu báo giá đã gửi. Tuổi có dấu ≈ dùng lần cập nhật gần nhất, chưa phải lịch sử chuyển stage.</p>}
    {selection && data && <Modal title={`Chuyển bước · ${selection.card.code}`} onClose={() => { if (!busy) setSelection(null) }}>
      <label className="grid gap-1 text-sm">Thao tác<select disabled={busy} className={control} value={selection.command} onChange={e => setSelection({ ...selection, command: e.target.value as Command })}>{actions(selection.card, data).map(command => <option key={command} value={command}>{commandLabels[command]}</option>)}</select></label>
      <p className="text-sm mt-3">Bạn xác nhận {commandLabels[selection.command].toLocaleLowerCase('vi')}? Server sẽ kiểm tra lại quyền và phiên bản trước khi xử lý.</p>
      {selection.command === 'retry' && <p className="text-sm">Thao tác đưa bước về chờ. Bạn bấm Bắt đầu để chạy lại.</p>}
      {selection.command === 'reject' && <label className="grid gap-1 text-sm mt-3">Lý do sửa<textarea className={control} maxLength={2000} value={reason} onChange={e => setReason(e.target.value)} disabled={busy} /></label>}
      {error && <p role="alert" className="text-warn">{error}</p>}
      <div className="flex gap-2 justify-end mt-4"><Btn disabled={busy} onClick={() => setSelection(null)}>Giữ nguyên</Btn><Btn kind="primary" disabled={busy || selection.command === 'reject' && !reason.trim()} onClick={() => void perform()}>{busy ? 'Đang xử lý…' : `Xác nhận ${commandLabels[selection.command].toLocaleLowerCase('vi')}`}</Btn></div>
    </Modal>}
  </Page>
}
