import { WorkflowTimeline } from '../../components/WorkflowTimeline'
import { OrderBrandAssistant } from '../../components/OrderBrandAssistant'
import { ProductionAssignment } from '../../components/ProductionPlanning'
import { defaultJobAgent, jobAgentLabel, jobRunEstimate, jobRunEstimateVnd, vietnameseRole } from '../../lib/admin-presentation'
import type { AgentRun } from '@/workos/lib/modules'
import { useEffect, useState, useTransition, type ReactNode } from 'react'
import { OrderAcceptances } from '../../components/OrderAcceptances'
import { ReviewRoundPanel } from '../../components/ReviewRoundPanel'
import { BriefSummary } from '../../components/BriefFields'
import OrderDelivery, { OrderFileList } from '../../components/OrderDelivery'
import { ReviewThreads } from '../../components/ReviewThreads'
import { VersionComparison } from '../../components/VersionComparison'
import { SavedVideoProof } from '../../components/VideoProof'
import { cancelManagedOrder, askManagedOrderInput, answerManagedOrderInput } from '@/workos/actions/commerce'
import { getModules, runAgent, postPartnerOffer, type AgentConfig } from '@/workos/actions/modules'
import { runnableAgents } from '@/workos/lib/agent-availability'
import { updateManagedOrder } from '@/workos/actions/staff'
import { ManualDepositDialog } from '../../components/ManualDepositDialog'
import { JobStepper } from '../../components/JobStepper'
import { ActionMenu, type MenuItem } from '../../ui/ActionMenu'
import { dueBadge } from '../../lib/work-card'
import { findService, personas } from '../../lib/catalog'
import { canTransition } from '../../lib/job-machine'
import { JOB_TABS, jobHref, primaryJobAction, resolveJobTab, type JobPrimaryAction } from '../../lib/job-detail'
import { printOrderReceipt } from '../../lib/receipt'
import { navigate } from '../../router'
import { canStaff, customerName, staffStepIndex, STEPS, useStore, type Order } from '../../store'
import { Btn, ConfirmDialog, Icon, Page, StatusBadge, Tabs, day, vnd, when } from '../../ui'
import { orderStatus } from '../../lib/status'

/** STEPS is customer wording; staff read who acts at each step. */
const staffStepLabel = (label: string) => label === 'Bạn duyệt' ? 'Khách duyệt' : label
const STAFF_STEPS = STEPS.map(staffStepLabel)

