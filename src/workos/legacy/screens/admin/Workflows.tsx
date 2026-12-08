import { loadChunk } from '../../lib/chunk-reload'
import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { getWorkflowTemplates, saveWorkflowTemplate } from '@/workos/actions/workflow'
import { defaultWorkflow, type WorkflowStep, type WorkflowTemplate, type WorkflowRule } from '@/workos/lib/workflow'
import { workflowPresets, workflowFromPreset, workflowStepTemplates, reorderWorkflowSteps } from '@/workos/lib/workflow-presets'
import { Btn, Page, PageHead } from '../../ui'

const WorkflowDiagram = lazy(() => loadChunk(() => import('../../components/WorkflowDiagram')).then(module => ({ default: module.WorkflowDiagram })))

type Catalog = Awaited<ReturnType<typeof getWorkflowTemplates>>
const inputClass = 'w-full min-w-0 min-h-11 border border-line rounded-r p-2 bg-white focus-visible:ring-2 focus-visible:ring-accent'
const kinds: Record<WorkflowStep['kind'], string> = { agent: 'AgentRun', human_review: 'Studio duyệt', customer_review: 'Khách duyệt', deliver: 'Giao' }
const symbols: Record<WorkflowStep['kind'], string> = { agent: '⚙', human_review: '✓', customer_review: '◎', deliver: '↗' }
const ruleLabels: Record<WorkflowRule['action'], string> = { assign_reviewer: 'Giao người duyệt quy trình sau khi hoàn tất', notify_customer_template: 'Báo khách theo mẫu sau khi hoàn tất', notify_customer: 'Báo cho khách khi hoàn tất', notify_assignee: 'Báo người phụ trách khi hoàn tất', auto_start_next: 'Tự bắt đầu AgentRun kế tiếp khi hoàn tất', escalate: 'Báo quản trị viên và người phụ trách khi quá SLA' }
function normalize(steps: WorkflowStep[]) {
  return steps.map((step, index) => {
    const previous = steps.slice(0, index).map(s => s.id)
    return { ...step, inputs: step.inputs.filter(id => previous.includes(id)), onReject: previous.includes(step.onReject) ? step.onReject : step.id }
  })
}
export default function Workflows() {
  const [data, setData] = useState<Catalog | null>(null)
  const [draft, setDraft] = useState<WorkflowTemplate | null>(null)
  const [expected, setExpected] = useState(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [openStep, setOpenStep] = useState<string | null>(null)
  const [preview, setPreview] = useState(false)
  const drag = useRef<number | null>(null)
  const moveFocus = useRef<HTMLButtonElement | null>(null)
  useLayoutEffect(() => {
    const button = moveFocus.current
    moveFocus.current = null
    if (!button?.isConnected) return
    if (button.disabled) button.closest('[data-step-index]')?.querySelector<HTMLButtonElement>('[data-reorder-handle]')?.focus()
    else button.focus()
  }, [draft?.steps])
  const [dragging, setDragging] = useState(false)
  const [seedAgent, setSeedAgent] = useState('')
  useEffect(() => {
    let alive = true
    setError('')
    void getWorkflowTemplates().then(result => { if (alive) setData(result) }).catch(e => { if (alive) setError(e instanceof Error ? e.message : 'Không tải được quy trình. Bạn hãy tải lại.') })
    return () => { alive = false }
  }, [refresh])
  useEffect(() => {
    if (!draft) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [draft])
  function edit(template: WorkflowTemplate, version: number) {
    setDraft({ ...structuredClone(template), versionNote: '' }); setExpected(version); setError(''); setOpenStep(null); setPreview(false)
  }
  function updateStep(index: number, value: Partial<WorkflowStep>) {
    if (draft) setDraft({ ...draft, steps: draft.steps.map((step, i) => i === index ? { ...step, ...value } : step) })
  }
  function reorder(index: number, offset: number, trigger?: HTMLButtonElement) {
    const target = index + offset
    if (!draft || target === index || target < 0 || target >= draft.steps.length) return
    moveFocus.current = trigger ?? null
    setDraft({ ...draft, steps: reorderWorkflowSteps(draft.steps, index, target) })
    setNotice(`Đã chuyển ${draft.steps[index].name} đến vị trí ${target + 1}/${draft.steps.length}. Bạn hãy kiểm tra đầu vào trước khi lưu.`)
  }
  async function seed(key: string) {
    if (!data?.canConfigure || !seedAgent || busy) return
    setBusy(true); setError('')
    try {
      const template = workflowFromPreset(key, `preset-${key}`)
      template.steps = template.steps.map(step => step.kind === 'agent' ? { ...step, agentId: seedAgent } : step)
      setData(await saveWorkflowTemplate({ template, expectedVersion: 0 }))
      setNotice(`Đã tạo ${template.name}. Bạn hãy gán dịch vụ và kiểm tra hướng dẫn trước khi sử dụng.`)
    } catch (e) { setError(e instanceof Error ? e.message : 'Không tạo được mẫu. Bạn hãy tải lại.') }
    finally { setBusy(false) }
  }
  async function save() {
    if (!draft || busy) return
    setBusy(true); setError('')
    try {
      setData(await saveWorkflowTemplate({ template: draft, expectedVersion: expected }))
      setDraft(null); setNotice('Đã lưu phiên bản mới. Đơn đang chạy giữ phiên bản đã chốt.')
    } catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được quy trình. Bạn hãy tải lại.') }
    finally { setBusy(false) }
  }
  return <Page>
    <PageHead title="Mẫu quy trình" sub="Sắp xếp bước, cổng duyệt và tự động hóa. Mỗi lần lưu tạo phiên bản mới." />
    <div role="status" className="text-sm">{busy ? 'Đang lưu…' : notice}</div>
    {error && <p role="alert" className="text-warn">{error}</p>}
    {!data ? <><p role="status">Đang tải quy trình…</p><Btn onClick={() => setRefresh(n => n + 1)}>Tải lại</Btn></> : <>
      {!data.canConfigure && <p className="text-sm">Bạn đang xem mẫu. Cần quyền quản lý cấu hình để chỉnh sửa.</p>}
      {!draft && <>
        <div className="flex gap-2 flex-wrap">{data.canConfigure && <Btn kind="primary" onClick={() => edit({ ...defaultWorkflow(), id: crypto.randomUUID(), name: 'Quy trình mới' }, 0)}>Tạo quy trình</Btn>}<Btn disabled={busy} onClick={() => setRefresh(n => n + 1)}>Làm mới</Btn></div>
        {data.canConfigure && <section className="grid gap-3 border border-line rounded-r p-4" aria-label="Mẫu sẵn có">
          <h2>Bắt đầu từ mẫu</h2><p className="text-sm text-ink-3">Chọn AgentRun đã cấu hình; mẫu chỉ được lưu khi bạn bấm Tạo từ mẫu. Sau đó chọn dịch vụ và điều chỉnh từng bước.</p>
          <label className="grid gap-1 text-sm">AgentRun cho bản mẫu<select className={inputClass} value={seedAgent} onChange={e => setSeedAgent(e.target.value)}><option value="">Chọn trợ lý đã cấu hình</option>{data.agents.map(agent => <option key={agent.id} value={agent.id}>{agent.name}</option>)}</select></label>
          {workflowPresets.map(preset => <div key={preset.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2"><span className="text-sm">{preset.name}</span><Btn disabled={busy || !seedAgent || data.templates.some(t => t.id === `preset-${preset.id}`)} onClick={() => void seed(preset.id)}>{data.templates.some(t => t.id === `preset-${preset.id}`) ? 'Đã tạo mẫu' : 'Tạo từ mẫu'}<span className="sr-only"> {preset.name}</span></Btn></div>)}
        </section>}
        {!data.templates.length && <p className="text-sm">Chưa có mẫu đã lưu. Bạn có thể tạo từ mẫu hoặc xây quy trình mới.</p>}
        <ul className="grid gap-3">{data.templates.map(template => <li key={template.id} className="border border-line rounded-r p-4 grid gap-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-3"><div className="min-w-0"><h2 className="break-words">{template.name} · v{template.version}</h2><p className="text-sm text-ink-3 break-words">{template.steps.length} bước · {template.serviceIds.map(id => data.services.find(s => s.id === id)?.name ?? id).join(', ') || 'Chưa gán dịch vụ'}</p><p className="text-xs break-words">{template.versionNote || 'Chưa có ghi chú phiên bản'}</p></div>{data.canConfigure && <Btn onClick={() => edit(template, template.version)}>Sửa</Btn>}</div>
          <ol className="border-l-2 border-line pl-3 grid gap-2">{template.steps.map(step => <li key={step.id} className="text-sm break-words"><span aria-hidden="true">{symbols[step.kind]} </span>{step.name} · {kinds[step.kind]} · {step.slaHours} giờ</li>)}</ol>
          <ul aria-label={`Luật của ${template.name}`} className="text-xs grid gap-1">{(template.rules ?? []).map(rule => <li key={rule.id}>{template.steps.find(s => s.id === rule.stepId)?.name}: {ruleLabels[rule.action]}</li>)}</ul>
          {!template.rules?.length && <p className="text-xs text-ink-3">Chưa có luật riêng. Thông báo chờ duyệt/quá hạn mặc định vẫn theo cấu hình Studio.</p>}
        </li>)}</ul>
      </>}
      {draft && data.canConfigure && <form className="grid gap-4 min-w-0" onSubmit={e => { e.preventDefault(); void save() }}>
        <fieldset disabled={busy} className="grid gap-4 min-w-0">
          <legend className="font-medium">Bản nháp v{expected + 1}</legend>
          <label className="grid gap-1">Tên quy trình<input required maxLength={200} className={inputClass} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
          <label className="grid gap-1">Ghi chú phiên bản<input required maxLength={1000} className={inputClass} value={draft.versionNote ?? ''} onChange={e => setDraft({ ...draft, versionNote: e.target.value })} placeholder="Bạn thay đổi điều gì…" /></label>
          <fieldset className="grid gap-2 min-w-0 break-words"><legend>Áp dụng cho dịch vụ</legend>{data.services.map(service => <label key={service.id} className="flex items-center gap-2 min-h-11">
            <input type="checkbox" checked={draft.serviceIds.includes(service.id)} onChange={e => setDraft({ ...draft, serviceIds: e.target.checked ? [...draft.serviceIds, service.id] : draft.serviceIds.filter(id => id !== service.id) })} />{service.name}
          </label>)}</fieldset>
          <Btn aria-pressed={preview} onClick={() => setPreview(value => !value)}>{preview ? 'Tiếp tục chỉnh sửa' : 'Xem dạng sơ đồ'}</Btn>
          <p className="text-xs text-ink-3">Đổi thứ tự/xóa bước sẽ bỏ đầu vào và đích quay lại không còn hợp lệ. Bạn hãy kiểm tra trước khi lưu.</p>
          {preview && <Suspense fallback={<p role="status">Đang tải sơ đồ…</p>}><WorkflowDiagram steps={draft.steps} /></Suspense>}
          {!preview && <div className="grid gap-2"><h2>Thư viện bước</h2><div className="flex flex-wrap gap-2">{workflowStepTemplates.map(template => <Btn key={template.name} disabled={draft.steps.length >= 50} onClick={() => { const id = crypto.randomUUID(); setDraft({ ...draft, steps: [...draft.steps, { ...template, id, inputs: [], approvalRequired: true, onReject: id }] }); setOpenStep(id) }}>Thêm {template.name.toLocaleLowerCase('vi')}</Btn>)}</div></div>}
          <ol className="grid gap-4 border-l-2 border-accent ml-3 pl-4 min-w-0">{draft.steps.map((step, index) => <li key={step.id} data-step-index={index} className={`border border-line rounded-r bg-white p-3 grid gap-3 min-w-0 ${dragging ? 'select-none' : ''}`}>
            <div className="flex gap-3 items-start"><span aria-hidden="true" className="text-accent">{symbols[step.kind]}</span><div className="min-w-0"><h2 className="text-sm break-words">{index + 1}. {step.name}</h2><p className="text-xs text-ink-3">{kinds[step.kind]} · {step.slaHours} giờ · {step.approvalRequired ? 'Có cổng duyệt' : 'Không cần duyệt kết quả AI'}</p></div></div>
            {!preview && <div className="flex gap-2 flex-wrap"><button type="button" data-reorder-handle className="min-h-11 px-3 border border-line rounded-r touch-none focus-visible:ring-2 focus-visible:ring-accent" aria-label={`Kéo đổi thứ tự ${step.name}; dùng phím mũi tên lên xuống`} onPointerDown={e => { if (e.button !== 0) return; drag.current = index; setDragging(true); e.currentTarget.setPointerCapture?.(e.pointerId) }} onPointerCancel={() => { drag.current = null; setDragging(false) }} onPointerUp={e => {
              const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-step-index]')
              const to = target ? Number(target.dataset.stepIndex) : NaN
              if (drag.current !== null && Number.isInteger(to)) reorder(drag.current, to - drag.current)
              drag.current = null; setDragging(false)
            }} onKeyDown={e => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); reorder(index, e.key === 'ArrowUp' ? -1 : 1, e.currentTarget) } }}>Kéo bước</button><Btn aria-expanded={openStep === step.id} aria-controls={`edit-${step.id}`} onClick={() => setOpenStep(openStep === step.id ? null : step.id)}>Chỉnh bước</Btn><Btn aria-label={`Đưa ${step.name} lên`} disabled={!index} onClick={e => reorder(index, -1, e.currentTarget)}>Lên</Btn><Btn aria-label={`Đưa ${step.name} xuống`} disabled={index === draft.steps.length - 1} onClick={e => reorder(index, 1, e.currentTarget)}>Xuống</Btn>
              <Btn disabled={draft.steps.length >= 50} onClick={() => { const copy = { ...structuredClone(step), id: crypto.randomUUID(), name: `${step.name} (bản sao)` }; const steps = [...draft.steps]; steps.splice(index + 1, 0, copy); setDraft({ ...draft, steps: normalize(steps) }); setOpenStep(copy.id) }}>Nhân bản</Btn>
              <Btn disabled={draft.steps.length === 1} onClick={() => { if (window.confirm(`Xóa bước ${step.name}?`)) setDraft({ ...draft, steps: normalize(draft.steps.filter(s => s.id !== step.id)), rules: draft.rules?.filter(rule => rule.stepId !== step.id) }) }}>Xóa bước</Btn></div>}
            {!preview && openStep === step.id && <section id={`edit-${step.id}`} aria-label={`Chỉnh ${step.name}`} className="grid gap-3 border-t border-line pt-3 min-w-0">
              <label>Tên bước<input required maxLength={200} className={inputClass} value={step.name} onChange={e => updateStep(index, { name: e.target.value })} /></label>
              <div className="grid md:grid-cols-2 gap-3">
                <label>Loại bước<select className={inputClass} value={step.kind} onChange={e => updateStep(index, { kind: e.target.value as WorkflowStep['kind'] })}>{Object.entries(kinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                {step.kind === 'agent' && <label>Trợ lý AI<select required className={inputClass} value={step.agentId ?? ''} onChange={e => updateStep(index, { agentId: e.target.value || undefined })}><option value="">Chọn trợ lý</option>{data.agents.map(agent => <option key={agent.id} value={agent.id}>{agent.name}</option>)}</select></label>}
                <label>SLA (giờ)<input type="number" min="0.01" max="8760" step="0.01" required className={inputClass} value={step.slaHours} onChange={e => updateStep(index, { slaHours: Number(e.target.value) })} /></label>
                <label>Quay lại khi yêu cầu sửa<select className={inputClass} value={step.onReject} onChange={e => updateStep(index, { onReject: e.target.value })}>{draft.steps.slice(0, index + 1).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
              </div>
              <label>Hướng dẫn<textarea maxLength={10000} rows={3} className={inputClass} value={step.instructions} onChange={e => updateStep(index, { instructions: e.target.value })} /></label>
              <label className="min-h-11 flex gap-2 items-center"><input type="checkbox" checked={step.approvalRequired} onChange={e => updateStep(index, { approvalRequired: e.target.checked })} />Cần duyệt kết quả AI (Studio/Khách luôn cần duyệt)</label>
              {index > 0 && <fieldset className="min-w-0 break-words"><legend className="text-sm">Đầu vào từ các bước trước</legend>{draft.steps.slice(0, index).map(previous => <label key={previous.id} className="min-h-11 flex gap-2 items-center"><input type="checkbox" checked={step.inputs.includes(previous.id)} onChange={e => updateStep(index, { inputs: e.target.checked ? [...step.inputs, previous.id] : step.inputs.filter(id => id !== previous.id) })} />{previous.name}</label>)}</fieldset>}
              <fieldset className="min-w-0 break-words"><legend className="text-sm">Tự động hóa</legend>{(Object.keys(ruleLabels) as WorkflowRule['action'][]).map(action => {
                const checked = draft.rules?.some(rule => rule.stepId === step.id && rule.action === action) ?? false
                const next = draft.steps[index + 1]
                return <label key={action} className="min-h-11 flex gap-2 items-center text-sm"><input type="checkbox" disabled={action === 'auto_start_next' && next?.kind !== 'agent'} checked={checked} onChange={e => setDraft({ ...draft, rules: e.target.checked ? [...draft.rules ?? [], { id: crypto.randomUUID(), stepId: step.id, action, ...(action === 'assign_reviewer' ? { reviewerId: data.reviewers?.[0]?.id } : {}), ...(action === 'notify_customer_template' ? { templateEvent: 'workflow_waiting' as const } : {}), event: action === 'escalate' ? 'overdue' : 'completed' }] : draft.rules?.filter(rule => rule.stepId !== step.id || rule.action !== action) })} />{ruleLabels[action]}</label>
              })}
              {(draft.rules ?? []).filter(r => r.stepId === step.id && r.action === 'assign_reviewer').map(rule => <label key={rule.id} className="grid gap-1">Người duyệt quy trình<select required className={inputClass} value={rule.reviewerId ?? ''} onChange={e => setDraft({ ...draft, rules: draft.rules?.map(r => r.id === rule.id ? { ...r, reviewerId: e.target.value } : r) })}><option value="">Chọn người duyệt</option>{data.reviewers?.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label>)}
              {(draft.rules ?? []).filter(r => r.stepId === step.id && r.action === 'notify_customer_template').map(rule => <label key={rule.id} className="grid gap-1">Mẫu gửi khách<select required className={inputClass} value={rule.templateEvent ?? 'workflow_waiting'} onChange={e => setDraft({ ...draft, rules: draft.rules?.map(r => r.id === rule.id ? { ...r, templateEvent: e.target.value as WorkflowRule['templateEvent'] } : r) })}><option value="workflow_waiting">Cập nhật tiến độ</option><option value="draft_pending">Bản nháp chờ duyệt</option><option value="revision_requested">Đã ghi nhận yêu cầu sửa</option><option value="deposit_confirmed">Đã xác nhận cọc</option><option value="order_completed">Hoàn tất đơn</option></select></label>)}
              <p className="text-xs text-ink-3">Thông báo đi qua outbox và tùy chọn nhận tin hiện có. Tự chạy chỉ khi người xử lý có quyền chạy agent; không vượt cổng duyệt.</p></fieldset>
              <Btn onClick={() => setOpenStep(null)}>Đóng chỉnh bước</Btn>
            </section>}
          </li>)}</ol>
          {!preview && <Btn disabled={draft.steps.length >= 50} onClick={() => {
            const id = crypto.randomUUID()
            setDraft({ ...draft, steps: [...draft.steps, { id, name: 'Bước mới', kind: 'human_review', instructions: '', inputs: [], slaHours: 24, approvalRequired: true, onReject: id }] }); setOpenStep(id)
          }}>Thêm bước</Btn>}
          <div className="flex gap-2 flex-wrap"><button type="submit" className="min-h-11 px-4 bg-accent text-white rounded-r focus-visible:ring-2">{busy ? 'Đang lưu…' : 'Lưu phiên bản mới'}</button><Btn onClick={() => { if (window.confirm('Bỏ bản nháp chưa lưu?')) setDraft(null) }}>Hủy chỉnh sửa</Btn></div>
        </fieldset>
      </form>}
    </>}
  </Page>
}
