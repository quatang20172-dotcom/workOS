import { createChatDraftId } from '../../lib/chat-draft-id'
import { useChatViewport } from '../../lib/useChatViewport'
import { ChatQuickReplies } from '../../components/ChatQuickReplies'
import { ReviewUnread } from '../../components/ReviewUnread'
import { MessageDay } from '../../components/MessageDay'
import { Fragment } from 'react'
import { secondaryName } from '../../lib/admin-presentation'
import { BriefFields } from '../../components/BriefFields'
import { validateBrief, cleanBriefAnswers, type BriefAnswers } from '@/workos/lib/brief-form'
import { listBrandKits } from '@/workos/actions/brand'
import { useEffect, useRef, useState } from 'react'
import { findService, type ServiceCode } from '../../lib/catalog'
import { navigate } from '../../router'
import { canStaff, activeServices, creditOf, orderStatusAdmin, serviceOf, useStore, type Thread } from '../../store'
import { price } from '../../lib/pricing'
import { QuoteLines } from '../../components/QuoteLines'
import { AIBadge, Avatar, Btn, Empty, ErrorState, FilterChips, Icon, Modal, buttonClass, useLoadTimeout, vnd, when } from '../../ui'
import { getStaffInbox } from '@/workos/actions/conversation'
import { updateManagedCustomer } from '@/workos/actions/staff'
import { quoteStatusLabel } from '../../lib/quote-status'
import { WorkRequests } from '../../components/WorkRequests'

type F = 'all' | 'waiting' | 'ai' | 'unread'

/** A-04: hộp thư hợp nhất — tiếp quản chat, gợi ý trả lời, chèn báo giá, hồ sơ khách. */
export default function Inbox({ selected, selectedWork }: { selected?: string; selectedWork?: string }) {
  const { db } = useStore()
  return <div className="min-w-0">{canStaff(db, 'conversations.manage') && <ConversationInbox selected={selected} selectedWork={selectedWork} />}</div>
}

