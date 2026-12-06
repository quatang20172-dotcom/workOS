import { useEffect, useState, useTransition } from 'react'
import { payManagedDepositWithCredit, payManagedFinalWithCredit, renewManagedPayment } from '@/workos/actions/payment'
import { hasBankTransfer } from '@/workos/lib/bank-transfer'
import { buildVietQrUrl } from '@/workos/lib/vietqr'
import { findPlan, findService } from '../../lib/catalog'
import { navigate } from '../../router'
import { useStore, useMine } from '../../store'
import { Btn, Icon, Page, PageHead, vnd } from '../../ui'

export function Copy({ label, value, mono = false, strong = false }: { label: string; value: string; mono?: boolean; strong?: boolean }) {
  const [status, setStatus] = useState<'idle' | 'copying' | 'copied' | 'error'>('idle')
  const ok = status === 'copied'
  useEffect(() => {
    if (!ok) return
    const timer = setTimeout(() => setStatus('idle'), 1400)
    return () => clearTimeout(timer)
  }, [ok])
  const copy = async () => {
    setStatus('copying')
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
      await navigator.clipboard.writeText(value.replace(/[.đ\s]/g, mono ? '' : ' ').trim())
      setStatus('copied')
    } catch { setStatus('error') }
  }
  return (
    <div className="flex flex-wrap items-center gap-3 py-2.5 border-t border-line first:border-t-0">
      <div className="flex-1 min-w-0"><p className="text-xs text-ink-3">{label}</p><p className={`${mono ? 'font-mono' : ''} ${strong ? 'text-base font-medium' : 'text-sm'} [overflow-wrap:anywhere] tabular-nums`}>{value}</p></div>
      <button type="button" onClick={() => void copy()} disabled={status === 'copying'} className="inline-flex items-center gap-1 text-[13px] text-accent font-medium min-h-11 px-2 rounded-r hover:bg-soft" aria-label={`Sao chép ${label}`}>
        <Icon name={ok ? 'check' : 'copy'} size={14} /> {status === 'copying' ? 'Đang chép…' : ok ? 'Đã chép' : 'Chép'}
      </button>
      <span role="status" className="sr-only">{ok ? `Đã sao chép ${label}` : ''}</span>
      {status === 'error' && <p role="alert" className="basis-full text-xs text-warn">Không sao chép được. Bạn hãy chọn và chép thông tin thủ công.</p>}
    </div>
  )
}

const KIND = { deposit: 'Thanh toán cọc', final: 'Thanh toán phần còn lại', revision: 'Mua thêm lượt sửa', plan: 'Mua gói tháng', resource: 'Mua tài nguyên số' }

