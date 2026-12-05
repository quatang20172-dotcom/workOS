import { useEffect, useState } from 'react'
import { getWorkflowTemplates, saveWorkflowTemplate } from '@/workos/actions/workflow'
import { defaultWorkflow, type WorkflowStep, type WorkflowTemplate } from '@/workos/lib/workflow'
import { Btn, Page, PageHead } from '../../ui'

type Catalog = Awaited<ReturnType<typeof getWorkflowTemplates>>
const inputClass = 'w-full min-h-11 border border-line rounded-r p-2 bg-white'
const kinds: Record<WorkflowStep['kind'], string> = { agent: 'Trợ lý AI', human_review: 'Studio duyệt', customer_review: 'Khách duyệt', deliver: 'Giao' }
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
  const [busy, setBusy] = useState(false)
  const [refresh, setRefresh] = useState(0)
  useEffect(() => {
    let alive = true
    setError('')
    void getWorkflowTemplates().then(result => { if (alive) setData(result) }).catch(e => { if (alive) setError(e instanceof Error ? e.message : 'Không tải được quy trình.') })
    return () => { alive = false }
  }, [refresh])
  function edit(template: WorkflowTemplate, version: number) {
    setDraft(structuredClone(template)); setExpected(version); setError('')
  }
  function updateStep(index: number, value: Partial<WorkflowStep>) {
    if (draft) setDraft({ ...draft, steps: draft.steps.map((step, i) => i === index ? { ...step, ...value } : step) })
  }
  function reorder(index: number, offset: number) {
    if (!draft) return
    const steps = [...draft.steps]
    ;[steps[index], steps[index + offset]] = [steps[index + offset], steps[index]]
    setDraft({ ...draft, steps: normalize(steps) })
  }
  async function save() {
    if (!draft) return
    setBusy(true); setError('')
    try {
      setData(await saveWorkflowTemplate({ template: draft, expectedVersion: expected }))
      setDraft(null)
    } catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được quy trình.') }
    finally { setBusy(false) }
  }
  return <Page>
    <PageHead title="Quy trình" sub="Mỗi lần lưu tạo phiên bản mới. Đơn đang chạy giữ nguyên bản đã chốt." />
    {error && <p role="alert" className="text-warn">{error}</p>}
    {!data ? <><p role="status">Đang tải quy trình…</p><Btn onClick={() => setRefresh(n => n + 1)}>Tải lại</Btn></> : <>
      {!draft && <><div className="flex gap-2 flex-wrap"><Btn kind="primary" onClick={() => edit({ ...defaultWorkflow(), id: crypto.randomUUID(), name: 'Quy trình mới' }, 0)}>Tạo quy trình</Btn><Btn onClick={() => setRefresh(n => n + 1)}>Làm mới</Btn></div>
        {!data.templates.length && <p className="text-sm">Chưa có mẫu đã lưu. Đơn chưa gán mẫu dùng Quy trình Studio mặc định; cần chọn agent trước khi chạy các bước AI.</p>}
        <ul className="grid gap-3">{data.templates.map(template => <li key={template.id} className="border border-line rounded-r p-4 flex flex-wrap items-center justify-between gap-3">
          <div><h2>{template.name} · v{template.version}</h2><p className="text-sm text-ink-3">{template.steps.length} bước · {template.serviceIds.map(id => data.services.find(s => s.id === id)?.name ?? id).join(', ') || 'Chưa gán dịch vụ'}</p></div>
          <Btn onClick={() => edit(template, template.version)}>Sửa</Btn>
        </li>)}</ul>
      </>}
      {draft && <form className="grid gap-4" onSubmit={e => { e.preventDefault(); void save() }}>
        <fieldset disabled={busy} className="grid gap-4 min-w-0">
          <legend className="font-medium">Bản nháp v{expected + 1}</legend>
          <label className="grid gap-1">Tên quy trình<input required maxLength={200} className={inputClass} value={draft.name} onChange={e => setDraft({ ...draft, name: e.target.value })} /></label>
          <fieldset className="grid gap-2"><legend>Áp dụng cho dịch vụ</legend>{data.services.map(service => <label key={service.id} className="flex items-center gap-2 min-h-11">
            <input type="checkbox" checked={draft.serviceIds.includes(service.id)} onChange={e => setDraft({ ...draft, serviceIds: e.target.checked ? [...draft.serviceIds, service.id] : draft.serviceIds.filter(id => id !== service.id) })} />{service.name}
          </label>)}</fieldset>
          <p className="text-xs text-ink-3">Đổi thứ tự/xóa bước sẽ bỏ đầu vào và đích quay lại không còn hợp lệ. Hãy kiểm tra trước khi lưu.</p>
          {draft.steps.map((step, index) => <fieldset key={step.id} className="grid gap-3 border border-line rounded-r p-4 min-w-0">
            <legend>{index + 1}. {step.name}</legend>
            <div className="flex gap-2 flex-wrap"><Btn disabled={!index} onClick={() => reorder(index, -1)}>Lên</Btn><Btn disabled={index === draft.steps.length - 1} onClick={() => reorder(index, 1)}>Xuống</Btn>
              <Btn disabled={draft.steps.length === 1} onClick={() => setDraft({ ...draft, steps: normalize(draft.steps.filter(s => s.id !== step.id)) })}>Xóa bước</Btn></div>
            <label>Tên bước<input required maxLength={200} className={inputClass} value={step.name} onChange={e => updateStep(index, { name: e.target.value })} /></label>
            <div className="grid md:grid-cols-2 gap-3">
              <label>Loại bước<select className={inputClass} value={step.kind} onChange={e => updateStep(index, { kind: e.target.value as WorkflowStep['kind'] })}>{Object.entries(kinds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              {step.kind === 'agent' && <label>Trợ lý AI<select required className={inputClass} value={step.agentId ?? ''} onChange={e => updateStep(index, { agentId: e.target.value || undefined })}><option value="">Chọn trợ lý</option>{data.agents.map(agent => <option key={agent.id} value={agent.id}>{agent.name}</option>)}</select></label>}
              <label>SLA (giờ)<input type="number" min="0.01" max="8760" step="0.01" required className={inputClass} value={step.slaHours} onChange={e => updateStep(index, { slaHours: Number(e.target.value) })} /></label>
              <label>Quay lại khi yêu cầu sửa<select className={inputClass} value={step.onReject} onChange={e => updateStep(index, { onReject: e.target.value })}>{draft.steps.slice(0, index + 1).map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
            </div>
            <label>Hướng dẫn<textarea maxLength={10000} rows={3} className={inputClass} value={step.instructions} onChange={e => updateStep(index, { instructions: e.target.value })} /></label>
            <label className="min-h-11 flex gap-2 items-center"><input type="checkbox" checked={step.approvalRequired} onChange={e => updateStep(index, { approvalRequired: e.target.checked })} />Cần duyệt kết quả AI (bước Studio/Khách luôn cần duyệt)</label>
            {index > 0 && <fieldset><legend className="text-sm">Đầu vào từ các bước trước</legend>{draft.steps.slice(0, index).map(previous => <label key={previous.id} className="min-h-11 flex gap-2 items-center"><input type="checkbox" checked={step.inputs.includes(previous.id)} onChange={e => updateStep(index, { inputs: e.target.checked ? [...step.inputs, previous.id] : step.inputs.filter(id => id !== previous.id) })} />{previous.name}</label>)}</fieldset>}
          </fieldset>)}
          <Btn onClick={() => {
            const id = crypto.randomUUID()
            setDraft({ ...draft, steps: [...draft.steps, { id, name: 'Bước mới', kind: 'human_review', instructions: '', inputs: [], slaHours: 24, approvalRequired: true, onReject: id }] })
          }}>Thêm bước</Btn>
          <div className="flex gap-2"><button type="submit" className="min-h-11 px-4 bg-accent text-white rounded-r">{busy ? 'Đang lưu…' : 'Lưu phiên bản mới'}</button><Btn onClick={() => setDraft(null)}>Hủy chỉnh sửa</Btn></div>
        </fieldset>
      </form>}
    </>}
  </Page>
}
