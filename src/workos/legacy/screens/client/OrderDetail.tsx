import { ReviewUnread } from '../../components/ReviewUnread'
import { ReviewThreads } from '../../components/ReviewThreads'
import { WorkflowTimeline } from '../../components/WorkflowTimeline'
import PostCompletion from '../../components/PostCompletion'
import { LifecycleStepper, lifecycleState } from '../../components/LifecycleStepper'
import Revise from './Revise'
import { VersionComparison } from '../../components/VersionComparison'
import { BriefSummary } from '../../components/BriefFields'
import { useState, useTransition } from 'react'
import { OrderAcceptances } from '../../components/OrderAcceptances'
import { OrderFileList } from '../../components/OrderDelivery'
import { printOrderReceipt } from '../../lib/receipt'
import { cancelManagedOrder, answerManagedOrderInput } from '@/workos/actions/commerce'
import { findService, personas } from '../../lib/catalog'
import { navigate } from '../../router'
import { orderLabel, revisionsLeft, useStore, useMine, type Order } from '../../store'
import { Artwork } from '../../components/Artwork'
import { AIBadge, Avatar, Bar, Btn, DetailLayout, Empty, Icon, Modal, Page, PageHead, StatusDot, Tabs, day, vnd, when } from '../../ui'

type Tab = 'tien-do' | 'duyet' | 'thanh-toan' | 'tep'