export default function JobDetail({ o, tab }: { o: Order; tab?: string }) {
  const { db, hold, resume, cancelOrder, grantRevision, extendDue, syncApp } = useStore()
  const [cancel, setCancel] = useState(false)
  const [deposit, setDeposit] = useState(false)
  const [canceling, startCanceling] = useTransition()
  const [cancelError, setCancelError] = useState('')
  const [updating, startUpdating] = useTransition()
  const [updateError, setUpdateError] = useState('')
  const svc = findService(o.service)!
  const canCancel = o.status === 'awaiting_deposit' || canTransition(o.job, 'cancel')
  const mutate = (action: Parameters<typeof updateManagedOrder>[1], apply: () => void) => startUpdating(async () => {
    setUpdateError('')
    const result = await updateManagedOrder(o.code, action)
    if (!result.ok) { setUpdateError(result.error); return }
    apply()
  })
  const canReadWork = canStaff(db, 'work.read') || canStaff(db, 'work.manage') || canStaff(db, 'approvals.manage')
  const can = { readWork: canReadWork, manageWork: canStaff(db, 'work.manage'), manageFinance: canStaff(db, 'finance.manage') }
  const tabs = JOB_TABS.filter(t => canReadWork || !['duyet', 'tep'].includes(t.slug))
  const requested = resolveJobTab(tab)
  const current = tabs.some(t => t.slug === requested) ? requested : 'tong-quan'
  useEffect(() => {
    if (current !== 'nhat-ky') return
    const event = new URLSearchParams(window.location.hash.split('?')[1] || '').get('event')
    if (event) document.getElementById(event)?.scrollIntoView?.({ block: 'center' })
  }, [current, o.code])
  const reviewer = db.staff.find(m => m.id === o.reviewer)
  const now = Date.now()
  const closed = o.status === 'canceled' || o.status === 'completed'
  const due = dueBadge(o.dueAt, now, closed || ['accepted', 'completed'].includes(o.job))
  const depositDue = Math.max(0, o.price.depositAmount - o.paid)
  const primary = primaryJobAction(o, can)
  const runPrimary = () => {
    if (primary.disabledReason) return
    if (primary.id === 'deposit') { setDeposit(true); return }
    const go = () => primary.anchor && document.getElementById(primary.anchor)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
    if (current !== primary.tab) { navigate(jobHref(o.code, primary.tab)); if (primary.anchor) setTimeout(go, 300) } else go()
  }
  const menu: MenuItem[] = [
    ...(can.manageWork && canTransition(o.job, 'hold') && o.status === 'active' ? [{ id: 'hold', label: 'Tạm dừng việc', disabled: updating, onSelect: () => mutate({ type: 'hold' }, () => hold(o.code)) }] : []),
    ...(can.manageWork && o.job === 'on_hold' ? [{ id: 'resume', label: 'Tiếp tục việc', disabled: updating, onSelect: () => mutate({ type: 'resume' }, () => resume(o.code)) }] : []),
    ...(!closed && canStaff(db, 'work.cancel') ? [{ id: 'revision', label: 'Tặng 1 lượt sửa', disabled: updating, onSelect: () => mutate({ type: 'grant-revision' }, () => grantRevision(o.code)) }] : []),
    ...(!closed && can.manageWork ? [{ id: 'extend', label: 'Gia hạn +1 ngày', disabled: updating, onSelect: () => mutate({ type: 'extend', days: 1 }, () => extendDue(o.code, 1)) }] : []),
    ...(primary.id !== 'deposit' && can.manageFinance && o.status === 'awaiting_deposit' && depositDue > 0 ? [{ id: 'deposit', label: 'Ghi nhận cọc thủ công', onSelect: () => setDeposit(true) }] : []),
    ...(primary.id !== 'review' && canReadWork ? [{ id: 'review', label: 'Mở tab Duyệt', href: jobHref(o.code, 'duyet') }] : []),
    ...(canStaff(db, 'customers.read') ? [{ id: 'customer', label: 'Hồ sơ khách', href: `#/admin/khach-hang/${encodeURIComponent(o.customer)}` }] : []),
    ...(o.quoteCode ? [{ id: 'quote', label: `Báo giá ${o.quoteCode}`, href: `#/admin/bao-gia/${encodeURIComponent(o.quoteCode)}` }] : []),
    ...(canCancel && canStaff(db, 'work.cancel') && o.status !== 'canceled' ? [{ id: 'cancel', label: 'Hủy việc…', danger: true, onSelect: () => setCancel(true) }] : []),
  ]
  const summary: [string, ReactNode][] = [
    ['Khách', canStaff(db, 'customers.read') ? <a className="text-accent hover:underline" href={`#/admin/khach-hang/${encodeURIComponent(o.customer)}`}>{customerName(db, o.customer)}</a> : customerName(db, o.customer)],
    ['Phụ trách', reviewer?.name ?? <span className="text-warn-ink">Chưa phân công</span>],
    ['Trợ lý AI', personas[svc.agent].name],
    ['Hạn giao', <span className="inline-flex flex-wrap items-center gap-1.5">{day(o.dueAt)}{due && <StatusBadge tone={due.tone}>{due.label}</StatusBadge>}</span>],
    ['Phiên bản', o.version > 0 ? `Bản ${o.version}` : 'Chưa có bản nháp'],
    ['Lượt sửa', `${o.revisionsUsed} / ${o.includedRevisions + o.extraRevisions}`],
    ['Giá trị', vnd(o.price.total)],
    ['Đã thu', <span>{vnd(o.paid)}{o.price.total - o.paid > 0 && o.status !== 'canceled' && <span className="text-ink-3"> · còn {vnd(o.price.total - o.paid)}</span>}</span>],
  ]
  return (
    <Page max={1280}>
      <header aria-label="Thông tin việc" className="sticky top-[53px] max-md:top-14 z-20 -mx-8 max-md:-mx-4 -mt-7 max-md:-mt-4 px-8 max-md:px-4 pt-4 max-md:pt-3 pb-3 bg-background/95 backdrop-blur border-b border-line grid gap-3">
        <div className="flex items-start gap-4 max-md:gap-2 min-w-0">
          <div className="min-w-0 flex-1 grid gap-1">
            <p className="font-mono text-xs text-ink-3">{o.code}</p>
            <h1 className="text-xl max-md:text-base leading-tight truncate">{vietnameseRole(svc.name)} · {o.brand}</h1>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-3">
              <StatusBadge {...orderStatus(o)} />
              <span className="max-sm:hidden">Khách: <span className="text-ink-2">{customerName(db, o.customer)}</span></span>
              <span>Phụ trách: <span className={reviewer ? 'text-ink-2' : 'text-warn-ink'}>{reviewer?.name ?? 'Chưa phân công'}</span></span>
              {due && <span className="inline-flex items-center gap-1">Hạn {day(o.dueAt)} <StatusBadge tone={due.tone}>{due.label}</StatusBadge></span>}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0 max-md:hidden">
            <Btn kind="primary" disabled={!!primary.disabledReason} title={primary.disabledReason ?? primary.hint} aria-describedby={primary.disabledReason || primary.hint ? 'job-primary-reason' : undefined} onClick={runPrimary}>{primary.id === 'ai' && <Icon name="spark" size={14} />}{primary.label}</Btn>
            <ActionMenu label="Thao tác khác" items={menu} />
          </div>
        </div>
        {(primary.disabledReason || primary.hint) && <p id="job-primary-reason" className="text-xs text-warn-ink">{primary.disabledReason ?? primary.hint}</p>}
        {o.status !== 'canceled' ? <JobStepper steps={STAFF_STEPS} current={staffStepIndex(o)} /> : <p className="text-ui text-danger-ink">Việc đã hủy.</p>}
        {updateError && <p role="alert" className="text-xs text-danger-ink">{updateError}</p>}
      </header>
      {canReadWork || canStaff(db, 'orders.read') ? <OrderAcceptances key={o.code} code={o.code} staff /> : null}
      <Tabs label="Chi tiết việc" value={current} items={tabs.map(t => ({ id: t.slug, label: t.label, href: jobHref(o.code, t.slug) }))} />
      <div className={current === 'tong-quan' ? 'grid grid-cols-[minmax(0,1fr)_300px] max-lg:grid-cols-1 gap-5 items-start' : 'min-w-0'}>
      <section aria-label={tabs.find(t => t.slug === current)?.label} className="grid gap-3 min-w-0 content-start">
        {current === 'tong-quan' && <>
          {canReadWork && <ProductionAssignment key={o.code} code={o.code} onSaved={syncApp} />}
          {canReadWork && <WorkflowTimeline key={'workflow:' + o.code} code={o.code} />}
          {o.input && <section className="border border-line rounded-r2 p-3 text-sm grid gap-1"><h3 className="font-medium">Hỏi/đáp khách hàng</h3><p>{o.input.q}</p><p className="text-ink-2">{o.input.a ?? 'Chưa có câu trả lời.'}</p></section>}
          {canStaff(db, 'work.manage') && <OrderExecutionPanel key={o.code} o={o} />}
        </>}
        {current === 'brief' && <>
          <BriefSummary form={o.briefFormSnapshot} answers={o.briefAnswers} fallback={o.style} orderCode={o.code} />
          <section className="border border-line rounded-r p-3"><h3 className="text-sm">Thương hiệu · bản chốt khi tạo đơn</h3><p className="text-sm whitespace-pre-wrap mt-2">{o.brandDigest || 'Chưa có bản tóm tắt thương hiệu.'}</p></section>
        </>}
        {current === 'duyet' && <>
          {o.rejectNote && <p className="text-sm bg-warn/10 rounded-r p-3">Lần trả gần nhất: {o.rejectNote}</p>}
          <OrderBrandAssistant key={o.code} code={o.code} customer={o.customer} canManage={canStaff(db, 'work.manage')} checkOnly />
          <ReviewRoundPanel o={o} staff />
          <VersionComparison code={o.code} version={o.version} />
          {o.service === 'video' && <SavedVideoProof o={o} />}
          <ReviewThreads o={o} role="owner" readOnly={!canStaff(db, 'work.manage')} />
        </>}
        {current === 'tep' && (canStaff(db, 'work.manage') ? <OrderDelivery o={o} /> : <><OrderFileList o={o} kind="preview" /><OrderFileList o={o} kind="original" /></>)}
        {current === 'thanh-toan' && <JobPayments o={o} />}
        {current === 'nhat-ky' && <section><h3 className="text-sm mb-3">Nhật ký đơn hàng</h3>
          {!o.events.length && <p className="text-sm text-ink-3">Chưa có diễn biến.</p>}
          <ol className="grid gap-3">{o.events.slice().reverse().map(e => <li key={e.id} id={e.id} className="grid grid-cols-[100px_1fr] gap-3 text-sm rounded-r border border-line p-2"><time className="text-xs text-ink-3">{when(e.t)}</time><p>{e.internal && <span className="text-xs text-ink-3">Nội bộ · </span>}{e.text}</p></li>)}</ol>
        </section>}
      </section>
      {current === 'tong-quan' && <aside aria-label="Tóm tắt việc" className="lg:sticky lg:top-[220px] grid gap-3">
        <dl className="border border-line rounded-r2 bg-white divide-y divide-line text-ui">{summary.map(([k, v]) => <div key={k} className="grid grid-cols-[96px_minmax(0,1fr)] gap-2 px-3 py-2.5"><dt className="text-ink-3">{k}</dt><dd className="min-w-0 [overflow-wrap:anywhere]">{v}</dd></div>)}</dl>
      </aside>}
      </div>
      <JobMobileBar o={o} primary={primary} onPrimary={runPrimary} menu={menu} />
      {deposit && <ManualDepositDialog orderCode={o.code} quoteCode={o.quoteCode || undefined} amount={depositDue} onClose={() => setDeposit(false)} />}
      {cancel && (
        <ConfirmDialog danger title={`Hủy việc ${o.code}?`} confirmLabel="Hủy việc" cancelLabel="Giữ lại" busy={canceling} error={cancelError || undefined}
          acknowledge="Tôi hiểu việc hủy không hoàn tác được."
          onClose={() => setCancel(false)}
          onConfirm={() => startCanceling(async () => {
            setCancelError('')
            const result = await cancelManagedOrder(o.code)
            if (!result.ok) { setCancelError(result.error); return }
            cancelOrder(o.code, 'Studio hủy việc', 'owner')
            await syncApp()
            setCancel(false)
          })}>
          <p>{o.paid > 0 ? `Khách đã trả ${vnd(o.paid)} — cần ghi nhận hoàn tiền thủ công qua cổng thanh toán.` : 'Đơn chưa có thanh toán.'}</p>
        </ConfirmDialog>
      )}
    </Page>
  )
}

