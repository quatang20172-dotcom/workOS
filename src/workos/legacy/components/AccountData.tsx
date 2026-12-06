import { useEffect, useRef, useState, useTransition } from 'react'
import { exportOwnData, listOwnDataRequests, requestAccountDeletion, type DataRequest } from '@/workos/actions/dataRequests'
import { Btn, Modal } from '../ui'

export default function AccountData() {
  const [requests, setRequests] = useState<DataRequest[]>([])
  const [loaded, setLoaded] = useState(false)
  const [step, setStep] = useState(0)
  const confirmationInput = useRef<HTMLInputElement>(null)
  useEffect(() => { if (step === 2) confirmationInput.current?.focus() }, [step])
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [pending, start] = useTransition()
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    void listOwnDataRequests().then(rows => { if (active) { setRequests(rows); setLoaded(true); setError('') } }).catch(() => { if (active) setError('Chưa tải được trạng thái yêu cầu. Bạn hãy bấm Làm mới trạng thái.') })
    return () => { active = false }
  }, [revision])
  const refresh = () => setRevision(v => v + 1)
  return <section className="grid gap-3 border border-line rounded-r2 p-5">
    <h2 className="text-sm">Dữ liệu & quyền riêng tư</h2>
    <p className="text-[13px] text-ink-3">Tải JSON gồm hồ sơ, đơn hàng, báo giá, sổ credit và thương hiệu của bạn. Yêu cầu xóa được Studio xem xét; chứng từ tài chính cần được lưu giữ. Gửi yêu cầu không tự động xóa tài khoản.</p>
    <div className="flex gap-2 flex-wrap"><Btn disabled={pending} onClick={() => start(async () => {
      try {
        setError('')
        const data = await exportOwnData()
        const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
        const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'du-lieu-tai-khoan.json'; anchor.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
        refresh()
      } catch (e) { setError(e instanceof Error ? e.message : 'Chưa thể xuất dữ liệu.') }
    })}>Tải dữ liệu của tôi</Btn><Btn disabled={pending || requests.some(row => row.kind === 'delete' && row.status === 'open')} onClick={() => { setStep(1); setConfirmation(''); setError('') }}>Yêu cầu xóa tài khoản</Btn><Btn disabled={pending} onClick={refresh}>Làm mới trạng thái</Btn></div>
    <p role="status" className="sr-only">{pending ? 'Đang xử lý yêu cầu dữ liệu…' : ''}</p>
    {error && !step && <p role="alert" className="text-sm text-warn">{error}</p>}
    {!loaded && error ? null : !loaded ? <p role="status" className="text-xs">Đang tải trạng thái…</p> : !requests.length ? <p className="text-xs text-ink-3">Chưa có yêu cầu.</p> : <ul className="grid gap-2 text-xs">{requests.map(row => <li key={row.id}>{row.kind === 'export' ? 'Xuất dữ liệu' : 'Xóa tài khoản'} · {{ open: 'Đang chờ Studio', done: 'Đã xử lý', rejected: 'Đã từ chối' }[row.status]} · {new Date(row.createdAt).toLocaleString('vi-VN')}{row.note && <p>{row.note}</p>}</li>)}</ul>}
    {step > 0 && <Modal title="Yêu cầu xóa tài khoản" onClose={() => { if (!pending) setStep(0) }}>
      <p className="text-sm">Studio sẽ xem xét phạm vi xóa và giữ chứng từ tài chính theo quy định. Tài khoản chưa bị xóa khi bạn gửi yêu cầu.</p>
      {step === 1 ? <div className="flex gap-2"><Btn onClick={() => setStep(0)}>Hủy</Btn><Btn onClick={() => setStep(2)}>Tôi hiểu · Tiếp tục</Btn></div> : <>
        <label className="grid gap-1 text-sm">Nhập XÓA để gửi yêu cầu<input ref={confirmationInput} className="border border-line rounded-r h-11 px-3" value={confirmation} onChange={e => setConfirmation(e.target.value)} /></label>
        {error && <p role="alert" className="text-sm text-warn">{error}</p>}
        <div className="flex gap-2"><Btn disabled={pending} onClick={() => setStep(0)}>Hủy</Btn><Btn kind="primary" disabled={pending || confirmation !== 'XÓA'} onClick={() => start(async () => {
          try { setError(''); await requestAccountDeletion({ confirmation }); setStep(0); refresh() }
          catch (e) { setError(e instanceof Error ? e.message : 'Chưa thể gửi yêu cầu.') }
        })}>{pending ? 'Đang gửi…' : 'Gửi yêu cầu xóa'}</Btn></div>
      </>}
    </Modal>}
  </section>
}