export default function OrderDetail({ code, tab = 'tien-do' }: { code: string; tab?: string }) {
  const db = useMine()
  const { syncApp, appLoading, appLoadError } = useStore()
  const o = db.orders.find((x) => x.code === code)
  const [cancel, setCancel] = useState(false)
  const [canceling, startCanceling] = useTransition()
  const [cancelError, setCancelError] = useState('')
  if (!o && appLoading) return <Page><p role="status">Đang tải đơn…</p></Page>
  if (!o && appLoadError) return <Page><p role="alert">{appLoadError}</p><Btn onClick={() => void syncApp().catch(() => undefined)}>Thử lại</Btn></Page>
  if (!o) return <Page><PageHead title="Không tìm thấy đơn" back={() => navigate('/app/don-hang')} /></Page>
  const current = findService(o.service)
  const svc = o.packageSnapshot ? { ...current, name: o.packageSnapshot.name } : current
  const s = orderLabel(o)
  const normalized = ['sua', 'ban-nhap'].includes(tab) ? 'duyet' : tab
  const t = (['tien-do', 'duyet', 'thanh-toan', 'tep'].includes(normalized) ? normalized : 'tien-do') as Tab
  const kind = o.status === 'awaiting_deposit' ? 'deposit' : o.status === 'awaiting_final' ? 'final' : o.job === 'client_review' ? 'revision' : undefined
  const payment = db.payments.filter(p => p.orderCode === o.code && p.kind === kind && p.status !== 'paid').sort((first, second) => second.createdAt - first.createdAt)[0]
  const pending = payment?.status === 'pending' && payment.expiresAt > Date.now() ? payment : undefined
  const go = (x: Tab) => navigate(`/app/don-hang/${o.code}${x === 'tien-do' ? '' : '/' + x}`)

  return (
    <Page>
      <DetailLayout back={() => navigate('/app/don-hang')} title={`${svc.name} · ${o.brand}`}
        status={<span className="inline-flex items-center gap-3 flex-wrap"><span className="font-mono">{o.code}</span><StatusDot status={s.tone}>{s.label}</StatusDot><span>hạn giao {day(o.dueAt)}</span></span>}
      >
      <div className="flex flex-wrap gap-2 mb-4">
          {o.job === 'client_review' && t !== 'duyet' && <Btn kind="primary" onClick={() => go('duyet')}>Xem bản nháp v{o.version} <Icon name="arrow" size={14} /></Btn>}
          {pending && <Btn kind="primary" onClick={() => navigate(`/app/thanh-toan/${pending.id}`)}>Thanh toán {vnd(pending.amount)}</Btn>}
          {o.status === 'completed' && t !== 'tep' && <Btn kind="primary" onClick={() => go('tep')}>Tải tệp gốc</Btn>}
      </div>

      <LifecycleStepper order={o} />
      <OrderAcceptances key={o.code} code={o.code} />
      {o.status === 'completed' && <PostCompletion key={o.code} code={o.code} />}

      {o.packageSnapshot && <section className="border border-line rounded-r2 p-4 mb-4 text-sm grid gap-2" aria-label="Gói đã chốt">
        <h2>{o.packageSnapshot.name} · {vnd(o.packageSnapshot.price)}</h2>
        <p>{o.packageSnapshot.includedRevisions} lượt sửa · Mục tiêu {o.packageSnapshot.slaDays} ngày · Cọc {o.packageSnapshot.depositPct}%</p>
        <ul className="list-disc pl-5">{o.packageSnapshot.deliverables.map(d => <li key={d}>{d}</li>)}</ul>
      </section>}
      <Banner o={o} hasPayment={Boolean(payment)} onPay={() => navigate(payment ? `/app/thanh-toan/${payment.id}` : '/app/chat')} onCancel={() => setCancel(true)} />

      <div className="grid gap-6">
        <Tabs<Tab> value={t} onChange={go} items={[
          { id: 'tien-do', label: 'Tiến độ' },
          { id: 'duyet', label: <>Duyệt {o.job === 'client_review' && <span role="img" aria-label="Cần bạn duyệt" className="inline-block size-1.5 rounded-full bg-accent" />}</> },
          { id: 'tep', label: 'Tệp' },
          { id: 'thanh-toan', label: 'Thanh toán' },
        ]} />
        {t === 'tien-do' && <><WorkflowTimeline key={o.code} code={o.code} /><Progress o={o} /></>}
        {t === 'duyet' && <Revise key={`${o.code}:${o.version}`} code={o.code} embedded />}
        {t === 'thanh-toan' && <Payments o={o} />}
        {t === 'tep' && <Files o={o} />}
      </div>

      {cancel && (
        <Modal title="Hủy đơn này?" onClose={() => setCancel(false)}>
          <p className="text-[13px] text-ink-2">Đơn chưa thanh toán cọc nên bạn không mất phí. Báo giá {o.quoteCode} sẽ không dùng được nữa.</p>
          {cancelError && <p role="alert" className="text-xs text-warn">{cancelError}</p>}
          <div className="flex gap-2 justify-end"><Btn onClick={() => setCancel(false)} disabled={canceling}>Giữ đơn</Btn><Btn kind="primary" disabled={canceling} onClick={() => startCanceling(async () => {
            setCancelError('')
            try {
              const result = await cancelManagedOrder(o.code)
              if (!result.ok) { setCancelError(result.error); return }
              void syncApp().catch(() => undefined)
              setCancel(false)
            } catch { setCancelError('Chưa xác nhận được việc hủy. Bạn hãy kiểm tra lại trạng thái đơn.') }
          })}>{canceling ? 'Đang hủy…' : 'Hủy đơn'}</Btn></div>
        </Modal>
      )}
      </DetailLayout>
    </Page>
  )
}

function Banner({ o, hasPayment, onPay, onCancel }: { o: Order; hasPayment: boolean; onPay: () => void; onCancel: () => void }) {
  const base = 'flex items-center gap-3 px-4 py-3 rounded-r2 text-[13px] max-sm:flex-wrap'
  if (o.status === 'awaiting_deposit') return <div className={`${base} bg-warn/10 text-ink`}><Icon name="card" className="text-warn" /><p className="flex-1">Đơn sẽ bắt đầu ngay khi studio nhận cọc <b>{vnd(o.price.depositAmount)}</b>.</p>{o.paid === 0 && <Btn size="s" onClick={onCancel}>Hủy đơn</Btn>}<Btn size="s" kind="primary" onClick={onPay}>{hasPayment ? 'Thanh toán cọc' : 'Nhắn Studio về khoản cọc'}</Btn></div>
  if (o.status === 'awaiting_final') return <div className={`${base} bg-warn/10`}><Icon name="card" className="text-warn" /><p className="flex-1">Bạn đã duyệt bản v{o.version}. Thanh toán phần còn lại <b>{vnd(o.price.total - o.paid)}</b> để mở tệp gốc.</p><Btn size="s" kind="primary" onClick={onPay}>{hasPayment ? 'Thanh toán' : 'Nhắn Studio về thanh toán'}</Btn></div>
  if (o.job === 'input_required' && o.input) return <AskBox o={o} />
  if (o.job === 'on_hold') return <div className={`${base} bg-soft`}><Icon name="clock" /><p className="flex-1">Studio tạm dừng đơn này. Chuyên viên sẽ liên hệ với bạn.</p></div>
  if (o.status === 'canceled') return <div className={`${base} bg-soft text-ink-2`}><Icon name="x" /><p className="flex-1">Đơn đã hủy — {o.cancelReason}</p></div>
  return null
}