/** Phones: the primary action and the "Thao tác khác" menu stay in a bar above the bottom tabs. */
function JobMobileBar({ o, primary, onPrimary, menu }: { o: Order; primary: JobPrimaryAction; onPrimary: () => void; menu: MenuItem[] }) {
  return <>
    <div aria-hidden="true" className="md:hidden h-14" />
    <nav aria-label="Thao tác nhanh" className="md:hidden fixed inset-x-0 z-30 bottom-[calc(60px+env(safe-area-inset-bottom))] bg-white/95 backdrop-blur border-t border-line px-3 py-2 flex items-center gap-2">
      <div className="min-w-0 flex-1 grid"><span className="font-mono text-2xs text-ink-3 truncate">{o.code}</span><span className="text-xs truncate">{vnd(o.price.total)} · đã thu {vnd(o.paid)}</span></div>
      <ActionMenu label="Thao tác khác" items={menu} />
      <Btn kind="primary" onClick={onPrimary} className="whitespace-nowrap">{primary.label}</Btn>
    </nav>
  </>
}

function JobPayments({ o }: { o: Order }) {
  const { db } = useStore()
  const [error, setError] = useState('')
  const payments = db.payments.filter(p => p.orderCode === o.code)
  const canReadPayments = canStaff(db, 'finance.read') || canStaff(db, 'finance.manage')
  return <section className="grid gap-4" aria-label="Thanh toán đơn hàng">
    <dl className="grid grid-cols-3 max-sm:grid-cols-1 gap-3 text-sm">{[
      ['Tổng đơn', vnd(o.price.total)], ['Đã thu', vnd(o.paid)], ['Còn lại', vnd(Math.max(0, o.price.total - o.paid))],
    ].map(([label, value]) => <div key={label}><dt className="text-ink-3">{label}</dt><dd>{value}</dd></div>)}</dl>
    {(['deposit', 'final'] as const).map(kind => {
      const list = payments.filter(p => p.kind === kind)
      return <section key={kind}><h3 className="text-sm">{kind === 'deposit' ? 'Đặt cọc' : 'Thanh toán cuối'}</h3>
        <p className="text-sm">{kind === 'deposit' ? (o.status === 'canceled' ? 'Đơn đã hủy' : o.status === 'awaiting_deposit' ? 'Chờ đủ cọc' : 'Đã nhận cọc') : (o.paid >= o.price.total && o.price.total > 0 ? 'Đã thu đủ' : o.status === 'awaiting_final' ? 'Chờ thanh toán cuối' : 'Chưa thu đủ')}</p>
        {!canReadPayments && <p className="text-xs text-ink-3">Cần quyền tài chính để xem giao dịch chi tiết.</p>}
        {canReadPayments && !list.length && <p className="text-sm text-ink-3">{kind === 'deposit' && o.status !== 'awaiting_deposit' && o.paid > 0 ? 'Đã ghi nhận trong tổng đã thu; chưa có giao dịch chi tiết.' : 'Chưa có yêu cầu thanh toán.'}</p>}
        <ul>{list.map(p => <li key={p.id} className="flex flex-wrap gap-3 border-b border-line py-3 text-sm"><span className="font-mono">{p.ref}</span><span>{vnd(p.amount)}</span><span>{p.status === 'paid' ? 'Đã nhận' : p.status === 'pending' ? 'Chờ thanh toán' : 'Hết hạn'}</span><time className="text-ink-3">{when(p.paidAt ?? p.createdAt)}</time></li>)}</ul>
      </section>
    })}
    <Btn disabled={o.paid <= 0} onClick={() => { setError(''); void printOrderReceipt(o.code).catch(e => setError(e instanceof Error ? e.message : 'Không mở được biên nhận.')) }}><Icon name="file" />Mở biên nhận thanh toán</Btn>
    {error && <p role="alert" className="text-sm text-warn">{error}</p>}
  </section>
}

