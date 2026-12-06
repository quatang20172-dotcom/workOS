import { useEffect, useRef, useState, useTransition } from 'react'
import { getPasswordSupport, loginAppUser, registerAppUser, requestPasswordReset } from '@/workos/actions/appAuth'
import { getPublicLegal } from '@/workos/actions/legal'
import { SIGNUP_CONFIRM_NOTICE } from '@/workos/lib/auth-errors'
import { navigate } from '../router'
import { useStore } from '../store'
import { Btn, Icon, Modal } from '../ui'
import { staffReturnDestination } from '@/workos/lib/login-destination'

type LoginPortal = 'agent' | 'shop' | 'partner' | 'shop-staff'
type FieldName = 'name' | 'email' | 'password'
const portals = [
  { id: 'studio', title: 'Studio', description: 'Quản lý công việc và duyệt sản phẩm cùng đội ngũ Studio.', href: '#/admin/dang-nhap' },
  { id: 'customer', title: 'Khách hàng', description: 'Đặt việc, góp ý trên bản nháp và nhận sản phẩm đã duyệt.', href: '#/dang-nhap' },
  { id: 'partner', title: 'Đối tác', description: 'Ứng tuyển việc phù hợp, giao bài và theo dõi thanh toán. Đăng nhập bằng tài khoản Studio đã mời.', href: '#/doi-tac' },
  { id: 'agent', title: 'Vận hành agent', description: 'Theo dõi agent và công việc được phân quyền cho bạn.', href: '#/agent/dang-nhap' },
  { id: 'shop', title: 'Cửa hàng', description: 'Xem hóa đơn và quản lý trợ lý bán hàng của cửa hàng.', href: '#/cua-hang/dang-nhap' },
  { id: 'shop-staff', title: 'Nhân viên shop', description: 'Nhận khách quan tâm và cập nhật kết quả bằng tài khoản chủ shop đã thêm.', href: '#/nv' },
] as const

const BENEFITS = [
  ['Đặt việc trong 3 phút', 'Chọn gói hoặc dịch vụ lẻ, kể nhu cầu — giá rõ ngay từ đầu.'],
  ['Duyệt trực quan', 'Ghim góp ý thẳng lên bản nháp, so sánh từng phiên bản.'],
  ['Chuyên viên kiểm tra', 'Mỗi sản phẩm được người duyệt trước khi giao tệp gốc.'],
] as const

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Turns raw auth/network failures into short Vietnamese messages. */
export function friendlyAuthError(message: string) {
  if (/failed to fetch|network|fetch failed|timeout|timed out|load failed|ECONN|503|502/i.test(message)) return 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại sau ít phút.'
  if (/already|registered|exists|đã có tài khoản/i.test(message)) return 'Email này đã có tài khoản. Hãy chuyển sang “Đăng nhập” hoặc dùng email khác.'
  return message
}

/** Simple 0–3 strength score used only for the hint under the password field. */
export function passwordStrength(password: string) {
  if (password.length < 8) return 0
  let score = 1
  if (/[a-zA-Z]/.test(password) && /\d/.test(password)) score++
  if (password.length >= 12 || /[^a-zA-Z0-9]/.test(password)) score++
  return score
}
const STRENGTH = ['Quá ngắn', 'Tạm được', 'Khá mạnh', 'Mạnh'] as const