function AskBox({ o }: { o: Order }) {
  const { answerInput, syncApp } = useStore()
  const [ans, setAns] = useState('')
  const [sent, setSent] = useState(false)
  const [saving, startSaving] = useTransition()
  const [err, setErr] = useState('')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!ans.trim() || saving) return
    startSaving(async () => {
      setErr('')
      const res = await answerManagedOrderInput(o.code, ans.trim())
      if (!res.ok) {
        setErr(res.error)
        return
      }
      answerInput(o.code, ans.trim())
      setSent(true)
      await syncApp()
    })
  }

  return (
    <div className="grid gap-2.5 px-4 py-3.5 rounded-r2 bg-accent/5 border border-accent/30 text-[13px]">
      <p className="flex gap-2">
        <Icon name="chat" className="text-accent flex-none mt-0.5" />
        <span>
          <b>Trợ lý cần thêm thông tin</b> · {when(o.input!.t)}
          <span className="block text-ink-2 mt-1 font-medium">{o.input!.q}</span>
        </span>
      </p>
      {o.input!.a || sent ? (
        <div className="border-t border-accent/20 pt-2 text-ink-2">
          <span className="text-xs text-ink-3 block">Câu trả lời của bạn:</span>
          <p className="font-medium text-ink">{o.input!.a || ans}</p>
          <span className="text-xs text-ok mt-1 inline-flex items-center gap-1">
            <Icon name="check" size={12} /> Đã chuyển thông tin tới Trợ lý. Trợ lý đang tiếp tục công việc.
          </span>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="grid gap-2 border-t border-accent/20 pt-2.5">
          <label htmlFor={`ask-ans-${o.code}`} className="text-xs text-ink-3 font-medium">Nhập câu trả lời của bạn cho agent:</label>
          <textarea
            id={`ask-ans-${o.code}`}
            value={ans}
            onChange={(e) => setAns(e.target.value)}
            rows={2}
            placeholder="Ví dụ: Bạn muốn dùng ảnh thật của quán đã gửi qua Zalo / dùng phong cách tối giản..."
            className="w-full border border-line rounded-r p-2 text-[13px] bg-white outline-none focus:border-accent resize-none"
          />
          {err && <p role="alert" className="text-xs text-warn">{err}</p>}
          <div className="flex justify-end gap-2">
            <Btn type="submit" kind="primary" size="s" disabled={!ans.trim() || saving}>
              <Icon name="paperplane" size={13} /> {saving ? 'Đang gửi…' : 'Gửi câu trả lời'}
            </Btn>
          </div>
        </form>
      )}
    </div>
  )
}