function OrderExecutionPanel({ o }: { o: Order }) {
  const { db, syncApp } = useStore()
  const svc = findService(o.service)!
  const [agents, setAgents] = useState<AgentConfig[]>([])
  const [selectedAgent, setSelectedAgent] = useState('')
  const [runs, setRuns] = useState<AgentRun[]>([])
  const [costCaps, setCostCaps] = useState<Record<string, number>>({})
  const [prompt, setPrompt] = useState(`${svc.name} · ${o.brand}\nBrief: ${o.style}`)
  const [agentOutput, setAgentOutput] = useState('')
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [askOpen, setAskOpen] = useState(false)
  const [outOpen, setOutOpen] = useState(false)
  const [budget, setBudget] = useState(Math.max(100_000, Math.round(o.price.total * 0.5)))
  const [days, setDays] = useState(Math.max(1, svc.slaDays || 2))
  const [busy, startBusy] = useTransition()
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')
  const [costRevision, setCostRevision] = useState(0)
  const [usdVndRate, setUsdVndRate] = useState<number | undefined>(undefined)
  const [confirmRun, setConfirmRun] = useState(false)

  useEffect(() => {
    let alive = true
    getModules().then((res) => {
      if (!alive || !res?.agents) return
      const active = runnableAgents(res.agents, res.runtimes ?? [])
      setAgents(active)
      setSelectedAgent(defaultJobAgent(active, o.job, o.service, { id: svc.agent, name: personas[svc.agent].name }, res.agentDefaults))
      setRuns(res.runs ?? [])
      setCostCaps(res.runCostCapsUsd ?? {})
      setUsdVndRate(res.spend?.usdVndRate)
    }).catch(() => undefined)
    return () => { alive = false }
  }, [o.code, o.job, o.service, svc.agent])

  const run = () => startBusy(async () => {
            setErr(''); setMsg(''); setAgentOutput('')
            try {
              const res = await runAgent({ agent: selectedAgent, input: prompt.trim(), orderCode: o.code })
              if (res.output) {
                setAgentOutput(res.output)
                setRuns(previous => [...previous.filter(run => run.id !== res.id), res])
                setMsg('Trợ lý AI đã hoàn thành bản nháp.')
              } else if (res.error) {
                setErr(res.error)
              }
            } catch (e) {
              setErr(e instanceof Error ? e.message : 'Không chạy được trợ lý AI.')
            } finally { setCostRevision(value => value + 1) }
          })
  const estimate = jobRunEstimate(runs, selectedAgent, costCaps[selectedAgent])
  const estimateVnd = jobRunEstimateVnd(runs, selectedAgent, costCaps[selectedAgent], usdVndRate)
  const canPartner = canStaff(db, 'partners.manage') && ['logo', 'post', 'video', 'landing'].includes(o.service)

  return (
    <section id="job-ai" aria-label="Trợ lý AI và điều phối" className="scroll-mt-48 grid gap-3 border border-line rounded-r2 p-3.5 text-[13px] bg-white">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Thực thi trợ lý AI & Điều phối</h3>
        <Btn size="s" kind="primary" onClick={() => navigate('/admin/trung-tam-agent')}>Trung tâm trợ lý AI</Btn>
      </div>

      <OrderBrandAssistant code={o.code} customer={o.customer} canManage revision={String(costRevision)} />
      {err && <p role="alert" className="text-xs text-warn bg-warn/10 rounded px-2.5 py-1.5">{err}</p>}
      {msg && <p role="status" className="text-xs text-ok bg-ok/10 rounded px-2.5 py-1.5">{msg}</p>}

      {o.job === 'input_required' && o.input ? (
        <div className="grid gap-2 bg-accent/5 border border-accent/20 rounded-r p-3">
          <p><b className="text-xs">Đang chờ khách trả lời:</b> {o.input.q}</p>
          <p className="text-xs text-ink-3">Đã gửi {when(o.input.t)}</p>
          <form className="flex gap-2" onSubmit={(e) => {
            e.preventDefault()
            if (!answer.trim() || busy) return
            startBusy(async () => {
              setErr(''); setMsg('')
              const res = await answerManagedOrderInput(o.code, answer.trim())
              if (!res.ok) { setErr(res.error); return }
              setAnswer('')
              await syncApp()
              setMsg('Đã ghi nhận câu trả lời và tiếp tục đơn.')
            })
          }}>
            <input value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Trả lời thay khách (qua SĐT/Zalo)…" className="flex-1 h-8 px-2 border border-line rounded-r bg-white outline-none focus:border-accent" />
            <Btn size="s" kind="primary" type="submit" disabled={!answer.trim() || busy}>Lưu</Btn>
          </form>
        </div>
      ) : o.status === 'active' && (
        <div className="grid gap-2">
          {askOpen ? (
            <form className="grid gap-2 bg-soft rounded-r p-2.5" onSubmit={(e) => {
              e.preventDefault()
              if (!question.trim() || busy) return
              startBusy(async () => {
                setErr(''); setMsg('')
                const res = await askManagedOrderInput(o.code, question.trim())
                if (!res.ok) { setErr(res.error); return }
                setQuestion(''); setAskOpen(false)
                await syncApp()
                setMsg('Đã gửi câu hỏi tới trang đơn hàng của khách.')
              })
            }}>
              <label className="text-xs text-ink-3 font-medium">Câu hỏi cần khách bổ sung thông tin:</label>
              <input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="VD: Bạn muốn dùng tông màu ấm hay tối giản hiện đại ạ?" className="h-8 px-2 border border-line rounded-r bg-white outline-none focus:border-accent" />
              <div className="flex gap-2 justify-end">
                <Btn size="s" kind="plain" type="button" onClick={() => setAskOpen(false)}>Hủy</Btn>
                <Btn size="s" kind="primary" type="submit" disabled={!question.trim() || busy}>Gửi câu hỏi</Btn>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap gap-2">
              <Btn size="s" onClick={() => setAskOpen(true)}><Icon name="chat" size={13} /> Hỏi thêm thông tin khách</Btn>
              {canPartner && !outOpen && <Btn size="s" onClick={() => setOutOpen(true)}>Đăng lên sàn Đối tác</Btn>}
            </div>
          )}
        </div>
      )}

      {outOpen && canPartner && (
        <div className="grid gap-2 border-t border-line pt-2.5">
          <div className="flex gap-2 items-center flex-wrap">
            <span className="text-ink-3 text-xs">Thù lao</span>
            <input inputMode="numeric" value={budget.toLocaleString('vi-VN')} onChange={(e) => setBudget(Number(e.target.value.replace(/\D/g, '')) || 0)} className="h-8 w-28 px-2 border border-line rounded-r font-mono text-right" />
            <span className="text-ink-3 text-xs">Hạn</span>
            <input type="number" min={1} max={30} value={days} onChange={(e) => setDays(Math.max(1, Number(e.target.value)))} className="h-8 w-14 px-2 border border-line rounded-r font-mono" />
            <span className="text-ink-3 text-xs">ngày</span>
          </div>
          <p className="text-xs text-ink-3">Brief gửi đối tác tự động ẩn SĐT/email khách. Biên gộp còn {vnd(Math.max(0, o.price.total - budget))}.</p>
          <div className="flex gap-2 justify-end">
            <Btn size="s" kind="plain" onClick={() => setOutOpen(false)}>Hủy</Btn>
            <Btn size="s" kind="primary" disabled={busy || budget < 100_000} onClick={() => startBusy(async () => {
              setErr(''); setMsg('')
              try {
                const cleanBrief = o.style.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[ẩn email]').replace(/\b0\d{8,10}\b/g, '[ẩn SĐT]')
                await postPartnerOffer({
                  orderCode: o.code,
                  title: `${svc.name} · ${o.brand}`.slice(0, 150),
                  brief: cleanBrief.length >= 10 ? cleanBrief : `${svc.name} cho thương hiệu ${o.brand}: ${cleanBrief}`,
                  service: o.service,
                  budget,
                  dueAt: new Date(Date.now() + days * 86_400_000).toISOString(),
                })
                setOutOpen(false)
                setMsg('Đã đăng công việc lên sàn Đối tác.')
              } catch (e) {
                setErr(e instanceof Error ? e.message : 'Không đăng được lên sàn đối tác.')
              }
            })}>Đăng việc</Btn>
          </div>
        </div>
      )}

      {o.status === 'active' && agents.length > 0 && (
        <div className="grid gap-2 border-t border-line pt-2.5">
          <label className="grid gap-1 text-xs text-ink-3">
            Giao trợ lý AI xử lý đơn
            <select aria-label="Giao trợ lý AI xử lý đơn" value={selectedAgent} onChange={(e) => setSelectedAgent(e.target.value)} className="h-8 border border-line rounded-r bg-white px-2 text-[13px] text-ink">
              <option value="">Chọn trợ lý AI phù hợp</option>
              {agents.map((a) => <option key={a.id} value={a.id}>{jobAgentLabel(a)}</option>)}
            </select>
          </label>
          <textarea value={prompt} onChange={(e) => setPrompt(e.target.value)} rows={2} className="border border-line rounded-r p-2 text-xs bg-white outline-none focus:border-accent resize-none" />
          <div className="flex flex-wrap items-center gap-2">
          <Btn size="s" kind="primary" disabled={busy || !selectedAgent || !prompt.trim()} onClick={() => setConfirmRun(true)}><Icon name="spark" size={13} /> {busy ? 'Trợ lý AI đang xử lý…' : 'Chạy trợ lý AI cho đơn này…'}</Btn>
          <p className="text-xs text-ink-3">{estimate}{estimateVnd && <> · {estimateVnd} theo tỷ giá tham khảo</>}</p></div>
          {!selectedAgent && <p role="status" className="text-xs text-warn">Chưa có trợ lý phù hợp giai đoạn. Hãy chọn trợ lý hoặc cấu hình tại Trung tâm trợ lý AI.</p>}
          {agentOutput && (
            <details open className="bg-side border border-line rounded-r p-2.5 text-xs">
              <summary className="cursor-pointer font-medium text-accent">Kết quả trợ lý AI sinh ra</summary>
              <pre className="mt-2 whitespace-pre-wrap break-words font-sans text-[13px] text-ink max-h-56 overflow-auto">{agentOutput}</pre>
            </details>
          )}
        </div>
      )}
      {confirmRun && <ConfirmDialog title="Chạy trợ lý AI cho đơn này?" confirmLabel="Chạy trợ lý AI" cancelLabel="Để sau" onClose={() => setConfirmRun(false)} onConfirm={() => { setConfirmRun(false); run() }}>
        <p>Trợ lý: <b>{agents.find(a => a.id === selectedAgent) ? jobAgentLabel(agents.find(a => a.id === selectedAgent)!) : selectedAgent}</b></p>
        <p>Chi phí dự kiến: {estimate}</p>
        {estimateVnd && <p>Quy đổi: {estimateVnd} (tỷ giá tham khảo trong Cài đặt).</p>}
        <p className="text-xs text-ink-3">Chi phí thực tế ghi vào sổ chi phí AI của đơn sau khi chạy xong.</p>
      </ConfirmDialog>}
    </section>
  )
}