export default function Payment({ id }: { id: string }) {
  const db = useMine()
  const { db: all, syncApp, appLoading, appLoadError } = useStore()
  const cfg = all.settings
  const p = db.payments.find((x) => x.id === id)
  const [now, setNow] = useState(Date.now())
  const [renewing, startRenewing] = useTransition()
  const [payingCredit, startPayingCredit] = useTransition()
  const [error, setError] = useState('')
  const [shared, setShared] = useState(false)
  const [qrFailed, setQrFailed] = useState(false)
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t) }, [])
  useEffect(() => {
    if (p?.status !== 'pending') return
    const timer = setInterval(() => { void syncApp().catch(() => undefined) }, 5000)
    return () => clearInterval(timer)
  }, [p?.status, syncApp])
  if (!p && appLoading) return <Page><p role="status">Đang tải giao dịch…</p></Page>
  if (!p && appLoadError) return <Page><p role="alert">{appLoadError}</p><Btn onClick={() => void syncApp().catch(() => undefined)}>Thử lại</Btn></Page>
  if (!p) return <Page><PageHead title="Không tìm thấy giao dịch" back={() => navigate('/app')} /></Page>
  const o = p.orderCode ? db.orders.find((x) => x.code === p.orderCode) : undefined
  const plan = p.planCode ? findPlan(p.planCode) : undefined
  const svc = o ? findService(o.service)! : undefined
  const ms = Math.max(0, p.expiresAt - now)
  const mm = String(Math.floor(ms / 60000)).padStart(2, '0'), ss = String(Math.floor(ms / 1000) % 60).padStart(2, '0')
  const back = p.kind === 'resource' ? '/app/tai-nguyen' : o ? `/app/don-hang/${o.code}${p.kind === 'revision' ? '/duyet' : ''}` : '/app/goi'
  const subtitle = p.kind === 'resource'
    ? <>Tài nguyên · {p.resourceName ?? 'Sản phẩm số'}</>
    : o && svc ? <>Đơn <span className="font-mono">{o.code}</span> · {svc.name} · {o.brand}</> : <>Gói {plan?.name} · nhận {vnd(plan?.credit ?? 0)} credit</>

  const sharePayment = async () => {
    const text = `${cfg.bankName}\nSố tài khoản: ${cfg.bankAccount}\nChủ tài khoản: ${cfg.accountName}\nSố tiền: ${vnd(p.amount)}\nNội dung: ${p.ref}`
    try {
      if (navigator.share) await navigator.share({ title: 'Thông tin chuyển khoản AI Studio', text })
      else await navigator.clipboard.writeText(text)
      setShared(true)
      setTimeout(() => setShared(false), 1800)
    } catch (cause) {
      if (!(cause instanceof Error && cause.name === 'AbortError')) setError('Không chia sẻ hoặc sao chép được. Bạn hãy chép thông tin thủ công.')
    }
  }

  if (p.status === 'paid') {
    const next = p.kind === 'resource' ? 'Tài nguyên đã được giao vào Kho của tôi.' : p.kind === 'plan' ? `Gói ${plan?.name} đã kích hoạt, credit đã vào tài khoản.` : p.kind === 'deposit' ? 'Studio đã ghi nhận khoản cọc này.' : p.kind === 'final' ? 'Bạn có thể kiểm tra tệp gốc trong đơn hàng.' : 'Bạn đã có thêm 1 lượt sửa. Quay lại để gửi góp ý.'
    return (
      <div className="px-8 py-16 max-md:px-4 max-w-[520px] mx-auto w-full grid gap-5 text-center justify-items-center enter">
        <span className="size-12 rounded-full bg-ok/10 text-ok grid place-items-center"><Icon name="check" size={22} /></span>
        <div className="grid gap-1.5"><h1 className="text-xl">Đã nhận {vnd(p.amount)}</h1><p className="text-[13px] text-ink-3">{next}</p></div>
        <p className="text-xs text-ink-3">Biên nhận thanh toán không phải hóa đơn thuế.</p>
        <div className="flex gap-2 max-sm:flex-col max-sm:w-full">
          <Btn kind="primary" size="l" onClick={() => navigate(p.kind === 'resource' ? '/app/tai-nguyen/cua-toi' : p.kind === 'final' && o ? `/app/don-hang/${o.code}/tep` : back)}>{p.kind === 'resource' ? 'Mở Kho của tôi' : p.kind === 'plan' ? 'Xem gói tháng' : p.kind === 'final' ? 'Đến mục tệp' : p.kind === 'revision' ? 'Gửi góp ý' : 'Xem tiến độ đơn'}</Btn>
          {o && <Btn size="l" onClick={() => navigate(`/app/don-hang/${o.code}/thanh-toan`)}>Xem biên nhận</Btn>}
        </div>
      </div>
    )
  }
  const expired = p.status === 'expired' || ms === 0
  const bankReady = hasBankTransfer(cfg)
  const partialDeposit = p.kind === 'deposit' && (o?.paid ?? 0) > 0
  const isOrderPayment = p.kind === 'deposit' || p.kind === 'final' || p.kind === 'revision'
  const closed = isOrderPayment && (!o || o.status === 'canceled' || (p.kind === 'deposit' && o.status !== 'awaiting_deposit') || (p.kind === 'final' && o.status !== 'awaiting_final'))
  const canPayCredit = !closed && p.status === 'pending' && (p.kind === 'final' || p.kind === 'deposit') && db.credit >= p.amount
  const refresh = () => void syncApp().catch(() => undefined)

  return (
    <Page max={920}>
      <PageHead back={() => navigate(back)} title={KIND[p.kind]} sub={subtitle} />
      {appLoadError && <p role="alert">{appLoadError} <Btn onClick={refresh}>Thử tải lại</Btn></p>}
      {closed && <p role="status">Giao dịch này không còn khả dụng. Bạn có thể <a className="underline" href={`#${back}`}>quay lại</a> để kiểm tra trạng thái.</p>}
      {canPayCredit && (
        <div className="flex items-center gap-3 px-4 py-3 rounded-r2 bg-soft text-[13px] max-sm:flex-wrap"><Icon name="card" /><p className="flex-1">Bạn có <b>{vnd(db.credit)}</b> credit — đủ để trả khoản này.</p><Btn size="s" kind="primary" disabled={payingCredit} onClick={() => startPayingCredit(async () => {
          setError('')
          if (!o) return
          try {
          const result = p.kind === 'deposit' ? await payManagedDepositWithCredit(o.code) : await payManagedFinalWithCredit(o.code)
          if (!result.ok) { setError(result.error); return }
          if (p.kind === 'deposit') window.__lovableEvents?.track?.('project.quote_deposit_paid', { payment_method: 'credit', amount_vnd: p.amount })
          refresh()
          navigate(p.kind === 'deposit' ? `/app/don-hang/${o.code}` : `/app/don-hang/${o.code}/tep`)
          } catch { setError('Chưa xác nhận được thanh toán. Bạn hãy kiểm tra trạng thái trước khi thử lại.'); refresh() }
        })}>{payingCredit ? 'Đang xử lý…' : 'Trả bằng credit'}</Btn></div>
      )}
      {error && <p role="alert" className="text-sm text-warn">{error}</p>}
      {!closed && !bankReady && !canPayCredit && <p role="status">Chưa có phương thức thanh toán khả dụng. Bạn có thể <a className="underline" href="#/app/chat">nhắn Studio để được hướng dẫn</a>.</p>}
      {!closed && bankReady && <div className="grid grid-cols-[300px_minmax(0,1fr)] gap-8 max-md:grid-cols-1 max-md:gap-6">
        <section className="border border-line rounded-r2 p-5 grid gap-4 justify-items-center text-center content-start">
          <p className="font-medium text-sm">Chuyển khoản ngân hàng</p>
          <p className="text-xs text-ink-3">Trạng thái cập nhật sau khi khoản chuyển được đối soát.</p>
          {(() => {
            const qrUrl = !expired ? buildVietQrUrl({
              bankName: cfg.bankName,
              bankAccount: cfg.bankAccount,
              accountName: cfg.accountName,
              amount: p.amount,
              ref: p.ref,
            }) : null
            if (qrUrl && !qrFailed) {
              return (
                <div className="grid gap-2 justify-items-center">
                  <img
                    src={qrUrl}
                    width={220}
                    height={260}
                    alt={`Mã VietQR thanh toán ${p.ref}`}
                    onError={() => setQrFailed(true)}
                    className="w-[220px] h-auto rounded-r2 border border-line bg-white p-1"
                  />
                  <a href={qrUrl} target="_blank" rel="noreferrer" className="text-xs text-accent hover:underline">Mở ảnh QR lớn</a>
                </div>
              )
            }
            return <div className="size-[120px] grid place-items-center border border-line rounded-r2 text-ink-3"><Icon name="card" size={40} /></div>
          })()}
          {qrFailed && !expired && <p role="status" className="text-sm text-ink-2">Không tải được mã QR. Bạn có thể chuyển khoản bằng thông tin ngân hàng bên cạnh hoặc bên dưới.</p>}
          {expired ? (
            <div className="grid gap-2 justify-items-center">
              <p className="text-[13px] text-warn">Yêu cầu thanh toán đã hết hạn. Nếu đã chuyển tiền, liên hệ Studio để đối soát.</p>
              {partialDeposit ? <a className="underline" href="#/app/chat">Nhắn Studio để đối soát phần cọc đã trả</a> : <Btn kind="primary" disabled={renewing} onClick={() => startRenewing(async () => {
                setError('')
                try {
                  const result = await renewManagedPayment(p.id)
                  if (!result.ok || !result.paymentId) { setError(result.ok ? 'Chưa thể tạo mã mới.' : result.error); return }
                  refresh()
                  setQrFailed(false)
                  navigate(`/app/thanh-toan/${result.paymentId}`)
                } catch { setError('Chưa xác nhận được mã mới. Bạn hãy tải lại giao dịch trước khi thử lại.'); refresh() }
              })}>{renewing ? 'Đang tạo…' : 'Tạo mã mới'}</Btn>}
            </div>
          ) : (
            <>
              <p className="text-2xl font-medium tabular-nums">{vnd(p.amount)}</p>
              <p className="inline-flex items-center gap-2 text-[13px] text-ink-2"><span className="size-2 rounded-full bg-accent live" /> Đang chờ thanh toán · <span className="font-mono text-ink">{mm}:{ss}</span></p>
              <Btn size="l" className="w-full md:hidden" onClick={sharePayment}><Icon name={shared ? 'check' : 'phone'} size={15} /> {shared ? 'Đã mở chia sẻ' : 'Chia sẻ thông tin thanh toán'}</Btn>
            </>
          )}
        </section>

        {!expired && <section className="grid gap-6 content-start">
          <div className="border border-line rounded-r2 px-4 py-1.5">
            <Copy label="Ngân hàng" value={cfg.bankName} />
            <Copy label="Số tài khoản" value={cfg.bankAccount} mono />
            <Copy label="Chủ tài khoản" value={cfg.accountName} />
            <Copy label="Số tiền" value={vnd(p.amount)} mono strong />
            <div className="border-t border-line">
              <Copy label="Nội dung chuyển khoản" value={p.ref} mono strong />
              <p className="text-xs text-warn flex gap-1.5 items-center pb-2.5"><Icon name="shield" size={13} /> Giữ nguyên nội dung để Studio đối soát.</p>
            </div>
          </div>
          <ol className="grid gap-3 text-[13px] text-ink-2">
            {['Mở app ngân hàng, chọn chuyển khoản.', `Kiểm tra số tiền và nội dung ${p.ref}.`, 'Studio kiểm tra và xác nhận khoản chuyển; trạng thái sẽ cập nhật sau khi đối soát.'].map((s, i) => (
              <li key={i} className="flex gap-3"><span className="size-5 rounded-full border border-line grid place-items-center font-mono text-xs text-ink-3 flex-none">{i + 1}</span>{s}</li>
            ))}
          </ol>
          <div className="flex items-center gap-2 text-xs text-ink-3 border-t border-line pt-4 flex-wrap">
            <Icon name="shield" size={13} /> Trạng thái cập nhật sau khi xác nhận thanh toán · Không lưu thông tin thẻ
          </div>
        </section>}
      </div>}
    </Page>
  )
}