function Progress({ o }: { o: Order }) {
  const svc = findService(o.service)
  const cur = lifecycleState(o).current
  const events = o.events.filter((e) => !e.internal).slice().reverse()
  const queued = o.status === 'active' && ['queued', 'offered', 'assigned'].includes(o.job)
  const working = o.status === 'active' && ['running', 'submitted', 'qc_review', 'revision_requested'].includes(o.job)
  return (
    <div className="grid gap-8">
      {o.plan && (
        <section className="border border-line rounded-r2 p-4 grid gap-2.5">
          <div className="flex items-baseline gap-2"><h2 className="text-sm">Kế hoạch thực hiện</h2><span className="text-xs text-ink-3 ml-auto">{o.plan.status === 'pending' ? 'Chuyên viên đang duyệt — sẽ bắt đầu ngay sau khi duyệt' : `Chuyên viên đã duyệt ${when(o.plan.approvedAt ?? o.plan.createdAt)}`}</span></div>
          <ol className="grid gap-1.5">
            {o.plan.steps.map((s, i) => {
              const doneN = o.plan!.status === 'approved' ? (['completed', 'accepted', 'client_review', 'pending_approval', 'qc_review', 'submitted'].includes(o.job) ? o.plan!.steps.length : Math.floor((o.progress / 100) * o.plan!.steps.length)) : 0
              const st = i < doneN ? 'done' : i === doneN && o.plan!.status === 'approved' && o.job === 'running' ? 'now' : 'todo'
              return <li key={s.id} className="flex items-center gap-2.5 text-[13px]"><span className={`size-[18px] rounded-full grid place-items-center flex-none border ${st === 'done' ? 'bg-accent border-accent text-white' : st === 'now' ? 'border-accent live' : 'border-line'}`}>{st === 'done' ? <Icon name="check" size={11} /> : <span className="font-mono text-[10px] text-ink-3">{i + 1}</span>}</span><span className={st === 'todo' ? 'text-ink-3' : ''}>{s.title}</span></li>
            })}
          </ol>
          {o.plan.note && <p className="text-xs text-ink-3">Ghi chú chuyên viên: {o.plan.note}</p>}
        </section>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)_300px] gap-10 max-lg:grid-cols-1 max-lg:gap-7">
        <section>
          <div className="flex items-baseline gap-2 mb-3">
            <h2 className="text-sm">Diễn biến</h2>
            {o.status === 'active' && o.job !== 'completed' && <span className="inline-flex items-center gap-1.5 text-xs text-ink-3 ml-auto"><span className="size-1.5 rounded-full bg-ok" /> Cập nhật trực tiếp</span>}
          </div>
          <ol>
            {working && (
              <li className="grid grid-cols-[28px_1fr] gap-3 pb-5 enter">
                <Avatar id={o.job === 'qc_review' || o.job === 'submitted' ? 'lan' : svc.agent} size={28} />
                <div className="pt-1"><p className="text-sm text-ink-2 inline-flex items-center gap-2">{o.job === 'qc_review' || o.job === 'submitted' ? 'Lan đang kiểm tra chất lượng' : `${personas[svc.agent].name} đang làm`}<span className="typing inline-flex gap-1"><i /><i /><i /></span></p></div>
              </li>
            )}
            {queued && (
              <li className="grid grid-cols-[28px_1fr] gap-3 pb-5">
                <span className="size-7 rounded-full border border-dashed border-idle grid place-items-center text-ink-3"><Icon name="clock" size={14} /></span>
                <div className="pt-1"><p className="text-sm font-medium">Đang xếp hàng</p><p className="text-[13px] text-ink-3">{personas[svc.agent].name} sẽ nhận việc trong ít phút.</p></div>
              </li>
            )}
            {events.map((e, i) => {
              const p = e.actor in personas ? personas[e.actor as keyof typeof personas] : null
              return (
                <li key={e.id} className="enter grid grid-cols-[28px_1fr] gap-3 relative pb-5 last:pb-0">
                  {i < events.length - 1 && <span className="absolute left-[13.5px] top-8 bottom-1 w-px bg-line" />}
                  {p ? <Avatar id={e.actor} size={28} /> : <span className="size-7 rounded-full bg-soft grid place-items-center text-ink-2"><Icon name={e.actor === 'owner' ? 'shield' : e.actor === 'client' ? 'user' : 'card'} size={14} /></span>}
                  <div className="min-w-0 pt-0.5">
                    <p className="text-[13px] text-ink-3 flex items-center gap-1.5 flex-wrap">
                      {p ? <><b className="text-ink">{p.name}</b> · {p.role} <AIBadge /></> : <b className="text-ink">{{ owner: 'Chuyên viên', client: 'Bạn', system: 'Hệ thống' }[e.actor as 'owner']}</b>}
                      <time className="font-mono text-xs ml-auto">{when(e.t)}</time>
                    </p>
                    <p className="text-sm text-ink-2 mt-0.5">{e.text}</p>
                    {e.version && o.version > 0 && (
                      <a href={`#/app/don-hang/${o.code}/duyet`} className="mt-2.5 inline-flex items-center gap-3 border border-line rounded-r2 p-2 pr-4 hover:bg-side">
                        <span className="w-20 h-14 rounded-r overflow-hidden bg-[#f4efe8] grid place-items-center"><Artwork service={o.service} brand={o.brand} v={e.version} small /></span>
                        <span><span className="block text-[13px] font-medium">Bản nháp v{e.version}</span><span className="block text-xs text-ink-3">{svc.deliverables.length} tệp · có watermark</span></span>
                      </a>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
        </section>

        <aside className="grid gap-6 content-start">
          <section className="border border-line rounded-r2 p-4 grid gap-3">
            <p className="text-xs text-ink-3">Tiến độ</p>
            <Bar pct={o.status === 'completed' ? 100 : Math.max(0, Math.round((cur / 5) * 100))} />
            <dl className="text-[13px]">
              {[['Hạn giao', day(o.dueAt)], ['Lượt sửa còn', `${revisionsLeft(o)} / ${o.includedRevisions + o.extraRevisions}`], ['Đã thanh toán', `${vnd(o.paid)} / ${vnd(o.price.total)}`]].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3 py-2 border-t border-line"><dt className="text-ink-3">{k}</dt><dd className="tabular-nums text-right">{v}</dd></div>
              ))}
            </dl>
          </section>
          <section>
            <h2 className="text-sm mb-2">Đội thực hiện</h2>
            <ul className="grid gap-2.5">
              {[svc.agent, 'lan' as const].map((id) => <li key={id} className="flex items-center gap-2.5"><Avatar id={id} size={28} /><span className="text-[13px]"><b>{personas[id].name}</b> <span className="text-ink-3">· {personas[id].role}</span></span><AIBadge /></li>)}
              <li className="flex items-center gap-2.5"><span className="size-7 rounded-full bg-soft grid place-items-center text-xs font-medium text-ink-2">ST</span><span className="text-[13px]"><b>Studio</b> <span className="text-ink-3">· Chuyên viên duyệt</span></span></li>
            </ul>
          </section>
          <section>
            <h2 className="text-sm mb-2">Yêu cầu chi tiết (brief)</h2>
            <BriefSummary form={o.briefFormSnapshot} answers={o.briefAnswers} fallback={o.style} orderCode={o.code} />
          </section>
        </aside>
      </div>
    </div>
  )
}

export function Viewer({ o, ver, setVer, file, setFile }: { o: Order; ver: number; setVer: (v: number) => void; file: number; setFile: (f: number) => void }) {
  const [compare, setCompare] = useState(false)
  const svc = findService(o.service)
  const reviewPins = o.revisions.filter((r) => r.version === ver).flatMap((r) => r.annots).filter((a) => (a.asset ?? 0) === file && (a.viewport ?? 'desktop') === 'desktop')
  return (
    <section className="min-w-0 grid gap-3 content-start">
      <div className="flex items-center gap-2 flex-wrap">
        <div role="group" aria-label="Phiên bản" className="flex p-0.5 gap-0.5 border border-line rounded-r">
          {Array.from({ length: o.version }, (_, i) => i + 1).map((v) => (
            <button key={v} type="button" aria-pressed={ver === v && !compare} onClick={() => { setVer(v); setCompare(false) }} className={`h-7 max-md:h-10 px-3 rounded text-xs ${ver === v && !compare ? 'bg-hover font-medium text-ink' : 'text-ink-2'}`}>v{v}{v === o.version && o.version > 1 && ' · mới'}</button>
          ))}
        </div>
        {o.version > 1 && <Btn size="s" kind={compare ? 'ghost' : 'plain'} aria-pressed={compare} onClick={() => setCompare((c) => !c)}><Icon name="split" size={14} /> So sánh v{o.version - 1} / v{o.version}</Btn>}
        <span className="ml-auto text-xs text-ink-3 inline-flex items-center gap-1.5"><Icon name="shield" size={13} /> {o.status === 'completed' ? 'Bản gốc' : 'Bản xem trước có watermark'}</span>
      </div>
      {compare ? <VersionComparison code={o.code} version={o.version} /> : <OrderFileList o={o} kind="preview" version={ver} />}
      <ReviewUnread code={o.code} /><ReviewThreads o={o} role="client" />

    </section>
  )
}

function Payments({ o }: { o: Order }) {
  const db = useMine()
  const [receiptError, setReceiptError] = useState('')
  const list = db.payments.filter((p) => p.orderCode === o.code)
  const KIND = { deposit: 'Cọc', final: 'Phần còn lại', revision: 'Lượt sửa thêm', plan: 'Gói tháng', resource: 'Tài nguyên số' }
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_300px] gap-8 max-lg:grid-cols-1">
      <section>
        {list.length === 0 ? <Empty text="Chưa có giao dịch." cta={<a className="inline-flex items-center min-h-11 text-accent" href="#/app/chat">Mở Trợ lý</a>} /> : (
          <ul>
            {list.map((p) => (
              <li key={p.id} className="flex items-center gap-4 py-3 border-b border-line max-sm:flex-wrap">
                <div className="flex-1 min-w-0"><p className="text-sm font-medium">{KIND[p.kind]}</p><p className="text-xs text-ink-3"><span className="font-mono">{p.method === 'credit' ? 'Trừ credit' : p.ref}</span> · {when(p.paidAt ?? p.createdAt)}</p></div>
                <span className="font-mono text-[13px] tabular-nums">{vnd(p.amount)}</span>
                {p.status === 'paid' ? <StatusDot status="done">Đã nhận</StatusDot> : p.status === 'pending' ? <Btn size="s" kind="primary" onClick={() => navigate(`/app/thanh-toan/${p.id}`)}>Thanh toán</Btn> : <StatusDot status="queue">Hết hạn</StatusDot>}
              </li>
            ))}
          </ul>
        )}
      </section>
      <aside className="border border-line rounded-r2 p-4 grid gap-3 content-start">
        <h2 className="text-sm">Thanh toán {o.code}</h2>
        <dl className="text-[13px]">
          {[['Tổng đơn', vnd(o.price.total)], ['Đã thanh toán', vnd(o.paid)], ['Còn lại', vnd(Math.max(0, o.price.total - o.paid))]].map(([k, v], i) => <div key={k} className={`flex justify-between py-2 ${i ? 'border-t border-line' : ''} ${i === 2 ? 'font-medium' : ''}`}><dt className={i === 2 ? '' : 'text-ink-3'}>{k}</dt><dd className="tabular-nums">{v}</dd></div>)}
        </dl>
        <Btn disabled={o.paid === 0} onClick={() => void printOrderReceipt(o.code).catch(e => setReceiptError(e.message))}><Icon name="file" />In chứng từ thanh toán</Btn>
        {receiptError && <p role="alert" className="text-xs text-warn">{receiptError}</p>}
      </aside>
    </div>
  )
}

function Files({ o }: { o: Order }) {
  const svc = findService(o.service)
  const [got, setGot] = useState<string[]>([])
  if (o.status !== 'completed') {
    return (
      <div className="border border-line rounded-r2 p-6 grid gap-2 justify-items-start max-w-[560px]">
        <Icon name="shield" size={20} className="text-ink-3" />
        <p className="text-sm font-medium">Tệp gốc mở sau khi duyệt bản cuối và thanh toán đủ</p>
        <p className="text-[13px] text-ink-3">{o.status === 'awaiting_final' ? `Còn ${vnd(o.price.total - o.paid)} — thanh toán để mở ngay.` : o.job === 'accepted' ? 'Studio đang đóng gói tệp…' : 'Trong lúc chờ, bạn có thể xem bản nháp có watermark ở tab Duyệt.'}</p>
      </div>
    )
  }
  return <OrderFileList o={o} kind="original" />
}
