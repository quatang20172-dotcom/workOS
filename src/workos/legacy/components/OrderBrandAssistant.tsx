import { useEffect, useRef, useState } from 'react'
import { checkOrderBrandDraft, getOrderBrandAssistant, setOrderAiCostCap } from '@/workos/actions/brand'
import { BrandKitPanel } from '../screens/client/BrandKits'
import { Btn, Modal } from '../ui'

type Context = Awaited<ReturnType<typeof getOrderBrandAssistant>>
type Check = Awaited<ReturnType<typeof checkOrderBrandDraft>>
const message = (error: unknown) => error instanceof Error ? error.message : 'Không tải được trợ lý thương hiệu.'
const number = (value: number) => value.toLocaleString('vi-VN', { maximumFractionDigits: 6 })
const statusLabels = { running: 'Đang chạy', completed: 'Hoàn thành', failed: 'Lỗi', canceled: 'Đã dừng' }
export function OrderBrandAssistant({ code, customer, canManage, revision = '', checkOnly = false }: { code: string; customer: string; canManage: boolean; revision?: string; checkOnly?: boolean }) {
  const [data, setData] = useState<Context | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [reload, setReload] = useState(0)
  const [editor, setEditor] = useState(false)
  const [draft, setDraft] = useState('')
  const [check, setCheck] = useState<Check | null>(null)
  const draftRevision = useRef(0)
  const [busy, setBusy] = useState(false)
  const [cap, setCap] = useState('')
  useEffect(() => {
    let alive = true
    setLoading(true); setError('')
    getOrderBrandAssistant(code).then(result => { if (alive) { setData(result); setCap(result.ledger.capUsd === null ? '' : String(result.ledger.capUsd)) } }).catch(e => { if (alive) setError(message(e)) }).finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [code, revision, reload])
  const perform = async (action: () => Promise<void>) => {
    setBusy(true); setError('')
    try { await action() } catch (e) { setError(message(e)) } finally { setBusy(false) }
  }
  return <section aria-label={checkOnly ? 'Kiểm tra thương hiệu' : 'Brand Kit và chi phí AI'} className="grid gap-3 border border-line rounded-r p-3 text-sm">
    <h3>{checkOnly ? 'Kiểm tra thương hiệu trước khi gửi khách' : 'Brand Kit tự đính kèm vào prompt'}</h3>
    {loading && <p role="status">Đang tải quy chuẩn và chi phí…</p>}
    {error && <p role="alert" className="text-warn">{error}</p>}
    <Btn size="s" disabled={loading || busy} onClick={() => setReload(v => v + 1)}>{error ? 'Thử lại' : 'Làm mới'}</Btn>
    {data?.missing && <div className="grid gap-2"><p role="status" className="text-warn">Đơn thiếu Brand Kit đã chốt. Hãy hoàn thiện Brand Kit và xác nhận quy chuẩn với khách. Đơn cũ không tự đổi bản chốt.</p><Btn onClick={() => setEditor(true)}>Mở Brand Kit</Btn></div>}
    {data?.digest && !checkOnly && <details><summary>Xem trước quy chuẩn thương hiệu đã chốt</summary><p className="whitespace-pre-wrap break-words mt-2">{data.digest}</p></details>}
    {data && !checkOnly && <>
      <p>Đã dùng {number(data.ledger.usedUsd)} USD / trần {data.ledger.capUsd === null ? 'chưa đặt' : `${number(data.ledger.capUsd)} USD`} (cảnh báo theo đơn).</p>
      {data.ledger.capUsd !== null && data.ledger.usedUsd >= data.ledger.capUsd && <p role="status" className="text-warn">Đã chạm trần cảnh báo chi phí USD của đơn.</p>}
      <p className="text-xs text-ink-3">Credit nhà cung cấp: {number(data.ledger.confirmedCredits)} xác nhận + {number(data.ledger.estimatedCredits)} ước tính. {data.ledger.unknown} lượt chưa rõ chi phí; tổng trên có thể chưa đầy đủ. Không quy đổi sang VND.</p>
      {canManage && <form className="flex flex-wrap gap-2 items-end" onSubmit={e => { e.preventDefault(); void perform(async () => { await setOrderAiCostCap(code, cap.trim() ? Number(cap) : null); setReload(v => v + 1) }) }}><label className="grid gap-1">Trần cảnh báo USD của đơn<input aria-label="Trần cảnh báo USD của đơn" type="number" min="0" max="100000" step="any" value={cap} onChange={e => setCap(e.target.value)} className="border border-line rounded-r p-2" /></label><Btn type="submit" disabled={busy}>Lưu trần</Btn></form>}
      <details><summary>Sổ chi phí theo lượt chạy ({data.ledger.entries.length})</summary><ul className="grid gap-2 mt-2">{data.ledger.entries.map(entry => <li key={entry.id} className="border-b border-line py-2 break-words"><p>{entry.agent} · {statusLabels[entry.status]} · {entry.at}</p><p>{entry.usd === null ? 'USD chưa rõ' : `${number(entry.usd)} USD`}{entry.credits === null ? '' : ` · ${number(entry.credits)} credit (${entry.source === 'confirmed' ? 'xác nhận' : 'ước tính'})`}</p></li>)}</ul>{!data.ledger.entries.length && <p>Chưa có lượt chạy AI cho đơn.</p>}</details>
    </>}
    {checkOnly && <>
      <p className="text-xs text-ink-3">Chỉ cảnh báo, không chặn gửi khách. Trong Brand Kit, thêm quy tắc Nên dạng “Bắt buộc: cụm thông tin” để kiểm tra thông tin phải có.</p>
      <label className="grid gap-1">Bản nháp văn bản<textarea aria-label="Bản nháp văn bản" rows={5} maxLength={30000} value={draft} onChange={e => { draftRevision.current++; setDraft(e.target.value); setCheck(null) }} className="border border-line rounded-r p-2" /></label>
      <Btn disabled={busy || !draft.trim()} onClick={() => void perform(async () => { const version = draftRevision.current; setCheck(null); const result = await checkOrderBrandDraft(code, draft); if (version === draftRevision.current) setCheck(result) })}>Kiểm tra thương hiệu</Btn>
      {check && <div role="status"><p>Kết quả tham khảo — cần người duyệt xác nhận trước khi gửi.</p><ul className="grid gap-2 mt-2">{check.issues.map((issue, i) => <li key={i}><b>{issue.severity === 'high' ? 'Cao' : issue.severity === 'warning' ? 'Cảnh báo' : 'Cần người kiểm tra'}:</b> {issue.text}</li>)}</ul></div>}
    </>}
    {editor && <Modal wide title="Brand Kit của khách" onClose={() => { setEditor(false); setReload(v => v + 1) }}><BrandKitPanel customer={customer} staff readOnly={!canManage} /></Modal>}
  </section>
}
