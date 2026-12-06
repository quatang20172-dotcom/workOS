import { createChatDraftId } from '../../lib/chat-draft-id'
import { useChatViewport } from '../../lib/useChatViewport'
import { ChatQuickReplies } from '../../components/ChatQuickReplies'
import { ReviewUnread } from '../../components/ReviewUnread'
import { MessageDay } from '../../components/MessageDay'
import { Fragment } from 'react'
import { useEffect, useRef, useState, useTransition } from 'react'
import { createResourcePurchase, type ResourceRecommendation } from '@/workos/actions/resources'
import { findService } from '../../lib/catalog'
import { navigate } from '../../router'
import { useStore, useMine } from '../../store'
import { useVoiceInput } from '../../lib/useVoiceInput'
import { QuoteLines } from '../../components/QuoteLines'
import { AIBadge, Avatar, Btn, Icon, Modal, left, when } from '../../ui'

const requestDraft = (request?: string) => request === 'xuat-du-lieu'
  ? 'Tôi muốn yêu cầu xuất toàn bộ dữ liệu cá nhân của mình. Studio hướng dẫn giúp tôi các bước xác nhận.'
  : request === 'xoa-du-lieu'
    ? 'Tôi muốn yêu cầu xóa dữ liệu cá nhân và tài khoản của mình. Studio hướng dẫn giúp tôi các bước xác nhận.'
    : ''

