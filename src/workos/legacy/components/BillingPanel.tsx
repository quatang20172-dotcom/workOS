import { formatUsd } from './AiSpendStatus'
import { useCallback, useEffect, useState } from 'react'
import { closeAgentCreditPeriod, issueSalesInvoice, listAgentCreditClosings, listSalesInvoices, markSalesInvoicePaid, previewSalesBilling } from '@/workos/actions/billing'
import type { AgentCreditClosing, SalesInvoice } from '@/workos/lib/billing'
import { Btn, ConfirmDialog, vnd } from '../ui'
import { moduleField } from './ModuleWorkspace'

const lastMonth = () => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7) }
type Preview = Awaited<ReturnType<typeof previewSalesBilling>>
/** "2026-11" → "Tháng 11/2026" (không phụ thuộc ngôn ngữ trình duyệt như input type=month). */
export const monthLabel = (period: string) => { const [y, m] = period.split('-'); return `Tháng ${Number(m)}/${y}` }
/** 24 kỳ gần nhất (kỳ đang chọn luôn có mặt), mới nhất trước. */
export function monthOptions(selected: string, now = new Date()) {
  const out: string[] = []
  for (let i = 0; i < 24; i++) { const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1)); out.push(d.toISOString().slice(0, 7)) }
  return out.includes(selected) ? out : [selected, ...out]
}

function InvoiceList({ invoices, staff, onPaid }: { invoices: SalesInvoice[]; staff: boolean; onPaid?: (id: string, ref: string) => void }) {
  const [refs, setRefs] = useState<Record<string, string>>({})
  if (!invoices.length) return <p className="text-[13px] text-ink-3">Chưa có hóa đơn phí agent bán hàng.</p>
  return <ul className="divide-y divide-line">{invoices.map(i => <li key={i.id} className="py-3 grid gap-1 text-[13px]">
    <div className="flex flex-wrap gap-2 items-center"><b>{monthLabel(i.period)}</b>{staff && <span className="text-ink-3">{i.shopName}</span>}<span className="ml-auto tabular-nums font-medium">{vnd(i.total)}</span><span className={i.status === 'paid' ? 'text-ok' : 'text-warn'}>{i.status === 'paid' ? 'Đã thu' : 'Chờ thanh toán'}</span></div>
    <p className="text-xs text-ink-3">Phí tháng {vnd(i.monthly)} · {i.conversations} hội thoại (gồm {i.includedConversations}, vượt {i.extraConversations}: {vnd(i.extraAmount)}) · {i.leads} khách để lại số: {vnd(i.leadAmount)}{i.reference && ` · Chứng từ ${i.reference}`}</p>
    {staff && onPaid && i.status === 'issued' && <div className="flex gap-2 flex-wrap"><input aria-label="Mã chứng từ" placeholder="Mã chứng từ chuyển khoản" className={moduleField} value={refs[i.id] ?? ''} onChange={e => setRefs({ ...refs, [i.id]: e.target.value })} /><Btn size="s" disabled={(refs[i.id] ?? '').trim().length < 3} onClick={() => onPaid(i.id, refs[i.id] ?? '')}>Ghi nhận đã thu</Btn></div>}
  </li>)}</ul>
}

/** Shop owner view: own monthly invoices, read-only. */
export function OwnerInvoices() {
  const [invoices, setInvoices] = useState<SalesInvoice[]>([])
  useEffect(() => { void listSalesInvoices().then(setInvoices).catch(() => undefined) }, [])
  return <section className="grid gap-2"><h3 className="text-sm">Hóa đơn phí hàng tháng</h3><InvoiceList invoices={invoices} staff={false} /></section>
}

