import { toast } from 'sonner'
import { MANUAL_DEPOSIT_HINT } from '../lib/admin-presentation'
import { useState } from 'react'
import { confirmManualDeposit } from '@/workos/actions/payment'
import { useStore } from '../store'
import { Btn, Modal, vnd } from '../ui'

/**
 * "Xác nhận đã nhận cọc thủ công": dùng khi khách chuyển khoản ngoài cổng thanh toán hoặc để duyệt/kiểm thử luồng.
 * Đi đúng đường của khoản cọc đã thanh toán ở máy chủ (cùng hàm đối soát với webhook), có ghi nhật ký.
 */
export function ManualDepositButton({ quoteCode, orderCode, amount, label = 'Xác nhận đã nhận cọc thủ công', onDone }: { quoteCode?: string; orderCode?: string; amount: number; label?: string; onDone?: (orderCode: string) => void }) {
  const [open, setOpen] = useState(false)
  return <>
    <Btn onClick={() => setOpen(true)}>{label}</Btn>
    {open && <ManualDepositDialog quoteCode={quoteCode} orderCode={orderCode} amount={amount} onClose={() => setOpen(false)} onDone={onDone} />}
  </>
}

export function ManualDepositDialog({ quoteCode, orderCode, amount, onClose, onDone }: { quoteCode?: string; orderCode?: string; amount: number; onClose: () => void; onDone?: (orderCode: string) => void }) {
  const { syncApp } = useStore()
  const [reference, setReference] = useState('')
  const [reason, setReason] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const valid = reference.trim().length >= 3 && reason.trim().length >= 5 && confirmed
  const submit = async () => {
    if (!valid || busy) return
    setBusy(true); setError('')
    try {
      const result = await confirmManualDeposit({ quoteCode, orderCode, reference: reference.trim(), reason: reason.trim() })
      if (!result.ok) { setError(result.error); return }
      toast.success(result.alreadyPaid ? 'Khoản cọc đã được ghi nhận trước đó.' : 'Đã xác nhận nhận cọc. Đơn đang xếp hàng chờ điều phối.')
      await syncApp().catch(() => { toast.warning('Đã ghi nhận cọc nhưng chưa tải lại được dữ liệu. Hãy làm mới trang.') })
      onClose()
      onDone?.(result.orderCode)
    } catch (e) { setError(e instanceof Error ? e.message : 'Chưa xác nhận được. Tải lại trang để kiểm tra trước khi thử lại.') }
    finally { setBusy(false) }
  }
  return <Modal title="Xác nhận đã nhận cọc thủ công" onClose={() => { if (!busy) onClose() }}>
    <p className="text-[13px] text-ink-2">Chỉ dùng khi Studio đã thực nhận tiền ngoài cổng thanh toán (hoặc khi duyệt/kiểm thử luồng). Hệ thống sẽ ghi nhận khoản cọc <b>{vnd(amount)}</b>{quoteCode ? <> cho báo giá <span className="font-mono">{quoteCode}</span></> : null}{orderCode ? <> của đơn <span className="font-mono">{orderCode}</span></> : null}, ghi nhật ký kèm tên bạn. {MANUAL_DEPOSIT_HINT}</p>
    <label className="grid gap-1.5 text-[13px]"><span className="text-ink-3">Mã tham chiếu / chứng từ chuyển khoản (bắt buộc)</span><input aria-label="Mã tham chiếu" value={reference} maxLength={80} disabled={busy} onChange={e => setReference(e.target.value)} placeholder="Ví dụ: FT2634012345 hoặc KIEM-THU-0512" className="min-h-11 px-2.5 border border-line rounded-r" /></label>
    <label className="grid gap-1.5 text-[13px]"><span className="text-ink-3">Lý do xác nhận thủ công (bắt buộc)</span><textarea aria-label="Lý do xác nhận thủ công" value={reason} maxLength={300} rows={3} disabled={busy} onChange={e => setReason(e.target.value)} placeholder="Ví dụ: Khách chuyển khoản trực tiếp, đã đối chiếu sao kê" className="px-2.5 py-2 border border-line rounded-r resize-none" /></label>
    <label className="flex items-start gap-2 text-[13px]"><input type="checkbox" className="mt-0.5" checked={confirmed} disabled={busy} onChange={e => setConfirmed(e.target.checked)} />Tôi xác nhận đã kiểm tra khoản tiền và chịu trách nhiệm cho xác nhận thủ công này.</label>
    {busy && <p role="status" className="flex items-center gap-2 text-sm text-accent"><span aria-hidden="true" className="size-4 rounded-full border-2 border-accent/25 border-t-accent animate-spin" />Đang ghi nhận cọc và đồng bộ đơn hàng. Vui lòng chờ…</p>}
    {error && <p role="alert" className="text-xs text-warn">{error}</p>}
    <div className="flex gap-2 justify-end flex-wrap"><Btn disabled={busy} onClick={onClose}>Hủy</Btn><Btn kind="primary" disabled={!valid || busy} onClick={() => void submit()}>{busy ? 'Đang xác nhận…' : 'Xác nhận đã nhận cọc (thủ công)'}</Btn></div>
  </Modal>
}