function ConversationInbox({ selected, selectedWork }: { selected?: string; selectedWork?: string }) {
  const { db, hydrateInbox, ownerSend, setTakeover, readThread } = useStore()
  const viewportStyle = useChatViewport()
  const [reload, setReload] = useState(0)
  const [sendError, setSendError] = useState('')
  const [sending, setSending] = useState(false)
  const inFlight = useRef(false)
  const pending = useRef<{ key: string; id: string } | null>(null)
  const [f, setF] = useState<F>('all')
  const [draft, setDraft] = useState('')
  const [quoting, setQuoting] = useState(false)
  const [syncError, setSyncError] = useState('')
  const [loading, setLoading] = useState(true)
  const [switching, setSwitching] = useState(false)
  const [switchError, setSwitchError] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const loadTimedOut = useLoadTimeout(loading, undefined, reload)
  const name = (t: Thread) => db.customers.find((c) => c.id === t.customer)?.name || 'Khách mới'
  const last = (t: Thread) => t.messages[t.messages.length - 1]
  const matches = (t: Thread, filter: F) => filter === 'all' ? true : filter === 'waiting' ? t.handoff || t.takeover : filter === 'ai' ? !t.handoff && !t.takeover : t.unread > 0
  const threads = db.threads.slice().sort((a, b) => (last(b)?.t ?? 0) - (last(a)?.t ?? 0)).filter((t) => matches(t, f))
  const filterChips = ([['all', 'Tất cả'], ['waiting', 'Chờ nhân viên'], ['ai', 'AI đang xử lý'], ['unread', 'Chưa đọc']] as [F, string][]).map(([id, label]) => ({ id, label, count: db.threads.filter(t => matches(t, id)).length }))
  const th = db.threads.find((t) => t.id === selected)
  const c = th && db.customers.find((x) => x.id === th.customer)
  const orders = th ? db.orders.filter((o) => o.customer === th.customer) : []

  useEffect(() => { if (th?.unread) readThread(th.id) }, [th?.id, th?.unread, readThread])
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [th?.id, th?.messages.length])
  useEffect(() => {
    let active = true
    setLoading(true); setSyncError('')
    const refresh = async () => {
      try {
        const result = await getStaffInbox()
        if (!active) return
        if (!result.ok) { setSyncError(result.error); return }
        setSyncError('')
        hydrateInbox(result.snapshot)
      } catch { if (active) setSyncError('Không tải được hội thoại. Hệ thống sẽ thử lại sau ít giây.') }
      finally { if (active) setLoading(false) }
    }
    void refresh()
    const timer = setInterval(refresh, 10_000)
    return () => { active = false; clearInterval(timer) }
  }, [reload])

  const changeTakeover = async () => {
    if (!th || switching) return
    setSwitching(true); setSwitchError('')
    try { await setTakeover(th.id, !th.takeover) }
    catch { setSwitchError('Không xác nhận được trạng thái hội thoại. Bạn có thể kiểm tra và thử lại.'); setReload(count => count + 1) }
    finally { setSwitching(false) }
  }
  const send = async () => {
    if (!th || !draft.trim() || inFlight.current) return
    inFlight.current = true
    setSending(true); setSendError('')
    const text = draft
    const key = JSON.stringify([db.session?.member, th.id, text.trim()])
    if (pending.current?.key !== key) pending.current = { key, id: createChatDraftId() }
    try { await ownerSend(th.id, text.trim(), undefined, pending.current.id); pending.current = null; setDraft(current => current === text ? '' : current) }
    catch (e) { setSendError(e instanceof Error ? e.message : 'Không gửi được tin nhắn. Bạn thử lại.') }
    finally { inFlight.current = false; setSending(false) }
  }

  return (
    <div style={viewportStyle} className={`grid ${th ? 'grid-cols-[320px_minmax(0,1fr)_300px] max-xl:grid-cols-[300px_minmax(0,1fr)]' : 'grid-cols-[320px_minmax(0,1fr)] max-xl:grid-cols-[300px_minmax(0,1fr)]'} max-md:grid-cols-1 h-[calc(100dvh-154px)] min-h-[480px] max-md:h-[calc(100dvh-116px-env(safe-area-inset-bottom))]`}>
      <aside className={`border-r border-line flex flex-col min-h-0 ${th ? 'max-md:hidden' : ''}`}>
        <div className="px-4 pt-4 pb-2 grid gap-2.5">
          <ReviewUnread /><h2 className="text-sm">Hội thoại{(() => { const unread = db.threads.reduce((n, t) => n + t.unread, 0); return unread ? <span className="text-xs text-ink-3 font-normal">{` · ${unread} chưa đọc`}</span> : null })()}</h2>
          {syncError && <div role="alert" className="text-xs text-warn">{syncError}<button type="button" className="min-h-11 px-3 underline" onClick={() => setReload(n => n + 1)}>Thử tải lại</button></div>}
          <FilterChips label="Lọc hội thoại" items={filterChips} value={f} onChange={setF} />
        </div>
        <ul className="overflow-auto flex-1 px-2 pb-2">
          {loading && threads.length === 0 && !loadTimedOut && <li role="status" className="p-2.5 text-ui text-ink-3">Đang tải hội thoại…</li>}
          {loading && threads.length === 0 && loadTimedOut && !syncError && <li><ErrorState message="Không tải được hội thoại: máy chủ phản hồi quá lâu." onRetry={() => setReload(n => n + 1)} /></li>}
          {!loading && !syncError && threads.length === 0 && <Empty text="Không có cuộc trò chuyện nào." hint="Hội thoại xuất hiện khi khách gửi tin nhắn; thử đổi bộ lọc." />}
          {threads.map((t) => (
            <li key={t.id}><a href={`#/admin/hop-thu/${t.id}`} aria-current={t === th ? 'true' : undefined} className={`flex gap-2.5 p-2.5 rounded-r ${t === th ? 'bg-hover' : 'hover:bg-soft'}`}>
              <span className="size-8 rounded-full bg-soft grid place-items-center text-xs font-medium text-ink-2 flex-none">{name(t).split(' ').slice(-2).map((w) => w[0]).join('')}</span>
              <span className="flex-1 min-w-0">
                <span className="flex items-center gap-1.5 text-[13px] font-medium">{name(t)}{t.takeover ? <span className="text-[11px] text-accent font-normal">Bạn đang trả lời</span> : t.handoff ? <span className="text-[11px] text-warn font-normal">Chờ nhân viên trả lời</span> : <AIBadge />}</span>
                <span className="block text-xs text-ink-3 truncate">{last(t)?.from === 'owner' ? 'Bạn: ' : ''}{last(t)?.text}</span>
              </span>
              <span className="grid justify-items-end gap-1"><span className="text-[11px] text-ink-3 font-mono">{last(t) && when(last(t).t).replace('Hôm qua ', 'HQ ')}</span>{t.unread > 0 && <span className="min-w-[18px] h-[18px] rounded-full bg-accent text-white text-[11px] grid place-items-center px-1">{t.unread}</span>}</span>
            </a></li>
          ))}
        </ul>
      </aside>

      {!th && <section aria-label="Chưa chọn hội thoại" className="max-md:hidden grid place-items-center p-8 text-center">
        <div className="grid gap-2 justify-items-center max-w-sm"><span className="size-10 rounded-full bg-soft grid place-items-center text-ink-3"><Icon name="chat" /></span><p className="text-sm font-medium">Chọn một hội thoại để xem và trả lời</p><p className="text-ui text-ink-3">{threads.length ? `${threads.length} hội thoại trong bộ lọc này${db.threads.some(t => t.unread) ? ' · ưu tiên các cuộc có chấm chưa đọc' : ''}.` : 'Hội thoại xuất hiện khi khách nhắn tin.'}</p>{threads[0] && <a className={buttonClass('primary')} href={`#/admin/hop-thu/${threads[0].id}`}>Mở hội thoại mới nhất</a>}</div>
      </section>}
      {th && (
        <section className={`flex flex-col min-h-0 min-w-0 ${!selected ? 'max-md:hidden' : ''}`}>
          <header className="flex items-center gap-2.5 max-sm:gap-1.5 px-5 max-sm:px-3 py-3 max-sm:py-1.5 border-b border-line flex-wrap max-sm:flex-nowrap">
            <button type="button" onClick={() => navigate('/admin/hop-thu/hoi-thoai')} className="size-11 grid place-items-center -ml-2" aria-label="Quay lại"><Icon name="back" /></button>
            <div className="min-w-0 max-sm:flex-1"><h2 className="text-sm truncate">{c?.name || 'Khách mới'}</h2><p className="text-xs text-ink-3 max-sm:truncate">{th.takeover ? 'Bạn đang trả lời trực tiếp — AI tạm dừng' : th.handoff ? 'Khách yêu cầu gặp người' : 'Trợ lý AI đang xử lý'}</p></div>
            <div className="ml-auto flex gap-2 max-sm:gap-1.5 shrink-0">
              <Btn size="s" aria-label="Gửi báo giá" title="Gửi báo giá" className="max-sm:min-w-11 max-sm:!px-0" onClick={() => setQuoting(true)}><Icon name="file" size={14} /><span className="max-sm:hidden">Gửi báo giá</span></Btn>
              <Btn size="s" kind={th.takeover ? undefined : "primary"} disabled={switching} onClick={() => void changeTakeover()}>{switching ? 'Đang cập nhật…' : th.takeover ? 'Trả lại AI' : 'Tiếp quản'}</Btn>
            </div>
          </header>
          {switchError && <p role="alert" className="px-5 py-2 text-xs text-warn">{switchError}</p>}
          {th.takeover && <p className="px-5 py-2 text-xs bg-accent/5 text-accent border-b border-line">AI đã tạm dừng trong cuộc trò chuyện này.</p>}
          <WorkRequests key={th.customer} customer={th.customer} staff selectedId={selectedWork} />
          <div className="flex-1 min-h-0 overscroll-contain overflow-auto px-5 py-5 flex flex-col gap-4">
            {th.messages.map((m, index) => (
              <Fragment key={m.id}><MessageDay timestamp={m.t} previous={th.messages[index - 1]?.t} /><div className={`flex gap-2.5 items-start max-w-[80%] max-md:max-w-[95%] min-w-0 ${m.from === 'me' ? '' : 'self-end flex-row-reverse'}`}>
                {m.from === 'me' ? <span className="size-7 rounded-full bg-soft grid place-items-center text-[11px] font-medium text-ink-2 flex-none">KH</span> : m.from === 'ai' ? <Avatar size={28} /> : <span className="size-7 rounded-full bg-ink text-white grid place-items-center text-[11px] font-medium flex-none">LC</span>}
                <div className={`grid gap-1 min-w-0 ${m.from === 'me' ? '' : 'justify-items-end'}`}>
                  <p className={`px-3 py-2 rounded-r2 text-[13px] whitespace-pre-wrap [overflow-wrap:anywhere] ${m.from === 'me' ? 'bg-soft' : m.from === 'owner' ? 'bg-accent text-white' : 'border border-line'}`}>{m.text}</p>
                  {m.quoteCode && <a href={`#/admin/bao-gia/${encodeURIComponent(m.quoteCode)}`} className="text-xs text-accent font-mono min-h-8 inline-flex items-center">Báo giá {m.quoteCode}{(() => { const q = db.quotes.find(x => x.code === m.quoteCode); return q ? ` · ${quoteStatusLabel(q)} · cọc ${vnd(q.price.depositAmount)}` : '' })()}</a>}
                  <span className="text-[11px] text-ink-3">{m.from === 'ai' ? 'Trợ lý AI · ' : m.from === 'owner' ? 'Bạn · ' : ''}{when(m.t)}</span>
                </div>
              </div></Fragment>
            ))}
            <div ref={end} />
          </div>
          <div className="sticky bottom-0 z-10 shrink-0 border-t border-line bg-white p-4 pb-[max(16px,env(safe-area-inset-bottom))] grid gap-2">
            <ChatQuickReplies onChoose={setDraft} />
            {sendError && <div role="alert" className="text-sm text-warn">{sendError}<button type="button" className="min-h-11 px-3 underline" disabled={sending} onClick={() => void send()}>Thử gửi lại</button></div>}
            {!th.messages.length && <p className="text-sm text-ink-3">Chưa có tin nhắn. Bạn có thể bắt đầu trao đổi bên dưới.</p>}
            <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); send() }}>
              <textarea aria-label="Tin nhắn trả lời khách" value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() } }} rows={2} placeholder={th.takeover ? 'Trả lời khách…' : 'Gửi tin sẽ tự tiếp quản cuộc trò chuyện…'} className="min-w-0 flex-1 border border-line rounded-r2 px-3 py-2 text-[13px] outline-none focus:border-[#d4d4d4] resize-none" />
              <Btn kind="primary" type="submit" className="min-h-11 shrink-0" disabled={!draft.trim() || inFlight.current}><Icon name="send" size={14} /> Gửi</Btn>
            </form>
          </div>
        </section>
      )}

      {th && c && (
        <aside className="border-l border-line p-4 grid gap-5 content-start overflow-auto max-xl:hidden">
          <div><a href={`#/admin/khach-hang/${c.id}`} className="text-sm font-medium hover:underline underline-offset-4">{c.name || 'Khách mới'}</a><p className="text-xs text-ink-3">{[secondaryName(c.name, c.contact), c.industry].filter(Boolean).join(' · ')}</p></div>
          <dl className="text-[13px] grid gap-0">
            {[['Liên hệ', c.channel === 'zalo' ? `Zalo ${c.phone}` : c.channel === 'phone' ? c.phone : c.email], ['Credit', vnd(Math.max(0, creditOf(db, c.id)))], ['Gói', c.plan ? c.plan.code : 'Không'], ['Tổng đơn', String(orders.length)]].map(([k, v]) => <div key={k} className="flex justify-between gap-2 py-1.5 border-t border-line first:border-t-0"><dt className="text-ink-3">{k}</dt><dd className="text-right truncate">{v}</dd></div>)}
          </dl>
          {(() => { const qs = db.quotes.filter(q => q.customer === c.id).sort((a, b) => b.createdAt - a.createdAt).slice(0, 4); return <section><h3 className="text-xs text-ink-3 mb-1.5">Báo giá</h3><ul className="grid gap-1">{qs.map(q => <li key={q.code}><a href={`#/admin/bao-gia/${encodeURIComponent(q.code)}`} className="flex justify-between gap-2 text-[13px] py-1 min-h-8 hover:text-accent"><span className="font-mono text-xs truncate">{q.code}</span><span className="text-xs text-ink-3 whitespace-nowrap">{quoteStatusLabel(q)} · {vnd(q.price.total)}</span></a></li>)}{qs.length === 0 && <li className="text-[13px] text-ink-3">Chưa có báo giá</li>}</ul></section> })()}
          <section><h3 className="text-xs text-ink-3 mb-1.5">Đơn gần đây</h3>
            <ul className="grid gap-1">{orders.slice(0, 4).map((o) => <li key={o.code}><a href={`#/admin/viec/${o.code}`} className="flex justify-between gap-2 text-[13px] py-1 hover:text-accent"><span className="truncate">{findService(o.service)?.name ?? o.service}</span><span className="text-xs text-ink-3 whitespace-nowrap">{orderStatusAdmin(o)}</span></a></li>)}{orders.length === 0 && <li className="text-[13px] text-ink-3">Chưa có đơn</li>}</ul>
          </section>
          <CustomerNote key={c.id} customer={c.id} initial={c.note || (th.note && th.note !== c.name ? th.note : '')} />
        </aside>
      )}
      {quoting && th && <QuoteComposer threadId={th.id} onClose={() => setQuoting(false)} />}
    </div>
  )
}