export default function Chat({ request }: { request?: string }) {
  const viewportStyle = useChatViewport()
  const [sendError, setSendError] = useState('')
  const [sending, setSending] = useState(false)
  const inFlight = useRef(false)
  const pending = useRef<{ key: string; id: string } | null>(null)
  const db = useMine()
  const { typing, send, newIntake } = useStore()
  const [briefOpen, setBriefOpen] = useState(false)
  const [draft, setDraft] = useState(() => requestDraft(request))
  const [attachment, setAttachment] = useState<File | null>(null)
  const [fileError, setFileError] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const ta = useRef<HTMLTextAreaElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const voice = useVoiceInput((text) => {
    setDraft((current) => [current.trim(), text].filter(Boolean).join(' '))
    ta.current?.focus()
  })
  const s = db.thread.intake
  const paused = db.thread.handoff || db.thread.takeover
  const live = db.thread.takeover
  const svc = s.service ? findService(s.service) : undefined
  const lastChips = [...db.thread.messages].reverse().find((m) => m.from === 'ai')?.chips

  useEffect(() => { if (requestDraft(request)) { setDraft(requestDraft(request)); ta.current?.focus() } }, [request])

  useEffect(() => { end.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }) }, [db.thread.messages.length, typing])

  const submit = async (t: string) => {
    if (inFlight.current || typing) return
    if (!t.trim() && !attachment) return
    voice.stop()
    const fileLine = attachment ? `[Tệp đính kèm: ${attachment.name}]` : ''
    const body = [t.trim(), fileLine].filter(Boolean).join('\n')
    const key = JSON.stringify([db.thread.id, body])
    if (pending.current?.key !== key) pending.current = { key, id: createChatDraftId() }
    inFlight.current = true
    setSending(true); setSendError('')
    try {
      await send(body, pending.current.id)
      pending.current = null
      setDraft(current => current === t ? '' : current)
      setAttachment(null)
      setFileError('')
      if (picker.current) picker.current.value = ''
      ta.current?.focus()
    } catch (e) { setDraft(current => current || t); setSendError(e instanceof Error ? e.message : 'Không gửi được tin nhắn. Bạn thử lại.') } finally { inFlight.current = false; setSending(false) }
  }
  const pickFile = (file?: File) => {
    if (!file) return
    const allowed = file.type.startsWith('image/') || file.type === 'application/pdf'
    if (!allowed) { setFileError('Chỉ hỗ trợ ảnh hoặc PDF.'); return }
    if (file.size > 10 * 1024 * 1024) { setFileError('Tệp phải nhỏ hơn 10 MB.'); return }
    setAttachment(file)
    setFileError('')
  }

  const brief: [string, string | undefined][] = [
    ['Dịch vụ', svc?.name],
    ['Thương hiệu', s.brand],
    ['Mô tả', s.style],
    ['Tùy chọn', svc && s.optionIdx >= svc.options.length ? (s.options.length ? s.options.map((c) => svc.options.find((o) => o.code === c)!.label).join(', ') : 'Không') : undefined],
    ['Hạn giao', s.askedDeadline ? (s.rush ? 'Gấp 24 giờ' : `Tiêu chuẩn ${svc!.slaDays} ngày`) : undefined],
  ]
  const filled = brief.filter(([, v]) => v).length

  return (
    <div style={viewportStyle} className="grid grid-cols-1 relative h-[calc(100dvh-53px)] max-md:h-[calc(100dvh-116px-env(safe-area-inset-bottom))] min-h-0">
      <section className="flex flex-col min-w-0 min-h-0">
        <header className="flex items-center gap-2.5 px-6 py-3 border-b border-line max-md:px-4 flex-wrap">
          <Avatar size={28} />
          <div>
            <h1 className="text-sm flex items-center gap-1.5">Trợ lý <AIBadge /></h1><ReviewUnread />
            <p className="text-xs text-ink-3">{live ? 'Chuyên viên studio đang trả lời trực tiếp' : paused ? 'Đã chuyển cho chuyên viên' : 'Trả lời tự động · giá lấy từ bảng giá, không do AI tự đặt'}</p>
          </div>
          <div className="ml-auto flex gap-2">
            <Btn size="s" className="min-h-11 min-w-11" aria-expanded={briefOpen} aria-controls="chat-brief" onClick={() => setBriefOpen(true)}>Brief {filled}/5 · Xem</Btn>
            <Btn size="s" className="min-h-11 min-w-11" aria-label="Yêu cầu mới" disabled={sending} onClick={newIntake}><Icon name="plus" size={14} /><span className="max-sm:hidden">Yêu cầu mới</span></Btn>
            {!paused && <Btn size="s" className="min-h-11 min-w-11" aria-label="Nói chuyện với nhân viên" disabled={sending} onClick={() => submit('Cho tôi nói chuyện với người thật')}><Icon name="user" size={14} /><span className="max-sm:hidden">Nói chuyện với nhân viên</span></Btn>}
          </div>
        </header>
        {paused && <p className="px-6 py-2.5 text-[13px] bg-soft border-b border-line text-ink-2 flex items-center gap-2"><Icon name="clock" size={14} /> {live ? 'Chuyên viên studio đã vào cuộc trò chuyện. Trợ lý AI tạm dừng.' : 'Đã chuyển cho chuyên viên — phản hồi trong giờ làm việc. Trợ lý AI tạm dừng.'}</p>}

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain flex flex-col gap-5 p-6 max-md:px-4 w-full max-w-[760px] mx-auto" role="log" aria-label="Tin nhắn trò chuyện" aria-live="polite">
          {!db.thread.messages.some(message => message.from === 'me' || message.from === 'owner') && <section className="grid gap-3 py-6" aria-label="Bắt đầu trò chuyện">
            <h2 className="text-lg">Chào bạn! Studio có thể giúp gì hôm nay?</h2>
            <p className="text-sm text-ink-3">Chọn một gợi ý để soạn tin nhắn, rồi bấm Gửi khi bạn sẵn sàng.</p>
            {['Tôi cần lịch đăng bài tuần này', 'Báo giá landing page', 'Đơn của tôi đến đâu rồi?'].map(text => <button key={text} type="button" className="border border-line rounded-r2 p-3 text-left text-sm hover:bg-soft" onClick={() => { setDraft(text); ta.current?.focus() }}>{text}</button>)}
          </section>}
          {db.thread.messages.map((m, index) => (
            <Fragment key={m.id}><MessageDay timestamp={m.t} previous={db.thread.messages[index - 1]?.t} /><div className={`enter flex gap-2.5 items-start ${m.from === 'me' ? 'self-end max-w-[min(520px,85%)]' : ''}`}>
              {m.from === 'ai' && <Avatar size={28} />}
              {m.from === 'owner' && <span className="size-7 rounded-full bg-hover grid place-items-center text-xs font-medium text-ink-2 flex-none" title="Chuyên viên studio">ST</span>}
              <div className={`grid gap-2.5 min-w-0 flex-1 ${m.from === 'me' ? 'justify-items-end' : 'justify-items-start'}`}>
                {m.from === 'owner' && <span className="text-xs text-ink-3 -mb-1.5"><b className="text-ink">Studio</b> · Chuyên viên</span>}
                {m.from === 'me' ? <p className="bg-soft px-3 py-2 rounded-r2 text-sm whitespace-pre-wrap [overflow-wrap:anywhere]">{m.text}</p> : <p className="text-sm leading-relaxed pt-px whitespace-pre-wrap [overflow-wrap:anywhere]">{m.text}</p>}
                {m.quoteCode && <InlineQuote code={m.quoteCode} />}
                {m.links && m.links.length > 0 && <div className="flex flex-wrap gap-1.5">{m.links.map((link) => <a key={link.href} href={link.href} className="inline-flex min-h-11 items-center gap-1 rounded-r border border-line px-2.5 text-[13px] text-accent hover:bg-soft">{link.label}<Icon name="arrow" size={12} /></a>)}</div>}
                {m.resources?.map((resource) => <InlineResource key={resource.slug} resource={resource} />)}
                <span className="text-xs text-ink-3">{when(m.t)}</span>
              </div>
            </div></Fragment>
          ))}
          {typing && <div className="flex gap-2.5 items-center"><Avatar size={28} /><span className="typing inline-flex gap-1 py-2" aria-label="Trợ lý đang trả lời"><i /><i /><i /></span></div>}
          {!typing && !paused && lastChips && (
            <div className="flex flex-wrap gap-1.5 pl-[38px]">
              {lastChips.map((c) => (
                <button key={c} type="button" disabled={sending} onClick={() => submit(c)} className="min-h-11 px-2.5 border border-line rounded-r text-[13px] text-ink-2 hover:bg-soft hover:text-ink">{c}</button>
              ))}
            </div>
          )}
          <div ref={end} />
        </div>

        <form className="sticky bottom-0 z-10 px-6 pt-3 pb-[max(16px,env(safe-area-inset-bottom))] max-md:px-4 w-full max-w-[760px] mx-auto shrink-0 bg-background border-t border-line" onSubmit={(e) => { e.preventDefault(); submit(draft) }}>
          <ChatQuickReplies onChoose={text => { setDraft(text); ta.current?.focus() }} />
          {sendError && <div role="alert" className="text-sm text-warn">{sendError}<button type="button" className="min-h-11 px-3 underline" disabled={sending} onClick={() => void submit(draft)}>Thử gửi lại</button></div>}
          {attachment && (
            <div className="mb-2 inline-flex max-w-full items-center gap-2 rounded-r border border-line bg-soft px-2.5 py-1.5 text-[13px]">
              <Icon name="file" size={14} />
              <span className="truncate">{attachment.name}</span>
              <span className="text-xs text-ink-3">{attachment.size < 1024 * 1024 ? `${Math.ceil(attachment.size / 1024)} KB` : `${(attachment.size / 1024 / 1024).toFixed(1)} MB`}</span>
              <button type="button" onClick={() => { setAttachment(null); if (picker.current) picker.current.value = '' }} aria-label="Bỏ tệp đính kèm" className="size-11 shrink-0 grid place-items-center rounded-r text-ink-3 hover:bg-hover hover:text-ink"><Icon name="x" size={14} /></button>
            </div>
          )}
          <div className="flex items-end gap-0.5 min-h-11 border border-line rounded-r2 focus-within:border-[#d4d4d4] transition-colors bg-white">
            <input ref={picker} type="file" accept="image/*,.pdf,application/pdf" hidden onChange={(e) => pickFile(e.target.files?.[0])} />
            <button type="button" onClick={() => picker.current?.click()} aria-label="Đính kèm ảnh hoặc PDF" className="size-11 shrink-0 grid place-items-center text-ink-3 hover:text-ink"><Icon name="clip" /></button>
            <button type="button" onClick={voice.toggle} disabled={!voice.supported || typing} aria-label={voice.listening ? 'Dừng nghe' : 'Nhập bằng giọng nói'} aria-pressed={voice.listening} title={voice.supported ? 'Nhập bằng giọng nói' : 'Trình duyệt chưa hỗ trợ giọng nói'} className={`size-11 shrink-0 grid place-items-center rounded-r transition-colors disabled:opacity-30 ${voice.listening ? 'bg-accent/10 text-accent live' : 'text-ink-3 hover:text-ink hover:bg-soft'}`}><Icon name="mic" /></button>
            <textarea ref={ta} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(draft) } }} rows={1} placeholder={paused ? 'Nhắn cho chuyên viên…' : 'Nhắn cho trợ lý…'} aria-label="Tin nhắn" className="min-w-0 flex-1 resize-none outline-none bg-transparent py-[11px] px-1 text-sm leading-5 max-h-36 placeholder:text-ink-3" />
            <button type="submit" disabled={(!draft.trim() && !attachment) || typing || sending} aria-label="Gửi" className="size-11 shrink-0 m-0 rounded-r bg-accent text-white grid place-items-center hover:bg-accent-ink flex-none disabled:opacity-40"><Icon name="send" size={15} /></button>
          </div>
          {voice.listening && <p role="status" className="text-xs text-accent mt-2 inline-flex gap-1.5 items-center"><span className="size-1.5 rounded-full bg-accent live" />Đang nghe tiếng Việt… Bấm micro để dừng.</p>}
          {voice.error && <p role="alert" className="text-xs text-warn mt-2">{voice.error}</p>}
          {fileError && <p role="alert" className="text-xs text-warn mt-2">{fileError}</p>}
          <p className="text-xs text-ink-3 mt-2 flex gap-1.5 items-center"><Icon name="shield" size={13} /> Nội dung do AI hỗ trợ. Chuyên viên kiểm tra mọi sản phẩm trước khi giao.</p>
        </form>
      </section>

      {briefOpen && <Modal title="Yêu cầu chi tiết" onClose={() => setBriefOpen(false)}>
        <Btn onClick={() => setBriefOpen(false)}>Đóng brief</Btn>
        <div className="flex items-baseline gap-2"><h2 className="text-sm">Yêu cầu chi tiết (brief)</h2><span className="ml-auto font-mono text-xs text-ink-3">{filled}/{brief.length}</span></div>
        <div className="flex gap-1">{brief.map(([k, v]) => <span key={k} className={`h-1 flex-1 rounded-sm ${v ? 'bg-accent' : 'bg-hover'}`} />)}</div>
        <dl>
          {brief.map(([k, v], i) => (
            <div key={k} className={`grid grid-cols-[84px_1fr] gap-3 py-2 ${i ? 'border-t border-line' : ''}`}>
              <dt className="text-[13px] text-ink-3">{k}</dt>
              <dd className={`text-[13px] break-words ${v ? '' : 'text-ink-3/60'}`}>{v ?? 'Chưa có'}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-ink-3 leading-relaxed">Yêu cầu chi tiết (brief) được gửi cho đội sản xuất sau khi bạn thanh toán cọc.</p>
      </Modal>}
    </div>
  )
}

function InlineResource({ resource }: { resource: ResourceRecommendation }) {
  const db = useMine()
  const { syncApp } = useStore()
  const [error, setError] = useState('')
  const [pending, startTransition] = useTransition()
  const buy = (useCredit: boolean) => startTransition(async () => {
    setError('')
    const result = await createResourcePurchase(resource.slug, useCredit)
    if (!result.ok) { setError(result.error); return }
    await syncApp()
    navigate(result.paymentId ? `/app/thanh-toan/${result.paymentId}` : '/app/tai-nguyen/cua-toi')
  })
  return (
    <div className="border border-line rounded-r2 p-4 w-full max-w-[440px] grid gap-3 bg-white">
      <div className="flex items-center gap-2"><span className="text-xs text-accent font-medium">COUPON DỊCH VỤ</span><span className="ml-auto text-xs text-ink-3">{resource.durationDays} ngày</span></div>
      <div className="grid gap-1"><h3 className="text-sm">{resource.name}</h3><p className="text-[13px] text-ink-3">{resource.summary}</p></div>
      <div className="flex gap-1.5 flex-wrap">{resource.serviceNames.map((name) => <span key={name} className="rounded bg-soft px-2 py-1 text-xs text-ink-2">{name}</span>)}</div>
      <div className="flex items-baseline gap-2"><b className="text-accent">{resource.discountLabel}</b><span className="ml-auto text-base font-medium">{resource.price.toLocaleString('vi-VN')}đ</span>{resource.compareAtPrice && <span className="text-xs text-ink-3 line-through">{resource.compareAtPrice.toLocaleString('vi-VN')}đ</span>}</div>
      {resource.terms && <p className="text-xs text-ink-3">{resource.terms}</p>}
      {error && <p role="alert" className="text-xs text-warn">{error}</p>}
      <div className="flex gap-2 flex-wrap">
        <Btn kind="primary" disabled={pending} onClick={() => buy(false)}>{pending ? 'Đang xử lý…' : 'Mua coupon'}</Btn>
        {db.credit >= resource.price && <Btn disabled={pending} onClick={() => buy(true)}><Icon name="card" size={14} /> Dùng credit</Btn>}
        <Btn kind="plain" onClick={() => navigate('/app/tai-nguyen')}>Xem trong kho</Btn>
      </div>
      <p className="text-[11px] text-ink-3 flex gap-1.5 items-center"><Icon name="shield" size={12} /> Mã chỉ hiện trong Kho của tôi sau khi thanh toán.</p>
    </div>
  )
}

function InlineQuote({ code }: { code: string }) {
  const db = useMine()
  const q = db.quotes.find((x) => x.code === code)
  if (!q) return null
  const svc = findService(q.service)!
  return (
    <div className="border border-line rounded-r2 p-4 w-full max-w-[420px] grid gap-3.5 bg-white">
      <div className="flex items-baseline gap-2"><b className="text-sm">Báo giá · {svc.name}</b><span className="ml-auto font-mono text-xs text-ink-3">{q.code}</span></div>
      <QuoteLines price={q.price} compact />
      <p className="text-xs text-ink-3">{svc.includedRevisions} lượt sửa miễn phí · giao {q.rush ? 'trong 24 giờ' : `trong ${svc.slaDays} ngày`} · {q.status === 'sent' ? `hiệu lực ${left(q.expiresAt - Date.now())}` : q.status === 'accepted' ? 'đã chấp nhận' : q.status === 'expired' ? 'đã hết hạn' : 'đã từ chối'}</p>
      <div className="flex gap-2 flex-wrap">
        {q.status === 'sent' && <Btn kind="primary" onClick={() => navigate(`/app/bao-gia/${q.code}`)}>Xem & chấp nhận</Btn>}
        {q.status === 'accepted' && q.orderCode && <Btn kind="primary" onClick={() => navigate(`/app/don-hang/${q.orderCode}`)}>Xem đơn {q.orderCode}</Btn>}
        {q.status !== 'sent' && <Btn onClick={() => navigate(`/app/bao-gia/${q.code}`)}>Xem chi tiết</Btn>}
      </div>
    </div>
  )
}
