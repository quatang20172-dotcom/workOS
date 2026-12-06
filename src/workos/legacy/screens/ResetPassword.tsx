import { useEffect, useState, useTransition } from 'react'
import { supabase } from '@/integrations/supabase/client'
import { updatePasswordErrorMessage } from '@/workos/lib/auth-errors'
import { Btn, Icon } from '../ui'

/** True when the page was opened from a Supabase recovery link (redirectTo /?reset=1, tokens in the #fragment). */
export function isPasswordRecoveryUrl(loc: { search: string; hash: string } = location) {
  return new URLSearchParams(loc.search).get('reset') === '1' || /(^|[#&])type=recovery(&|$)/.test(loc.hash)
}

const recoveryError = (hash: string) => {
  const params = new URLSearchParams(hash.replace(/^#\/?/, ''))
  const code = params.get('error_code') ?? params.get('error')
  if (!code) return ''
  return /expired|otp/i.test(code) ? 'Liên kết đặt lại đã hết hạn hoặc đã được dùng. Vui lòng yêu cầu liên kết mới.' : 'Liên kết đặt lại không hợp lệ. Vui lòng yêu cầu liên kết mới.'
}

const leave = (path: string) => { history.replaceState(null, '', `${location.pathname}#${path}`); dispatchEvent(new HashChangeEvent('hashchange')) }

/** #/dat-lai-mat-khau: sets a new password with supabase.auth.updateUser after a recovery link signed the user in. */
export default function ResetPassword() {
  const [ready, setReady] = useState<'checking' | 'ok' | 'missing'>('checking')
  const [linkError] = useState(() => recoveryError(location.hash) || recoveryError('#' + location.search.replace(/^\?/, '')))
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [show, setShow] = useState(false)
  const [err, setErr] = useState('')
  const [done, setDone] = useState(false)
  const [pending, startTransition] = useTransition()

  useEffect(() => {
    if (linkError) return
    let alive = true
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (alive && session && (event === 'PASSWORD_RECOVERY' || event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) {
        setReady('ok')
        history.replaceState(null, '', `${location.pathname}#/dat-lai-mat-khau`)
      }
    })
    void supabase.auth.getSession().then(({ data: current }) => { if (alive && current.session) setReady('ok') }).catch(() => undefined)
    const timer = setTimeout(() => { if (alive) setReady(r => (r === 'ok' ? r : 'missing')) }, 6000)
    return () => { alive = false; clearTimeout(timer); data.subscription.unsubscribe() }
  }, [linkError])

  const submit = () => {
    if (pending || ready !== 'ok' || linkError) return
    setErr('')
    if (password.length < 8) { document.getElementById('reset-password')?.focus(); return setErr('Mật khẩu cần ít nhất 8 ký tự.') }
    if (password !== confirm) { document.getElementById('reset-confirm')?.focus(); return setErr('Hai mật khẩu chưa khớp.') }
    startTransition(async () => {
      try {
        const { error } = await supabase.auth.updateUser({ password })
        if (error) {
          const message = updatePasswordErrorMessage(error)
          setErr(message)
          if (/hết hạn/.test(message)) setReady('missing')
          return
        }
        setPassword(''); setConfirm(''); setDone(true)
        await supabase.auth.signOut().catch(() => undefined)
      } catch { setErr('Không kết nối được máy chủ. Vui lòng thử lại sau.') }
    })
  }

  const input = 'h-11 w-full min-w-0 rounded-r border border-line px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/15'
  return (
    <main className="min-h-dvh grid place-items-center bg-white p-6 max-sm:px-4">
      <div className="w-full max-w-[420px] grid gap-6">
        <a href="#/" className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold"><span className="grid size-8 place-items-center rounded-full bg-studio-dark text-studio-lime"><Icon name="spark" size={15} /></span>AI Studio</a>
        <div className="grid gap-1.5"><h1 className="text-2xl">Đặt lại mật khẩu</h1><p className="text-sm text-ink-3">Tạo mật khẩu mới cho tài khoản của bạn.</p></div>
        {done ? <div role="status" className="grid gap-3 rounded-r2 border border-line p-4">
          <p className="flex items-start gap-2 text-sm"><Icon name="check" size={16} className="mt-0.5 flex-none text-ok" />Đã đặt lại mật khẩu. Bạn đăng nhập lại bằng mật khẩu mới nhé.</p>
          <Btn kind="primary" size="l" onClick={() => leave('/dang-nhap')}>Đăng nhập</Btn>
        </div> : linkError || ready === 'missing' ? <div role="alert" className="grid gap-3 rounded-r2 border border-line p-4">
          <p className="text-sm">{linkError || 'Liên kết đặt lại không hợp lệ hoặc đã hết hạn. Vui lòng mở lại liên kết trong email, hoặc yêu cầu liên kết mới ở trang đăng nhập.'}</p>
          <Btn kind="primary" size="l" onClick={() => leave('/dang-nhap')}>Về trang đăng nhập</Btn>
        </div> : ready === 'checking' ? <p role="status" className="flex items-center gap-2 text-sm text-ink-3"><span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-line border-t-accent" />Đang kiểm tra liên kết…</p>
        : <form className="grid gap-4" noValidate aria-busy={pending} onSubmit={(e) => { e.preventDefault(); submit() }}>
          <div className="grid gap-1.5">
            <label htmlFor="reset-password" className="text-[13px] font-medium">Mật khẩu mới</label>
            <div className="relative">
              <input id="reset-password" name="new-password" type={show ? 'text' : 'password'} autoComplete="new-password" minLength={8} maxLength={1024} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Tối thiểu 8 ký tự" className={`${input} pr-16`} />
              <button type="button" onClick={() => setShow(v => !v)} aria-pressed={show} aria-label={show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} className="absolute inset-y-0 right-0 flex min-w-11 items-center justify-center gap-1 px-3 text-xs font-medium text-ink-3 hover:text-ink"><Icon name="eye" size={15} />{show ? 'Ẩn' : 'Hiện'}</button>
            </div>
          </div>
          <div className="grid gap-1.5">
            <label htmlFor="reset-confirm" className="text-[13px] font-medium">Nhập lại mật khẩu mới</label>
            <input id="reset-confirm" name="confirm-password" type={show ? 'text' : 'password'} autoComplete="new-password" minLength={8} maxLength={1024} required value={confirm} onChange={(e) => setConfirm(e.target.value)} className={input} />
          </div>
          {err && <p role="alert" className="flex items-start gap-2 rounded-r bg-red-50 px-3 py-2 text-[13px] text-red-700"><Icon name="x" size={14} className="mt-0.5 flex-none" />{err}</p>}
          <Btn type="submit" kind="primary" size="l" disabled={pending} className="h-12 text-[15px]">{pending && <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}{pending ? 'Đang lưu…' : 'Lưu mật khẩu mới'}</Btn>
        </form>}
      </div>
    </main>
  )
}