/** Ghi chú nội bộ dùng chung với hồ sơ khách (Khách hàng › Thông tin): cùng một chỗ lưu ở tài khoản khách. */
function CustomerNote({ customer, initial }: { customer: string; initial: string }) {
  const { syncApp } = useStore()
  const [note, setNote] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const [state, setState] = useState<'' | 'saving' | 'saved' | 'error'>('')
  const save = async () => {
    if (note.trim() === saved.trim()) return
    setState('saving')
    try {
      const r = await updateManagedCustomer(customer, { note })
      if (!r.ok) { setState('error'); return }
      setSaved(r.customer.note); setState('saved'); void syncApp().catch(() => undefined)
    } catch { setState('error') }
  }
  return <div className="grid gap-1.5">
    <label className="grid gap-1.5"><span className="text-xs text-ink-3">Ghi chú nội bộ (khách không thấy)</span><textarea value={note} maxLength={2000} onChange={(e) => { setNote(e.target.value); setState('') }} onBlur={() => void save()} rows={4} placeholder="Sở thích, lưu ý…" className="border border-line rounded-r2 p-2.5 text-[13px] outline-none focus:border-[#d4d4d4] resize-none" /></label>
    <div className="flex items-center gap-2"><span className="text-xs text-ink-3 flex-1">Dùng chung với ghi chú trong hồ sơ khách.</span><Btn size="s" disabled={state === 'saving' || note.trim() === saved.trim()} onClick={() => void save()}>{state === 'saving' ? 'Đang lưu…' : 'Lưu ghi chú'}</Btn></div>
    {state === 'saved' && <p role="status" className="text-xs text-ok">Đã lưu ghi chú.</p>}
    {state === 'error' && <p role="alert" className="text-xs text-warn">Chưa lưu được ghi chú. Vui lòng thử lại.</p>}
  </div>
}