export default function Login({ admin = false, portal, initialMode = 'login', orderIntent = false }: { admin?: boolean; portal?: LoginPortal; initialMode?: 'login' | 'register'; orderIntent?: boolean }) {
  const [returnHash] = useState(() => window.location.hash)
  const { login, adminLogin, syncApp } = useStore()
  const [mode, setMode] = useState<'login' | 'register'>(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [name, setName] = useState('')
  const [consent, setConsent] = useState(false)
  const [legalVersion, setLegalVersion] = useState('')
  useEffect(() => { void getPublicLegal().then(v => setLegalVersion(v.legalVersion)).catch(() => setLegalVersion('')) }, [])
  const [businessName, setBusinessName] = useState('')
  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({})
  const [attempted, setAttempted] = useState(false)
  const [err, setErr] = useState('')
  const [slow, setSlow] = useState(false)
  const [forgot, setForgot] = useState(false)
  const [support, setSupport] = useState('')
  const [notice, setNotice] = useState('')
  const [resetEmail, setResetEmail] = useState('')
  const [resetState, setResetState] = useState<{ kind: 'idle' | 'sending' | 'sent' | 'error'; text?: string }>({ kind: 'idle' })
  const [pending, startTransition] = useTransition()
  const inFlight = useRef(false)
  const refs = { name: useRef<HTMLInputElement>(null), email: useRef<HTMLInputElement>(null), password: useRef<HTMLInputElement>(null) }

  const register = mode === 'register' && !admin && !portal
  const current = portals.find(item => item.id === (admin ? 'studio' : portal ?? 'customer'))!
  const errors: Partial<Record<FieldName, string>> = {}
  if (register && name.trim().length < 2) errors.name = 'Vui lòng nhập tên của bạn (ít nhất 2 ký tự).'
  if (!email.trim()) errors.email = 'Vui lòng nhập email.'
  else if (!EMAIL_PATTERN.test(email.trim())) errors.email = 'Email chưa đúng định dạng, ví dụ: ban@example.com.'
  if (!password) errors.password = 'Vui lòng nhập mật khẩu.'
  else if (password.length < 8) errors.password = 'Mật khẩu cần ít nhất 8 ký tự.'
  const visible = (field: FieldName) => (attempted || touched[field]) ? errors[field] : undefined
  const ready = Object.keys(errors).length === 0

  useEffect(() => {
    if (!pending) { setSlow(false); return }
    const timer = setTimeout(() => setSlow(true), 5000)
    return () => clearTimeout(timer)
  }, [pending])

  const submit = () => {
    if (inFlight.current || pending) return
    setErr('')
    setAttempted(true)
    const firstInvalid = (['name', 'email', 'password'] as const).find(field => errors[field])
    if (firstInvalid) { refs[firstInvalid].current?.focus(); return }
    if (register && (!consent || !legalVersion)) { setErr('Vui lòng đọc và đồng ý điều khoản cùng chính sách xử lý dữ liệu. Nếu chính sách chưa tải được, hãy tải lại trang.'); return }
    inFlight.current = true
    startTransition(async () => {
      try {
        const result = register
          ? await registerAppUser({ email: email.trim(), password, name: name.trim(), businessName: businessName.trim(), consent, consentVersion: legalVersion })
          : await loginAppUser({ email: email.trim(), password, staff: admin, portal: portal === 'agent' || portal === 'shop' ? portal : undefined })
        if (!result.ok) {
          if (result.error === SIGNUP_CONFIRM_NOTICE) { setNotice(result.error); setMode('login'); setAttempted(false); setTouched({}); return }
          setErr(friendlyAuthError(result.error)); return
        }
        setPassword('')
        if (result.mustChangePassword) { navigate('/doi-mat-khau'); return }
        if (result.role !== 'customer' && result.role !== 'partner' && result.role !== 'shop' && result.role !== 'agent' && result.role !== 'shop_owner') {
          adminLogin(result.role)
        } else {
          login(result.email)
        }
        await syncApp()
        navigate(result.role === 'customer' && orderIntent
          ? register ? '/app/bat-dau/dat-viec' : '/app/dat-viec'
          : staffReturnDestination(result.role, returnHash))
      } catch (error) {
        setErr(friendlyAuthError(error instanceof Error ? error.message : 'network'))
      } finally {
        inFlight.current = false
      }
    })
  }

  const switchMode = (next: 'login' | 'register') => { setMode(next); setErr(''); setNotice(''); setAttempted(false); setTouched({}) }
  const field = (invalid: boolean) => `h-11 w-full rounded-r border px-3 text-sm outline-none transition-colors placeholder:text-ink-3/70 focus:border-accent focus:ring-2 focus:ring-accent/15 ${invalid ? 'border-red-500' : 'border-line'}`
  const strength = passwordStrength(password)
  const submitLabel = pending
    ? (register ? 'Đang tạo tài khoản…' : 'Đang đăng nhập…')
    : (register ? 'Tạo tài khoản' : 'Đăng nhập')

  const fieldError = (id: FieldName) => visible(id) && <p id={`login-${id}-error`} className="flex items-start gap-1.5 text-[12.5px] text-red-600"><Icon name="x" size={13} className="mt-0.5 flex-none" />{visible(id)}</p>

  return (
    <main className="min-h-dvh grid lg:grid-cols-[1.05fr_.95fr] bg-white">
      <section className="relative hidden overflow-hidden bg-studio-dark p-12 text-studio-paper lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -left-40 top-1/3 size-[460px] rounded-full bg-studio-purple/25 blur-[130px]" />
        <a href="#/" className="relative inline-flex items-center gap-2.5 text-sm font-semibold"><span className="grid size-8 place-items-center rounded-full bg-studio-lime text-studio-dark"><Icon name="spark" size={16} /></span>AI Studio</a>
        <div className="relative grid max-w-lg gap-8">
          <div className="grid gap-4">
            <p className="font-mono text-[11px] tracking-[0.16em] text-studio-lime">STUDIO SÁNG TẠO CÓ NGƯỜI DUYỆT</p>
            <h2 className="text-4xl leading-tight tracking-[-0.03em]">Đặt việc, góp ý trực quan và theo dõi đến từng bước.</h2>
          </div>
          <ul className="grid gap-5">
            {BENEFITS.map(([title, body]) => (
              <li key={title} className="flex gap-4">
                <span className="mt-0.5 grid size-8 flex-none place-items-center rounded-full bg-studio-lime text-studio-dark"><Icon name="check" size={15} /></span>
                <span className="grid gap-1"><b className="text-[15px] font-medium">{title}</b><span className="text-sm text-studio-muted">{body}</span></span>
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-studio-muted">Thanh toán VietQR · Sửa theo lượt · Giá rõ từ đầu</p>
      </section>
      <section className="grid place-items-center p-6 max-sm:px-4">
        <div className="w-full max-w-[420px] grid gap-6">
          <a href="#/" className="lg:hidden inline-flex min-h-11 items-center gap-2 text-sm font-semibold"><span className="grid size-8 place-items-center rounded-full bg-studio-dark text-studio-lime"><Icon name="spark" size={15} /></span>AI Studio</a>
          <div className="grid gap-1.5"><h1 className="text-2xl">{register ? 'Tạo tài khoản khách hàng' : `Đăng nhập ${current.title.toLocaleLowerCase('vi-VN')}`}</h1><p className="text-sm text-ink-3">{register ? 'Miễn phí tạo tài khoản. Bạn chỉ thanh toán khi chấp nhận báo giá.' : current.description}</p></div>
          {!admin && !portal && (
            <div role="tablist" aria-label="Đăng nhập hoặc tạo tài khoản" className="grid grid-cols-2 p-1 bg-soft rounded-r2">
              {(['login', 'register'] as const).map((item) => <button key={item} type="button" role="tab" aria-selected={mode === item} onClick={() => switchMode(item)} className={`min-h-10 rounded-r text-[13px] transition-colors ${mode === item ? 'bg-white shadow-sm font-medium text-ink' : 'text-ink-3 hover:text-ink'}`}>{item === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</button>)}
            </div>
          )}
          <form className="grid gap-4" noValidate aria-busy={pending} onSubmit={(e) => { e.preventDefault(); submit() }}>
            {register && <>
              <div className="grid gap-1.5">
                <label htmlFor="login-name" className="text-[13px] font-medium">Tên của bạn</label>
                <input id="login-name" name="name" ref={refs.name} value={name} onChange={(e) => setName(e.target.value)} onBlur={() => setTouched(t => ({ ...t, name: true }))} autoComplete="name" placeholder="VD: Nguyễn Minh Anh" aria-invalid={!!visible('name')} aria-describedby={visible('name') ? 'login-name-error' : undefined} className={field(!!visible('name'))} />
                {fieldError('name')}
              </div>
              <div className="grid gap-1.5">
                <label htmlFor="login-business" className="text-[13px] font-medium">Doanh nghiệp / thương hiệu <span className="font-normal text-ink-3">(tùy chọn)</span></label>
                <input id="login-business" name="organization" value={businessName} onChange={(e) => setBusinessName(e.target.value)} autoComplete="organization" placeholder="VD: Tiệm cà phê Mộc An" className={field(false)} />
              </div>
            </>}
            <div className="grid gap-1.5">
              <label htmlFor="login-email" className="text-[13px] font-medium">Email</label>
              <input id="login-email" name="email" spellCheck={false} autoCapitalize="none" ref={refs.email} type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} onBlur={() => setTouched(t => ({ ...t, email: true }))} autoComplete="email" placeholder="ban@example.com" aria-invalid={!!visible('email')} aria-describedby={visible('email') ? 'login-email-error' : undefined} className={field(!!visible('email'))} />
              {fieldError('email')}
            </div>
            <div className="grid gap-1.5">
              <label htmlFor="login-password" className="text-[13px] font-medium">Mật khẩu</label>
              <div className="relative">
                <input id="login-password" name="password" ref={refs.password} type={showPassword ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} onBlur={() => setTouched(t => ({ ...t, password: true }))} autoComplete={register ? 'new-password' : 'current-password'} placeholder="Tối thiểu 8 ký tự" aria-invalid={!!visible('password')} aria-describedby={[visible('password') ? 'login-password-error' : '', register ? 'login-password-hint' : ''].filter(Boolean).join(' ') || undefined} className={`${field(!!visible('password'))} pr-16`} />
                <button type="button" onClick={() => setShowPassword(v => !v)} aria-pressed={showPassword} aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} className="absolute inset-y-0 right-0 flex min-w-11 items-center justify-center gap-1 px-3 text-xs font-medium text-ink-3 hover:text-ink">
                  <Icon name="eye" size={15} />{showPassword ? 'Ẩn' : 'Hiện'}
                </button>
              </div>
              {fieldError('password')}
              {register && <div id="login-password-hint" className="grid gap-1.5" aria-live="polite">
                <div className="grid grid-cols-3 gap-1" aria-hidden="true">{[1, 2, 3].map(level => <i key={level} className={`h-1 rounded-full ${strength >= level ? (strength === 1 ? 'bg-warn' : 'bg-ok') : 'bg-line'}`} />)}</div>
                <p className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-ink-3">
                  <span className={password.length >= 8 ? 'text-ok' : ''}>{password.length >= 8 ? '✓' : '•'} Ít nhất 8 ký tự</span>
                  <span className={/[a-zA-Z]/.test(password) && /\d/.test(password) ? 'text-ok' : ''}>{/[a-zA-Z]/.test(password) && /\d/.test(password) ? '✓' : '•'} Nên có cả chữ và số</span>
                  {password && <span className="ml-auto">Độ mạnh: {STRENGTH[strength]}</span>}
                </p>
              </div>}
            </div>
            {register && <label className="flex gap-3 text-sm items-start"><input type="checkbox" required checked={consent} onChange={e => setConsent(e.target.checked)} className="mt-1 size-5 flex-none" /><span>Tôi đồng ý <a href="#/dieu-khoan" target="_blank" rel="noopener" className="text-accent underline">Điều khoản dịch vụ</a> và xử lý dữ liệu theo <a href="#/bao-mat" target="_blank" rel="noopener" className="text-accent underline">Chính sách bảo mật</a>. Tôi đã đọc <a href="#/hoan-tien" target="_blank" rel="noopener" className="text-accent underline">Chính sách hoàn tiền / hủy</a>.</span></label>}
            {notice && <p role="status" className="flex items-start gap-2 rounded-r bg-soft px-3 py-2 text-[13px] text-ink-2"><Icon name="check" size={14} className="mt-0.5 flex-none text-ok" />{notice}</p>}
            {err && <p role="alert" className="flex items-start gap-2 rounded-r bg-red-50 px-3 py-2 text-[13px] text-red-700"><Icon name="x" size={14} className="mt-0.5 flex-none" />{err}</p>}
            {/* preventDefault on mousedown keeps focus in the field: otherwise its blur shows an error, shifts the button down and the click is lost. */}
            <Btn type="submit" kind="primary" size="l" disabled={pending} onMouseDown={(e) => e.preventDefault()} className={`h-12 text-[15px] ${pending ? 'disabled:opacity-90 disabled:cursor-wait' : ''}`}>
              {pending && <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}
              {submitLabel}
            </Btn>
            {pending && slow && <p role="status" className="text-center text-[12.5px] text-ink-3">Máy chủ đang khởi động, có thể mất 15–20 giây. Vui lòng không tải lại trang.</p>}
            {!pending && attempted && !ready && <p className="sr-only" role="status">Vui lòng sửa các ô được đánh dấu.</p>}
          </form>
          {mode === 'login' && <button type="button" className="text-sm text-accent text-left min-h-11 justify-self-start" onClick={() => {
            setForgot(true); setSupport(''); setResetState({ kind: 'idle' }); setResetEmail(EMAIL_PATTERN.test(email.trim()) ? email.trim() : '')
            void getPasswordSupport().then(result => setSupport(result.contact)).catch(() => undefined)
          }}>Quên mật khẩu?</button>}
          {forgot && <Modal title="Quên mật khẩu?" onClose={() => setForgot(false)}>
            {resetState.kind === 'sent' ? <p role="status" className="text-sm">{resetState.text}</p> : <form className="grid gap-3" noValidate onSubmit={(e) => {
              e.preventDefault()
              if (!EMAIL_PATTERN.test(resetEmail.trim())) { setResetState({ kind: 'error', text: 'Email chưa đúng định dạng, ví dụ: ban@example.com.' }); return }
              setResetState({ kind: 'sending' })
              void requestPasswordReset(resetEmail).then(result => setResetState(result.ok
                ? { kind: 'sent', text: `Nếu ${resetEmail.trim()} đã có tài khoản, Studio vừa gửi liên kết đặt lại mật khẩu. Hệ thống email đang giới hạn nên thư có thể đến chậm hoặc không đến; sau 10 phút chưa thấy (kể cả mục Spam), bạn liên hệ Studio nhé.` }
                : { kind: 'error', text: result.error })).catch(() => setResetState({ kind: 'error', text: 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại sau ít phút.' }))
            }}>
              <p className="text-sm text-ink-2">Nhập email đăng nhập, Studio sẽ gửi liên kết để bạn tạo mật khẩu mới.</p>
              <label htmlFor="reset-email" className="text-sm font-medium">Email đặt lại mật khẩu</label>
              <input id="reset-email" type="email" inputMode="email" autoComplete="email" value={resetEmail} onChange={(e) => { setResetEmail(e.target.value); if (resetState.kind === 'error') setResetState({ kind: 'idle' }) }} placeholder="ban@example.com" aria-invalid={resetState.kind === 'error'} aria-describedby={resetState.kind === 'error' ? 'reset-email-error' : undefined} className={field(resetState.kind === 'error')} />
              {resetState.kind === 'error' && <p id="reset-email-error" role="alert" className="text-[13px] text-red-700">{resetState.text}</p>}
              <Btn type="submit" kind="primary" disabled={resetState.kind === 'sending'}>{resetState.kind === 'sending' && <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}{resetState.kind === 'sending' ? 'Đang gửi…' : 'Gửi liên kết đặt lại'}</Btn>
            </form>}
            {support && <div className="grid gap-1 border-t border-line pt-3"><p className="text-[13px] text-ink-3">Cần hỗ trợ ngay? Liên hệ Studio:</p><p className="text-sm whitespace-pre-wrap">{support}</p></div>}
            <Btn onClick={() => setForgot(false)}>Đóng</Btn>
          </Modal>}
          <details className="group rounded-r border border-line text-[13px]">
            <summary className="ui1-portal-summary flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-3 font-medium text-ink-2 hover:text-ink [&::-webkit-details-marker]:hidden">
              Đăng nhập cổng khác
              <span aria-hidden="true" className="transition-transform group-open:rotate-180"><Icon name="down" size={15} /></span>
            </summary>
            <nav aria-label="Cổng đăng nhập khác" className="grid border-t border-line px-1 py-1">{portals.filter(item => item.id !== current.id).map(item => <a key={item.id} href={item.href} className="flex min-h-11 items-center justify-between rounded-r px-2 text-accent hover:bg-soft">{item.title}<Icon name="arrow" size={13} /></a>)}</nav>
          </details>
          <p className="text-xs text-ink-3 text-center leading-relaxed">Tìm hiểu <a href="#/dieu-khoan" className="text-accent underline underline-offset-2">điều khoản dịch vụ</a> và <a href="#/bao-mat" className="text-accent underline underline-offset-2">chính sách quyền riêng tư</a>.</p>
        </div>
      </section>
    </main>
  )
}