export function BillingPanel({ canManage }: { canManage: boolean }) {
  const [period, setPeriod] = useState(lastMonth)
  const [confirmClose, setConfirmClose] = useState(false)
  const [preview, setPreview] = useState<Preview>([])
  const [invoices, setInvoices] = useState<SalesInvoice[]>([])
  const [closings, setClosings] = useState<AgentCreditClosing[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(async () => { const [p, i, c] = await Promise.all([previewSalesBilling(period), listSalesInvoices(), listAgentCreditClosings()]); setPreview(p); setInvoices(i); setClosings(c) }, [period])
  useEffect(() => { void load().catch(e => setError(e instanceof Error ? e.message : 'Không tải được.')) }, [load])
  async function perform(action: () => Promise<unknown>) { if (busy) return; setBusy(true); setError(''); try { await action(); await load() } catch (e) { setError(e instanceof Error ? e.message : 'Không thực hiện được.') } finally { setBusy(false) } }
  return <section className="grid gap-4 border border-line rounded-r2 p-5">
    <div className="flex flex-wrap gap-3 items-center"><h2 className="text-sm">Phí trợ lý bán hàng & chốt credit trợ lý AI theo tháng</h2><label className="ml-auto flex gap-2 items-center text-[13px]">Kỳ<select aria-label="Tháng" className={moduleField} value={period} onChange={e => setPeriod(e.target.value)}>{monthOptions(period).map(m => <option key={m} value={m}>{monthLabel(m)}</option>)}</select></label></div>
    {error && <p role="alert" className="text-[13px] text-warn">{error}</p>}
    <div className="grid gap-2"><h3 className="text-[13px] font-medium">Tạm tính {monthLabel(period).toLowerCase()}</h3>{preview.length ? <ul className="divide-y divide-line">{preview.map(p => <li key={p.workspace} className="py-2 flex flex-wrap gap-2 items-center text-[13px]"><b>{p.shopName}</b><span className="text-xs text-ink-3">{p.conversations} hội thoại · {p.leads} khách để lại số</span><span className="ml-auto tabular-nums">{vnd(p.total)}</span>{canManage && (p.invoiced ? <span className="text-xs text-ink-3">Đã lập</span> : <Btn size="s" kind="primary" disabled={busy} onClick={() => void perform(async () => {
      const invoice = await issueSalesInvoice({ workspace: p.workspace, period })
      window.__lovableEvents?.track?.('project.monthly_invoice_issued', { period: invoice.period, amount_vnd: invoice.total })
    })}>Lập hóa đơn</Btn>)}</li>)}</ul> : <p className="text-[13px] text-ink-3">Chưa có shop nào đã chấp nhận điều khoản phí.</p>}<p className="text-xs text-ink-3">Chỉ lập được hóa đơn cho tháng đã kết thúc. Shop thanh toán chuyển khoản; Studio ghi nhận chứng từ.</p></div>
    <div className="grid gap-2"><h3 className="text-[13px] font-medium">Hóa đơn</h3><InvoiceList invoices={invoices} staff onPaid={canManage ? (id, reference) => void perform(async () => {
      const invoice = invoices.find(i => i.id === id)
      if (!invoice) return
      const result = await markSalesInvoicePaid({ id, reference })
      if (result.ok) window.__lovableEvents?.track?.('project.monthly_invoice_paid', { period: invoice.period, amount_vnd: invoice.total, payment_method: 'bank_transfer' })
    }) : undefined} /></div>
    <div className="grid gap-2"><div className="flex items-center gap-2"><h3 className="text-[13px] font-medium">Chốt credit agent</h3>{canManage && !closings.some(c => c.period === period) && <Btn size="s" kind="danger" className="ml-auto" disabled={busy} onClick={() => setConfirmClose(true)}>Chốt {monthLabel(period).toLowerCase()}…</Btn>}</div>
      {confirmClose && <ConfirmDialog danger title={`Chốt ${monthLabel(period).toLowerCase()}?`} confirmLabel={`Chốt ${monthLabel(period).toLowerCase()}`} busy={busy}
        acknowledge="Tôi hiểu số liệu đã chốt không sửa lại được."
        onClose={() => setConfirmClose(false)}
        onConfirm={() => perform(async () => {
          const closing = await closeAgentCreditPeriod(period)
          window.__lovableEvents?.track?.('project.agent_credit_closed', { period: closing.period, runs: closing.runs, estimated_credits: closing.estimatedCredits, confirmed_credits: closing.confirmedCredits, unknown_runs: closing.unknownRuns })
        }).finally(() => setConfirmClose(false))}>
        <p>Studio lưu lại số lượt chạy, token và credit trợ lý AI của tháng này. Sau khi chốt, số liệu không đổi kể cả khi có lượt chạy mới được ghi nhận muộn.</p>
      </ConfirmDialog>}
      {closings.length ? <ul className="divide-y divide-line">{closings.map(c => <li key={c.id} className="py-2 grid gap-1 text-[13px]"><div className="flex flex-wrap gap-2"><b>{monthLabel(c.period)}</b><span className="text-ink-3">{c.runs} lượt · {c.tokens.toLocaleString('vi-VN')} token</span><span className="ml-auto tabular-nums">~{c.estimatedCredits.toFixed(2)} credit ước tính{c.confirmedCredits ? ` · ${c.confirmedCredits.toFixed(2)} xác nhận` : ''}</span></div><p className="text-xs text-ink-3">{c.services.map(s => `${s.service}: ${s.runs} lượt`).join(' · ')}{c.remoteUsd !== undefined ? ` · USD ghi nhận: ${formatUsd(c.remoteUsd)}` : ''}{c.unknownRuns ? ` · ${c.unknownRuns} lượt chưa rõ chi phí` : ''} · Chốt {new Date(c.closedAt).toLocaleString('vi-VN')}</p></li>)}</ul> : <p className="text-[13px] text-ink-3">Chưa chốt tháng nào. Số đã chốt không đổi khi có lượt chạy mới.</p>}
    </div>
  </section>
}
