import { useEffect, useState } from 'react'
import { publicSalesChat, publicSalesHistory, publicSalesInfo, publicSalesLead } from '@/workos/actions/modules'
import { moduleArea, moduleField } from '../components/ModuleWorkspace'
import { Btn, Icon } from '../ui'

export default function ModuleWidget({ customer }: { customer: string }) {
  const [info, setInfo] = useState<{ active: boolean; name: string } | null>(null)
  const [history, setHistory] = useState<{ me: boolean; text: string }[]>([])
  const [conversation, setConversation] = useState('')
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [leadOpen, setLeadOpen] = useState(false)
  const [lead, setLead] = useState({ name: '', phone: '', need: '', consent: false })
  const [sent, setSent] = useState(false)
  useEffect(() => {
    // Resume this device's own conversation for up to 7 days; the server only returns messages for that random id.
    const key = `workos-widget-${customer}`
    let saved: { id: string; at: number } | null = null
    try { saved = JSON.parse(localStorage.getItem(key) ?? 'null') } catch { saved = null }
    const id = saved && Date.now() - saved.at < 7 * 86400000 ? saved.id : crypto.randomUUID()
    localStorage.setItem(key, JSON.stringify({ id, at: Date.now() }))
    setConversation(id)
    if (saved?.id === id) void publicSalesHistory({ customer, conversation: id }).then(r => setHistory(r.history)).catch(() => undefined)
  }, [customer])
  function restart() { const id = crypto.randomUUID(); localStorage.setItem(`workos-widget-${customer}`, JSON.stringify({ id, at: Date.now() })); setConversation(id); setHistory([]); setSent(false) }
  useEffect(() => { void publicSalesInfo(customer).then(setInfo).catch(() => setError('Không tải được trợ lý.')) }, [customer])
  return <main className="min-h-dvh bg-background text-foreground p-4 grid place-items-center"><section className="w-full max-w-lg grid gap-4">
    <header className="flex gap-3 items-center border-b border-line pb-4"><Icon name="spark" size={24} /><div><h1 className="text-xl">{info?.name || 'Trợ lý bán hàng'}</h1><p className="text-xs text-ink-3">{info?.active ? 'Đang hoạt động' : info ? 'Tạm dừng' : 'Đang tải…'}</p></div></header>
    <div className="h-[360px] overflow-auto flex flex-col gap-3" aria-live="polite">{history.map((m,i) => <p key={i} className={`p-3 rounded-r text-[13px] whitespace-pre-wrap max-w-[90%] ${m.me ? 'bg-hover ml-auto' : 'bg-soft'}`}>{m.text}</p>)}</div>
    {error && <p role="alert" className="text-[13px] text-warn">{error}</p>}
    <form className="flex gap-2" onSubmit={async e => { e.preventDefault(); if (!text.trim() || busy) return; const message = text.trim(); setText(''); setError(''); setHistory(h => [...h, { me: true, text: message }]); setBusy(true); try { const result = await publicSalesChat({ customer, text: message, conversation }); setHistory(h => [...h, { me: false, text: result.text }]) } catch (err) { setError(err instanceof Error ? err.message : 'Không gửi được tin.') } finally { setBusy(false) } }}><input aria-label="Tin nhắn" placeholder="Nhập tin nhắn…" className={moduleField} value={text} onChange={e => setText(e.target.value)} disabled={!info?.active || busy || !conversation} /><Btn type="submit" kind="primary" disabled={!info?.active || busy || !text.trim()} aria-label="Gửi"><Icon name="send" /></Btn></form>
    <div className="flex gap-2 flex-wrap"><Btn disabled={!info?.active} onClick={() => setLeadOpen(!leadOpen)}>Yêu cầu tư vấn</Btn>{history.length > 0 && <Btn kind="ghost" disabled={busy} onClick={restart}>Cuộc trò chuyện mới</Btn>}</div>
    {leadOpen && <form className="grid gap-3 border-t border-line pt-4" onSubmit={async e => { e.preventDefault(); if (busy) return; setBusy(true); setError(''); try { await publicSalesLead({ customer, conversation, ...lead }); setSent(true); setLeadOpen(false); setLead({ name: '', phone: '', need: '', consent: false }) } catch (err) { setError(err instanceof Error ? err.message : 'Không gửi được yêu cầu.') } finally { setBusy(false) } }}><label className="grid gap-2 text-[13px]">Tên của bạn<input className={moduleField} value={lead.name} onChange={e => setLead({ ...lead, name: e.target.value })} /></label><label className="grid gap-2 text-[13px]">Số điện thoại<input className={moduleField} inputMode="tel" value={lead.phone} onChange={e => setLead({ ...lead, phone: e.target.value })} /></label><label className="grid gap-2 text-[13px]">Nhu cầu<textarea className={moduleArea} value={lead.need} onChange={e => setLead({ ...lead, need: e.target.value })} /></label><label className="flex gap-2 items-start text-[13px]"><input type="checkbox" checked={lead.consent} onChange={e => setLead({ ...lead, consent: e.target.checked })} />Tôi đồng ý lưu tên, số điện thoại và nhu cầu để shop liên hệ tư vấn.</label><Btn type="submit" kind="primary" disabled={busy || !lead.consent || !/^0\d{9}$/.test(lead.phone) || lead.name.trim().length < 2 || lead.need.trim().length < 3}>Gửi yêu cầu tư vấn</Btn></form>}
    {sent && <p role="status" className="text-[13px] text-accent">Shop đã nhận yêu cầu tư vấn.</p>}
  </section></main>
}