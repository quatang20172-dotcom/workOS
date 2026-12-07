import { LifecycleStepper } from '../../components/LifecycleStepper'
import { useState, useTransition } from 'react'
import { acceptManagedQuote, rejectManagedQuote, requoteManagedQuote } from '@/workos/actions/commerce'
import { payManagedDepositWithCredit, payManagedPartialDepositWithCredit } from '@/workos/actions/payment'
import { hasBankTransfer } from '@/workos/lib/bank-transfer'
import { findService } from '../../lib/catalog'
import { navigate } from '../../router'
import { useStore, useMine } from '../../store'
import { QuoteLines } from '../../components/QuoteLines'
import { QuotePromos } from '../../components/QuotePromos'
import { BriefSummary } from '../../components/BriefFields'
import { Btn, DetailLayout, Icon, Modal, Page, PageHead, StatusDot, day, left, vnd } from '../../ui'

const REASONS = ['Giá cao hơn dự kiến', 'Cần thêm thời gian cân nhắc', 'Muốn đổi phạm vi công việc', 'Lý do khác']

export default function QuoteDetail({ code }: { code: string }) {
  const db = useMine()
  const { db: studio, syncApp, appLoading, appLoadError } = useStore()
  const q = db.quotes.find((x) => x.code === code)
  const [agree, setAgree] = useState(false)
  const [rej, setRej] = useState(false)
  const [reason, setReason] = useState(REASONS[0])
  const [briefOpen, setBriefOpen] = useState(true)
  const [method, setMethod] = useState<'qr' | 'credit' | 'mix'>('qr')
  const [saving, startSaving] = useTransition()
  const [error, setError] = useState('')
  const [recovery, setRecovery] = useState<{ code: string; path: string }>()
  if (!q && appLoading) return <Page><p role="status">Đang tải báo giá…</p></Page>
  if (!q && appLoadError) return <Page><p role="alert">{appLoadError}</p><Btn onClick={() => { void syncApp().catch(() => undefined) }}>Thử lại</Btn></Page>
  if (!q) return <Page><PageHead title="Không tìm thấy báo giá" back={() => navigate('/app/bao-gia')} /></Page>
  const current = findService(q.service)
  const svc = q.packageSnapshot ? { ...current, name: q.packageSnapshot.name, slaDays: q.packageSnapshot.slaDays, deliverables: q.packageSnapshot.deliverables } : current
  const expired = q.status === 'expired' || (q.status === 'sent' && q.expiresAt <= Date.now())
  const open = q.status === 'sent' && !expired
  const dep = q.price.depositAmount, credit = Math.max(0, db.credit)
  const canCredit = credit >= dep
  const bankReady = hasBankTransfer(studio?.settings)
  const canMix = bankReady && credit > 0 && credit < dep
  const methods = [
    { id: 'qr' as const, label: 'VietQR', sub: 'Quét mã bằng app ngân hàng', ok: bankReady },
    { id: 'credit' as const, label: 'Số dư trả trước (credit)', sub: canCredit ? `Có ${vnd(credit)} · đủ trừ cọc` : credit > 0 ? `Có ${vnd(credit)} (thiếu ${vnd(dep - credit)})` : 'Chưa có credit', ok: canCredit },
    { id: 'mix' as const, label: 'Kết hợp Credit + VietQR', sub: canMix ? `Trừ ${vnd(credit)} credit + chuyển khoản ${vnd(dep - credit)}` : canCredit ? 'Số dư credit đã đủ thanh toán toàn bộ cọc' : 'Cần có số dư credit nhỏ hơn tiền cọc', ok: canMix },
  ]
  const available = methods.filter(option => option.ok)
  const selected = available.find(option => option.id === method) ?? available[0]
  const orderPath = recovery?.code === code ? recovery.path : ''
  const refresh = () => void syncApp().catch(() => undefined)
  const accept = () => startSaving(async () => {
    if (!agree || !selected || orderPath) return
    setError('')
    try {
      const result = await acceptManagedQuote(q.code)
      if (!result.ok) { setError(result.error); return }
      const order = `/app/don-hang/${result.orderCode}`
      const payment = result.paymentId ? `/app/thanh-toan/${result.paymentId}` : order
      setRecovery({ code, path: payment })
      if (selected.id !== 'qr') {
        const paid = await (selected.id === 'credit' ? payManagedDepositWithCredit : payManagedPartialDepositWithCredit)(result.orderCode)
        if (!paid.ok) { setError(paid.error); refresh(); return }
        refresh()
        navigate(paid.paymentId && selected.id === 'mix' ? `/app/thanh-toan/${paid.paymentId}` : order)
        return
      }
      refresh()
      navigate(payment)
    } catch {
      setError('Chưa xác nhận được thao tác. Bạn hãy kiểm tra trạng thái báo giá hoặc đơn trước khi thử lại.')
      refresh()
    }
  })

  return (
    <Page max={960}>
      <DetailLayout back={() => navigate('/app/don-hang/bao-gia')} title={`Báo giá ${svc.name.toLowerCase()}`}
        status={<StatusDot status={open ? 'wait' : q.status === 'accepted' ? 'done' : 'stop'}>{{ sent: expired ? 'Đã hết hạn' : left(q.expiresAt - Date.now()), accepted: 'Đã chấp nhận', expired: 'Đã hết hạn', rejected: 'Đã từ chối' }[q.status]}</StatusDot>}>
      <p className="text-sm text-ink-3 mb-4 [overflow-wrap:anywhere]"><span className="font-mono">{q.code}</span> · {q.brand} · tạo {day(q.createdAt)}</p>
      <LifecycleStepper order={q.orderCode ? db.orders.find(o => o.code === q.orderCode) : undefined} quoteNote={q.status === 'rejected' ? 'Bạn đã từ chối báo giá. Có thể đặt việc mới khi cần.' : expired ? 'Báo giá đã hết hạn. Bạn có thể yêu cầu báo giá lại.' : undefined} />
      <p className="text-sm my-4">Chấp nhận báo giá sẽ tạo đơn và chuyển sang thanh toán cọc.</p>
      {error && (!open || orderPath) && <p role="alert" className="text-xs text-warn bg-warn/10 rounded-r px-3 py-2">{error}</p>}

      <div className="grid grid-cols-[minmax(0,1fr)_320px] gap-8 max-lg:grid-cols-1">
        <div className="min-w-0 grid gap-6 content-start">
          <section className="min-w-0 border border-line rounded-r2 p-5 grid gap-4 [&_li]:flex-wrap [&_b]:whitespace-normal [&_b]:[overflow-wrap:anywhere]">
            <h2 className="text-sm">Hạng mục</h2>
            <QuoteLines price={q.price} />
          </section>

          <section className="border border-line rounded-r2">
            <button type="button" onClick={() => setBriefOpen((b) => !b)} aria-expanded={briefOpen} className="flex w-full items-center gap-2 px-5 py-3.5 text-sm font-medium">Yêu cầu chi tiết<Icon name="down" size={14} className={`ml-auto transition-transform ${briefOpen ? 'rotate-180' : ''}`} /></button>
            {briefOpen && (
              <dl className="px-5 pb-4 text-[13px]">
                {[['Thương hiệu', q.brand], ['Mô tả', q.style], ['Giao hàng', q.rush ? 'Gấp trong 24 giờ' : `Tiêu chuẩn ${svc.slaDays} ngày`], ['Bàn giao', svc.deliverables.join(' · ')]].map(([k, v]) => (
                  <div key={k} className="grid grid-cols-[100px_minmax(0,1fr)] gap-3 py-2 border-t border-line max-sm:grid-cols-1 max-sm:gap-1"><dt className="text-ink-3">{k}</dt><dd className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]">{k === 'Mô tả' && q.briefFormSnapshot && q.briefAnswers ? <BriefSummary form={q.briefFormSnapshot} answers={q.briefAnswers} fallback={q.style} /> : v}</dd></div>
                ))}
              </dl>
            )}
          </section>

          <section className="grid gap-2 text-[13px] text-ink-2">
            <h2 className="text-sm text-ink">Điều khoản</h2>
            <ul className="grid gap-1.5 list-disc pl-5 marker:text-ink-3">
              <li>{svc.includedRevisions} lượt sửa miễn phí; lượt thêm tính theo bảng giá.</li>
              <li>Cọc {q.price.depositPct}% để bắt đầu; phần còn lại thanh toán khi duyệt bản cuối, trước khi mở tệp gốc.</li>
              <li>Sản phẩm được tạo với sự hỗ trợ của AI và có nhãn nội dung AI theo quy định.</li>
              <li>Bạn nhận toàn quyền sử dụng thương mại sau khi thanh toán đủ.</li>
            </ul>
          </section>
        </div>

        <aside className="min-w-0 [overflow-wrap:anywhere] border border-line rounded-r2 p-5 grid gap-4 content-start self-start lg:sticky lg:top-[77px]">
          <div className="grid gap-0.5">
            <p className="text-xs text-ink-3">{q.price.depositPct === 100 ? 'Thanh toán trước' : `Cọc ${q.price.depositPct}% hôm nay`}</p>
            <p className="text-2xl font-medium tabular-nums">{q.price.depositAmount.toLocaleString('vi-VN')}đ</p>
            <p className="text-xs text-ink-3">trên tổng {q.price.total.toLocaleString('vi-VN')}đ</p>
          </div>
          {open && !orderPath && <QuotePromos quote={q} mode="customer" editable={!saving} onChanged={() => syncApp()} />}
          <p role="status" className="sr-only">{saving ? 'Đang xử lý báo giá…' : ''}</p>
          {orderPath && <a className="text-accent underline min-h-11" href={`#${orderPath}`}>Tiếp tục thanh toán đơn đã tạo</a>}
          {open && !orderPath && (
            <>
              <fieldset className="grid gap-1.5">
                <legend className="text-xs text-ink-3 mb-1.5">Phương thức thanh toán</legend>
                {methods.filter(option => bankReady || option.id === 'credit').map((m) => (
                  <label key={m.id} className={`flex gap-2.5 items-start border rounded-r p-2.5 text-[13px] ${!m.ok ? 'bg-side text-ink-2 cursor-not-allowed' : 'cursor-pointer'} ${selected?.id === m.id ? 'border-accent' : 'border-line hover:bg-side'}`}>
                    <input type="radio" name="method" disabled={!m.ok || saving} checked={selected?.id === m.id} onChange={() => setMethod(m.id)} className="mt-0.5 accent-accent" />
                    <span><span className="block font-medium">{m.label}</span><span className="block text-xs text-ink-3">{m.sub}</span></span>
                  </label>
                ))}
              </fieldset>
              <label className="flex gap-2.5 items-start text-[13px] text-ink-2 cursor-pointer">
                <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 size-4 accent-accent" />
                Tôi đồng ý với điều khoản, gồm việc sản phẩm có sự hỗ trợ của AI.
              </label>
              {error && <p role="alert" className="text-xs text-warn bg-warn/10 rounded-r px-3 py-2">{error}</p>}
              {!selected && <p className="text-sm">Chưa có phương thức khả dụng. Bạn có thể <a className="underline" href="#/app/chat">nhắn Studio</a>.</p>}
              <Btn kind="primary" size="l" disabled={!agree || saving || !selected} onClick={accept}>{saving ? 'Đang tạo đơn…' : 'Chấp nhận & thanh toán cọc'}</Btn>
              <Btn size="l" kind="plain" onClick={() => setRej(true)}>Từ chối báo giá</Btn>
            </>
          )}
          {q.status === 'accepted' && <Btn kind="primary" size="l" onClick={() => navigate(`/app/don-hang/${q.orderCode}`)}>Xem đơn {q.orderCode}</Btn>}
          {expired && <><p className="text-[13px] text-ink-3">Báo giá đã hết hạn. Giá có thể thay đổi theo bảng giá mới.</p><Btn kind="primary" size="l" disabled={saving} onClick={() => startSaving(async () => {
            setError('')
            try {
              const result = await requoteManagedQuote(q.code)
              if (!result.ok) { setError(result.error); return }
              refresh()
              navigate(`/app/bao-gia/${result.code}`)
            } catch { setError('Chưa tạo được báo giá mới. Bạn hãy kiểm tra danh sách báo giá trước khi thử lại.') }
          })}>{saving ? 'Đang tạo…' : 'Yêu cầu báo giá lại'}</Btn></>}
          {q.status === 'rejected' && <p className="text-[13px] text-ink-3">Bạn đã từ chối: {q.rejectReason}</p>}
          {bankReady && <p className="text-xs text-ink-3 flex gap-1.5 items-center"><Icon name="shield" size={13} /> Chuyển khoản VietQR · Trạng thái cập nhật sau đối soát</p>}
        </aside>
      </div>

      {rej && (
        <Modal title="Từ chối báo giá?" onClose={() => setRej(false)}>
          <fieldset className="grid gap-1.5">
            <legend className="text-[13px] text-ink-3 mb-1.5">Lý do giúp studio cải thiện báo giá</legend>
            {REASONS.map((r) => (
              <label key={r} className="flex gap-2.5 items-center text-[13px] min-h-9 px-2 rounded-r hover:bg-soft cursor-pointer"><input type="radio" name="r" checked={reason === r} onChange={() => setReason(r)} className="accent-accent" />{r}</label>
            ))}
          </fieldset>
          {error && <p role="alert" className="text-xs text-warn bg-warn/10 rounded-r px-3 py-2">{error}</p>}
          <div className="flex gap-2 justify-end"><Btn onClick={() => setRej(false)}>Hủy</Btn><Btn kind="primary" disabled={saving} onClick={() => startSaving(async () => {
            setError('')
            try {
              const result = await rejectManagedQuote(q.code, reason)
              if (!result.ok) { setError(result.error ?? 'Chưa thể từ chối báo giá.'); return }
              refresh()
              setRej(false)
            } catch { setError('Chưa xác nhận được việc từ chối. Bạn hãy kiểm tra trạng thái rồi thử lại.'); refresh() }
          })}>{saving ? 'Đang lưu…' : 'Từ chối'}</Btn></div>
        </Modal>
      )}
      </DetailLayout>
    </Page>
  )
}