function QuoteComposer({ threadId, onClose }: { threadId: string; onClose: () => void }) {
  const { db, ownerQuote } = useStore()
  const svcs = activeServices(db)
  const [code, setCode] = useState<ServiceCode>(svcs[0].code)
  const [opts, setOpts] = useState<string[]>([])
  const [rush, setRush] = useState(false)
  const [style, setStyle] = useState('')
  const [answers, setAnswers] = useState<BriefAnswers>({})
  const [kits, setKits] = useState<{ id: string; name: string }[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  useEffect(() => {
    let alive = true
    listBrandKits(threadId).then(rows => { if (alive) setKits(rows.filter(k => k.status === 'active')) }).catch(() => { if (alive) setError('Không tải được thương hiệu.') })
    return () => { alive = false }
  }, [threadId])
  const svc = serviceOf(db, code)
  const p = price({ service: svc, optionCodes: opts, rush, depositPct: db.settings.depositPct, smallOrderThreshold: db.settings.smallOrder })
  return (
    <Modal wide title="Gửi báo giá vào cuộc trò chuyện" onClose={onClose}>
      <div className="grid gap-3">
        <label className="grid gap-1.5 text-[13px]"><span className="text-ink-3">Dịch vụ</span><select disabled={busy || uploading} value={code} onChange={(e) => { setCode(e.target.value as ServiceCode); setOpts([]); setAnswers({}); setErrors({}) }} className="h-9 px-2 border border-line rounded-r">{svcs.map((s) => <option key={s.code} value={s.code}>{s.name}</option>)}</select></label>
        <fieldset className="grid gap-1 text-[13px]"><legend className="text-ink-3 mb-1">Tùy chọn</legend>
          {svc.options.map((o) => <label key={o.code} className="flex gap-2 items-center min-h-8"><input type="checkbox" checked={opts.includes(o.code)} onChange={(e) => setOpts(e.target.checked ? [...opts, o.code] : opts.filter((x) => x !== o.code))} className="accent-accent" />{o.label} <span className="text-ink-3 ml-auto font-mono text-xs">+{vnd(o.price)}</span></label>)}
          <label className="flex gap-2 items-center min-h-8"><input type="checkbox" checked={rush} onChange={(e) => setRush(e.target.checked)} className="accent-accent" />Giao gấp 24 giờ <span className="text-ink-3 ml-auto font-mono text-xs">+{vnd(svc.rushSurcharge)}</span></label>
        </fieldset>
        {svc.briefForm && <BriefFields form={svc.briefForm} answers={answers} onChange={setAnswers} errors={errors} customer={threadId} kits={kits} onBusy={setUploading} />}
        <label className="grid gap-1.5 text-[13px]"><span className="text-ink-3">Mô tả brief</span><input value={style} onChange={(e) => setStyle(e.target.value)} placeholder="Ví dụ: trang đặt lịch, đồng bộ Google Calendar" className="h-9 px-2.5 border border-line rounded-r outline-none focus:border-[#d4d4d4]" /></label>
        <div className="bg-side rounded-r2 p-3"><QuoteLines price={p} compact /></div>
        <p className="text-xs text-ink-3">Giá tính từ engine theo bảng giá hiện hành — không sửa tay được.</p>
      </div>
      {error && <p role="alert" className="text-danger-ink text-sm">{error}</p>}
      <div className="flex gap-2 justify-end"><Btn disabled={busy || uploading} onClick={onClose}>Hủy</Btn><Btn kind="primary" disabled={busy || uploading || (!svc.briefForm && style.trim().length < 3)} onClick={async () => {
        const nextErrors = svc.briefForm ? validateBrief(svc.briefForm, answers) : {}
        setErrors(nextErrors); setError('')
        if (Object.keys(nextErrors).length) return
        setBusy(true)
        try {
          const result = await ownerQuote(threadId, code, opts, rush, style.trim() || 'Brief theo dịch vụ', svc.briefForm ? cleanBriefAnswers(svc.briefForm, answers) : undefined, svc.briefForm?.version)
          if (!result.ok) { setError(result.error); return }
          onClose()
        } catch (e) { setError(e instanceof Error ? e.message : 'Không gửi được báo giá.') }
        finally { setBusy(false) }
      }}>{busy ? 'Đang gửi…' : 'Gửi báo giá'}</Btn></div>
    </Modal>
  )
}
