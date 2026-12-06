import { useEffect, useState, useTransition, type ReactNode } from 'react'
import { changeOwnPassword, getAccountSecurity, logoutAppUser, resetUserPassword } from '@/workos/actions/appAuth'
import { useStore } from '../store'
import { navigate, useRoute } from '../router'
import { Btn, Modal, Page, PageHead } from '../ui'

export function PasswordBoundary({ children }: { children: ReactNode }) {
  const route = useRoute().join('/')
  const [state, setState] = useState<'loading' | 'ready' | 'required' | 'error'>('loading')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let active = true
    void getAccountSecurity().then(result => {
      if (active) setState(result.mustChangePassword ? 'required' : 'ready')
    }).catch(() => { if (active) setState('error') })
    return () => { active = false }
  }, [route, retry])
  if (state === 'loading') return <p role="status" className="p-6">Đang kiểm tra phiên đăng nhập…</p>
  if (state === 'error') return <div className="p-6"><p role="alert">Không kiểm tra được phiên đăng nhập. Bạn hãy thử lại.</p><Btn onClick={() => setRetry(v => v + 1)}>Thử lại</Btn></div>
  if (state === 'required') return <PasswordPage required onDone={() => { setState('ready'); navigate('/app') }} />
  return children
}

export function PasswordPage({ required = false, onDone, embedded = false }: { required?: boolean; onDone?: () => void; embedded?: boolean }) {
  const { syncApp, logout } = useStore()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [pending, start] = useTransition()
  const field = 'h-11 px-3 border border-line rounded-r text-sm w-full'
  return <Page max={600}>
    <PageHead title="Mật khẩu" level={embedded ? 2 : undefined} sub={required ? 'Bạn cần đổi mật khẩu tạm trước khi tiếp tục.' : 'Đổi mật khẩu tài khoản của bạn.'} />
    <form className="grid gap-4" onSubmit={e => {
      e.preventDefault(); setError(''); setMessage('')
      if (next !== confirm) { setError('Xác nhận mật khẩu chưa khớp. Bạn hãy nhập lại mật khẩu mới.'); return }
      start(async () => {
        try {
          const result = await changeOwnPassword({ current, next })
          if (!result.ok) { setError(result.error); return }
          setCurrent(''); setNext(''); setConfirm(''); setMessage('Đã đổi mật khẩu.')
          await syncApp()
          onDone?.()
        } catch (e) { setError(e instanceof Error ? e.message : 'Chưa thể đổi mật khẩu.') }
      })
    }}>
      <label className="grid gap-1 text-sm">Mật khẩu hiện tại<input required type="password" autoComplete="current-password" maxLength={1024} value={current} onChange={e => setCurrent(e.target.value)} className={field} /></label>
      <label className="grid gap-1 text-sm">Mật khẩu mới<input required type="password" autoComplete="new-password" minLength={8} maxLength={1024} value={next} onChange={e => setNext(e.target.value)} className={field} /></label>
      <label className="grid gap-1 text-sm">Nhập lại mật khẩu mới<input required type="password" autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} className={field} /></label>
      {error && <p role="alert" className="text-sm text-warn">{error}</p>}<p role="status" className="text-sm text-ok" hidden={!pending && !message}>{pending ? 'Đang đổi mật khẩu…' : message}</p>
      <div className="flex gap-2 flex-wrap"><Btn type="submit" kind="primary" disabled={pending}>{pending ? 'Đang đổi…' : 'Đổi mật khẩu'}</Btn>
        {!required && <Btn onClick={() => navigate('/app')}>Về tổng quan</Btn>}
        {required && <Btn disabled={pending} onClick={async () => { await logoutAppUser(); logout(); window.location.hash = '/dang-nhap'; window.location.reload() }}>Đăng xuất</Btn>}
      </div>
    </form>
  </Page>
}

export function ResetPasswordButton({ userId }: { userId: string }) {
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [pending, start] = useTransition()
  const close = () => { if (!pending) { setOpen(false); setPassword(''); setError('') } }
  return <><Btn size="s" onClick={() => { setPassword(''); setError(''); setOpen(true) }}>Đặt mật khẩu tạm</Btn>
    {open && <Modal title="Đặt mật khẩu tạm" onClose={close}>
      {password ? <><p className="text-sm">Chỉ hiển thị lần này. Chuyển riêng cho người dùng; họ phải đổi khi đăng nhập.</p><output aria-label="Mật khẩu tạm" className="p-3 bg-soft font-mono break-all select-all">{password}</output><Btn onClick={close}>Đã ghi lại · Đóng</Btn></> : <>
        <p className="text-sm">Mật khẩu hiện tại sẽ được thay thế. Người dùng phải đổi mật khẩu tạm trước khi sử dụng tài khoản.</p>
        {error && <p role="alert" className="text-sm text-warn">{error}</p>}
        <div className="flex gap-2"><Btn disabled={pending} onClick={close}>Hủy</Btn><Btn kind="primary" disabled={pending} onClick={() => start(async () => {
          try { setError(''); const result = await resetUserPassword({ userId }); setPassword(result.temporaryPassword) }
          catch (e) { setError(e instanceof Error ? e.message : 'Chưa thể cấp mật khẩu tạm.') }
        })}>{pending ? 'Đang cấp…' : 'Xác nhận cấp mật khẩu tạm'}</Btn></div>
      </>}
    </Modal>}
  </>
}
