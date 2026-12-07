import { useEffect, useState } from 'react'
import { commandOrderWorkflow, getOrderWorkflow, initializeOrderWorkflow } from '@/workos/actions/workflow'
import type { OrderWorkflowView } from '@/workos/server/actions/workflow'
import { workflowStatusLabels } from '@/workos/lib/workflow'
import { Btn, ErrorState, duration, useLoadTimeout } from '../ui'

export function WorkflowTimeline({ code }: { code: string }) {
  const [data, setData] = useState<OrderWorkflowView | null>(null)
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [refresh, setRefresh] = useState(0)
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    let alive = true
    setData(null); setError('')
    void getOrderWorkflow(code).then(result => { if (alive) setData(result) }).catch(e => { if (alive) setError(e instanceof Error ? e.message : 'Không tải được quy trình.') })
    return () => { alive = false }
  }, [code, refresh])
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30000)
    return () => window.clearInterval(timer)
  }, [])
  async function perform(command?: 'start' | 'advance' | 'reject' | 'retry' | 'sync') {
    setBusy(true); setError('')
    try {
      setData(command && data?.run
        ? await commandOrderWorkflow({ code, revision: data.run.revision, command, reason: command === 'reject' ? reason : undefined })
        : await initializeOrderWorkflow(code))
    } catch (e) { setError(e instanceof Error ? e.message : 'Không xử lý được bước.') }
    finally { setBusy(false) }
  }
  const timedOut = useLoadTimeout(!data && !error, undefined, refresh)
  const run = data?.run
  const current = run?.steps.find(step => step.id === run.currentStep)
  const attempt = run?.stepRuns.filter(item => item.stepId === run.currentStep).at(-1)
  const customer = !data?.staff && current?.kind === 'customer_review'
  const canStart = current?.kind === 'customer_review' ? customer : data?.canManage
  const canApprove = current?.kind === 'deliver' ? data?.canManage : data?.canApprove
  const due = run?.dueAt ? Date.parse(run.dueAt) : null
  if (data && !data.staff) return <section aria-label="Tiến độ quy trình của bạn" className="border border-line rounded-r p-4 grid gap-3" aria-live="polite">
    <div className="flex gap-2 items-center justify-between"><h2>Tiến độ của bạn</h2><Btn disabled={busy} onClick={() => setRefresh(n => n + 1)}>Làm mới</Btn></div>
    {error && <p role="alert" className="text-sm text-warn">{error}</p>}
    {!run ? <p className="text-sm">Studio đang chuẩn bị quy trình cho đơn của bạn.</p> : <>
      <ol className="grid gap-3 border-l-2 border-line pl-3">{run.steps.map((step, index) => {
        const latest = run.stepRuns.filter(item => item.stepId === step.id).at(-1)
        const active = step.id === run.currentStep
        return <li key={step.id} aria-current={active ? 'step' : undefined} className={`text-sm ${active ? 'text-accent font-medium' : ''}`}>
          <span>{index + 1}. {step.name}</span><p className="text-xs text-ink-3">{latest?.status === 'done' ? 'Đã hoàn tất' : active ? step.kind === 'customer_review' ? 'Đang chờ bạn duyệt' : 'Studio đang xử lý' : 'Sắp tới'}</p>
        </li>
      })}</ol>
      {!run.currentStep && <p className="text-sm text-ok">Quy trình của bạn đã hoàn tất.</p>}
      {customer && <><a className="min-h-11 inline-flex items-center text-accent text-sm" href={`#/app/don-hang/${encodeURIComponent(code)}/duyet`}>Xem kết quả và gửi phản hồi</a>{attempt?.status === 'waiting_approval' && <Btn disabled={busy} onClick={() => void perform('sync')}>Cập nhật quyết định của bạn</Btn>}{attempt?.status === 'pending' && <Btn disabled={busy} onClick={() => void perform('start')}>Mở bước duyệt của bạn</Btn>}</>}
    </>}
    {busy && <p role="status" className="text-sm">Đang cập nhật…</p>}
  </section>
  return <section aria-label="Quy trình đơn hàng" className="border border-line rounded-r p-4 grid gap-3">
    <div className="flex items-center justify-between gap-2"><h2>Quy trình {run ? `· ${run.templateName} v${run.templateVersion}` : ''}</h2><Btn disabled={busy} onClick={() => setRefresh(n => n + 1)}>Làm mới</Btn></div>
    {error && (data ? <p role="alert" className="text-sm text-warn-ink">{error}</p> : <ErrorState message={error} onRetry={() => setRefresh(n => n + 1)} />)}
    {timedOut && <ErrorState message="Không tải được quy trình: máy chủ phản hồi quá lâu." onRetry={() => setRefresh(n => n + 1)} />}
    {!data && !error && !timedOut && <p role="status">Đang tải quy trình…</p>}
    {data && !run && <><p className="text-sm">Đơn chưa khởi tạo quy trình.</p>{data.canStart && <Btn disabled={busy} onClick={() => void perform()}>Khởi tạo quy trình</Btn>}</>}
    {run && <>
      {!run.currentStep && <p role="status" className="text-ok">Quy trình đã hoàn tất.</p>}
      {due !== null && <p className={due < now ? 'text-warn text-sm' : 'text-sm'}>{due < now ? 'Quá hạn' : 'Còn'} {duration(Math.abs(due - now))} · Hạn {new Date(due).toLocaleString('vi-VN')}</p>}
      <ol className="grid gap-3">{run.steps.map((step, index) => {
        const attempts = run.stepRuns.filter(item => item.stepId === step.id)
        const latest = attempts.at(-1)
        return <li key={step.id} aria-current={step.id === run.currentStep ? 'step' : undefined} className={step.id === run.currentStep ? 'border-l-2 border-accent pl-3' : 'border-l-2 border-line pl-3'}>
          <h3 className="text-sm">{index + 1}. {step.name} · {latest ? workflowStatusLabels[latest.status] : 'Chưa thực hiện'}</h3>
          <p className="text-xs text-ink-3">{step.owner} · SLA {step.slaHours} giờ</p>
          {attempts.map(item => <div key={item.attempt} className="text-xs mt-1">
            <p>Lần {item.attempt} · {workflowStatusLabels[item.status]}{item.enteredAt && ` · Vào bước ${new Date(item.enteredAt).toLocaleString('vi-VN')}`}{item.startedAt && ` · Bắt đầu ${new Date(item.startedAt).toLocaleString('vi-VN')}`}{item.finishedAt && ` · Kết thúc ${new Date(item.finishedAt).toLocaleString('vi-VN')}`}{item.actor && ` · Người xử lý: ${item.actor}`}</p>
            {data.staff && <p>Chi phí: {item.cost === undefined ? 'Chưa có số liệu' : `${item.cost} ${item.costUnit === 'usd' ? 'USD' : 'credit AI'} · ${item.costSource === 'estimated' ? 'ước tính' : 'theo nhà cung cấp'}`}</p>}
            {item.agentVersion && <p>Phiên bản agent: {item.agentVersion}</p>}{item.rejectionReason && <p>Lý do sửa: {item.rejectionReason}</p>}
            {item.error && <p className="text-warn">{item.error}</p>}
            {item.output && <details><summary className="cursor-pointer min-h-8">Xem đầu ra</summary><pre className="whitespace-pre-wrap break-words text-xs">{item.output}</pre></details>}
          </div>)}
        </li>
      })}</ol>
      {!!run.activity?.length && <section aria-label="Nhật ký tự động hóa"><h3 className="text-sm">Nhật ký tự động hóa</h3><ol className="grid gap-2">{run.activity.map(item => <li key={item.id} className="text-xs break-words">{new Date(item.at).toLocaleString('vi-VN')} · {item.text}</li>)}</ol></section>}
      {current && attempt && <div className="flex flex-wrap gap-2">
        {attempt.status === 'pending' && canStart && <Btn disabled={busy} onClick={() => void perform('start')}>Bắt đầu bước</Btn>}
        {attempt.status === 'failed' && data.canManage && <Btn disabled={busy} onClick={() => void perform('retry')}>Chuẩn bị thử lại</Btn>}
        {attempt.status === 'running' && current.kind === 'agent' && data.canManage && <Btn disabled={busy} onClick={() => void perform('sync')}>Đồng bộ lượt chạy</Btn>}
        {((attempt.status === 'waiting_approval' && current.kind !== 'customer_review') || (current.kind === 'deliver' && attempt.status === 'running')) && canApprove && <Btn disabled={busy} onClick={() => void perform('advance')}>Duyệt · Tiếp tục</Btn>}
        {attempt.status === 'waiting_approval' && current.kind !== 'customer_review' && data.canApprove && <><label className="grid gap-1 text-sm w-full">Lý do yêu cầu sửa<textarea value={reason} maxLength={2000} onChange={e => setReason(e.target.value)} className="border border-line rounded p-2 bg-transparent" /></label><Btn disabled={busy} onClick={() => void perform('reject')}>Yêu cầu sửa</Btn></>}
        {current.kind === 'customer_review' && <><a className="text-accent min-h-11 inline-flex items-center" href={data.staff ? `#/admin/viec/${encodeURIComponent(code)}/duyet` : `#/app/don-hang/${encodeURIComponent(code)}/duyet`}>Mở mục Duyệt · Duyệt / Yêu cầu sửa</a>{customer && attempt.status === 'waiting_approval' && <Btn disabled={busy} onClick={() => void perform('sync')}>Đồng bộ quyết định</Btn>}</>}
      </div>}
    </>}
    {busy && <p role="status" className="text-xs">Đang xử lý… Nếu mất kết nối khi chạy AI, hãy làm mới rồi đồng bộ lượt chạy.</p>}
  </section>
}
