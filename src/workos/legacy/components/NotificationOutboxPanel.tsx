import { useEffect, useState } from 'react'
import { getNotificationOutbox, saveNotificationOutbox, runNotificationOutbox, retryNotificationOutbox, testNotificationOutbox } from '@/workos/actions/notificationOutbox'
import { notificationEvents, notificationChannels, eventLabels, channelLabels, statusLabels, type NotificationEvent, type NotificationChannel, type OutboxSettings } from '@/workos/lib/notification-outbox'
import { Btn } from '../ui'
import { useUnsavedSettings } from './useUnsavedSettings'

type Snapshot = Awaited<ReturnType<typeof getNotificationOutbox>>
export function NotificationOutboxPanel() {
  const [data, setData] = useState<Snapshot | null>(null), [draft, setDraft] = useState<OutboxSettings | null>(null)
  const [error, setError] = useState(''), [message, setMessage] = useState(''), [busy, setBusy] = useState(false), [errorsOnly, setErrorsOnly] = useState(false)
  const [event, setEvent] = useState<NotificationEvent>('quote_sent'), [channel, setChannel] = useState<NotificationChannel>('email')
  const dirty = Boolean(data && draft && JSON.stringify(data.settings) !== JSON.stringify(draft))
  useUnsavedSettings(dirty)
  async function load() { const value = await getNotificationOutbox(); setData(value); setDraft(value.settings) }
  async function perform(work: () => Promise<unknown>, success: string) {
    setBusy(true); setError(''); setMessage('')
    try { await work(); await load(); setMessage(success) }
    catch (e) { setError(e instanceof Error ? e.message : 'Không xử lý được thông báo.') }
    finally { setBusy(false) }
  }
  useEffect(() => { let active = true; getNotificationOutbox().then(value => { if (active) { setData(value); setDraft(value.settings) } }).catch(e => { if (active) setError(e instanceof Error ? e.message : 'Không tải được thông báo.') }); return () => { active = false } }, [])
  const canSend = channel === 'in_app' || (channel === 'email' ? data?.configured.email : data?.configured.zns && data.settings[event].templateId)
  const rows = data?.rows.filter(row => !errorsOnly || ['failed', 'unconfigured', 'uncertain'].includes(row.status)) ?? []
  return <section className="min-w-0 grid gap-4 mt-6 [overflow-wrap:anywhere]" aria-label="Hàng đợi thông báo">
    <h2 className="font-semibold">Kênh gửi & hàng đợi thông báo</h2>
    <p className="text-sm">Email qua Resend; thiếu khóa chỉ lưu hàng đợi. ZNS mặc định tắt, cần xác nhận OA và mẫu đã duyệt. Nhắc việc tự động cần tác vụ định kỳ trên máy chủ.</p>
    {error && <p role="alert">{error} <Btn disabled={busy} onClick={() => void perform(load, 'Đã tải lại.')}>Thử tải lại</Btn></p>}
    {!data && !error && <p role="status">Đang tải hàng đợi…</p>}
    <p role="status">{busy ? 'Đang xử lý hàng đợi…' : message}</p>
    {data && draft && <>
      <p className="text-sm">Email: {data.configured.email ? 'Đã cấu hình' : 'Chưa cấu hình'} · ZNS: {data.configured.zns ? 'Đã cấu hình máy chủ; cần ID mẫu' : 'Đang tắt / chưa cấu hình'}</p>
      {notificationEvents.map(key => <fieldset key={key} className="min-w-0 border border-line p-3 rounded-r grid gap-2"><legend>{eventLabels[key]}</legend>
        <div className="flex flex-wrap gap-4">{notificationChannels.map(ch => <label key={ch} className="min-h-11 flex items-center gap-2"><input type="checkbox" checked={draft[key][ch]} disabled={busy} onChange={e => setDraft({ ...draft, [key]: { ...draft[key], [ch]: e.target.checked } })} />{channelLabels[ch]}</label>)}</div>
        <label className="grid gap-1 text-sm">ID mẫu ZNS · {eventLabels[key]}<input className="w-full min-w-0 border border-line bg-background rounded-r px-3 min-h-11" maxLength={100} value={draft[key].templateId} disabled={busy} onChange={e => setDraft({ ...draft, [key]: { ...draft[key], templateId: e.target.value } })} /></label>
      </fieldset>)}
      <div className="flex flex-wrap gap-2"><Btn disabled={busy || !dirty} onClick={() => void perform(() => saveNotificationOutbox({ settings: draft, expected: data.settings }), 'Đã lưu kênh thông báo.')}>Lưu kênh thông báo</Btn><span role="status">{dirty ? 'Có thay đổi kênh chưa lưu' : ''}</span></div>
      <div className="flex flex-wrap gap-2 items-center"><label className="grid gap-1 min-w-0 max-w-full">Sự kiện thử<select className="w-full min-w-0 min-h-11 border border-line bg-background" value={event} onChange={e => setEvent(e.target.value as NotificationEvent)}>{notificationEvents.map(key => <option key={key} value={key}>{eventLabels[key]}</option>)}</select></label><label className="grid gap-1 min-w-0 max-w-full">Kênh thử<select className="w-full min-w-0 min-h-11 border border-line bg-background" value={channel} onChange={e => setChannel(e.target.value as NotificationChannel)}>{notificationChannels.map(key => <option key={key} value={key}>{channelLabels[key]}</option>)}</select></label>{canSend ? <Btn disabled={busy || dirty} onClick={() => void perform(() => testNotificationOutbox({ event, channel }), 'Đã xử lý yêu cầu thử tới tài khoản quản trị của bạn. Xem trạng thái bên dưới.')}>Gửi thử</Btn> : <p className="text-xs">Bạn cần cấu hình kênh này trước khi gửi thử.</p>}</div>
      <details className="border border-line rounded-r p-3 min-w-0"><summary className="min-h-11 cursor-pointer">Xem trước mẫu email · {eventLabels[event]}</summary>
        {data.emailPreviews?.filter(p => p.event === event).map(p => <div key={p.event} className="grid gap-3 min-w-0"><p className="text-sm font-medium break-words">{p.subject}</p><iframe title={`Mẫu email ${eventLabels[event]}`} sandbox="" srcDoc={p.html} className="w-full h-[480px] border border-line rounded-r bg-white" /><details><summary className="min-h-11 cursor-pointer">Bản văn bản thuần</summary><pre className="text-xs whitespace-pre-wrap break-words">{p.text}</pre></details></div>)}
        <p className="text-xs text-ink-3">Dữ liệu minh họa; xem trước không gửi thư. Bạn chọn sự kiện phía trên để xem từng mẫu.</p>
      </details>
      <div className="flex flex-wrap gap-3"><label className="min-h-11 flex items-center gap-2"><input type="checkbox" checked={errorsOnly} onChange={e => setErrorsOnly(e.target.checked)} />Chỉ hiện lỗi</label><Btn disabled={busy || dirty} onClick={() => void perform(runNotificationOutbox, 'Đã đồng bộ và xử lý hàng đợi.')}>Đồng bộ & xử lý</Btn></div>
      {!rows.length && <p>Chưa có thông báo phù hợp.</p>}
      <ul className="min-w-0 grid gap-3">{rows.map(row => <li key={row.id} className="min-w-0 border border-line p-3 rounded-r grid gap-1 text-sm break-words"><b>{row.payload.text}</b><p>{channelLabels[row.channel]} · {statusLabels[row.status]} · {row.attempts}/5 lần{row.test ? ' · Gửi thử' : ''}</p><p>Người nhận: {row.recipient}</p>{row.lastError && <p>{row.lastError}</p>}{row.status === 'failed' && row.retryable !== false && <p>Lần kế tiếp: {new Date(row.nextAttemptAt).toLocaleString('vi-VN')}</p>}{row.retryable !== false && ['failed', 'unconfigured', 'disabled'].includes(row.status) && row.attempts < 5 && <Btn disabled={busy || dirty} onClick={() => void perform(() => retryNotificationOutbox({ id: row.id }), 'Đã yêu cầu gửi lại; giữ giới hạn và thời gian chờ.')}>Gửi lại</Btn>}{row.retryable === false && <p>Lỗi không tự gửi lại. Sửa cấu hình rồi tạo yêu cầu thử mới.</p>}{row.status === 'uncertain' && <p>Cần đối soát nhà cung cấp; không tự gửi lại để tránh trùng.</p>}</li>)}</ul>
    </>}
  </section>
}
