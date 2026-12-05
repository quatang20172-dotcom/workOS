import { useState, useTransition } from 'react'
import { getPasswordSupport, loginAppUser, registerAppUser } from '@/workos/actions/appAuth'
import { navigate } from '../router'
import { useStore } from '../store'
import { Btn, Icon, Modal } from '../ui'
import { loginDestination } from '@/workos/lib/login-destination'

type LoginPortal = 'agent' | 'shop' | 'partner' | 'shop-staff'
const portals = [
  { id: 'studio', title: 'Studio', description: 'Quản lý công việc và duyệt sản phẩm cùng đội ngũ Studio.', href: '#/admin/dang-nhap' },
  { id: 'customer', title: 'Khách hàng', description: 'Đặt việc, góp ý trên bản nháp và nhận sản phẩm đã duyệt.', href: '#/dang-nhap' },
  { id: 'partner', title: 'Đối tác', description: 'Ứng tuyển việc phù hợp, giao bài và theo dõi thanh toán. Đăng nhập bằng tài khoản Studio đã mời.', href: '#/doi-tac' },
  { id: 'agent', title: 'Vận hành agent', description: 'Theo dõi agent và công việc được phân quyền cho bạn.', href: '#/agent/dang-nhap' },
  { id: 'shop', title: 'Cửa hàng', description: 'Xem hóa đơn và quản lý trợ lý bán hàng của cửa hàng.', href: '#/cua-hang/dang-nhap' },
  { id: 'shop-staff', title: 'Nhân viên shop', description: 'Nhận khách quan tâm và cập nhật kết quả bằng tài khoản chủ shop đã thêm.', href: '#/nv' },
] as const

export default function Login({ admin = false, portal, initialMode = 'login', orderIntent = false }: { admin?: boolean; portal?: LoginPortal; initialMode?: 'login' | 'register'; orderIntent?: boolean }) {
  const { login, adminLogin, syncApp } = useStore()
  const [mode, setMode] = useState<'login' | 'register'>(initialMode)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [businessName, setBusinessName] = useState('')
  const [err, setErr] = useState('')
  const [forgot, setForgot] = useState(false)
  const [support, setSupport] = useState('')
  const [pending, startTransition] = useTransition()

  const current = portals.find(item => item.id === (admin ? 'studio' : portal ?? 'customer'))!
  const submit = () => {
    setErr('')
    startTransition(async () => {
      const result = mode === 'register' && !admin && !portal
        ? await registerAppUser({ email, password, name, businessName })
        : await loginAppUser({ email, password, staff: admin, portal: portal === 'agent' || portal === 'shop' ? portal : undefined })
      if (!result.ok) { setErr(result.error); return }
      setPassword('')
      if (result.mustChangePassword) { navigate('/doi-mat-khau'); return }
      if (result.role !== 'customer' && result.role !== 'partner' && result.role !== 'shop' && result.role !== 'agent' && result.role !== 'shop_owner') {
        adminLogin(result.role)
      } else {
        login(result.email)
      }
      await syncApp()
      navigate(result.role === 'customer' && orderIntent
        ? mode === 'register' ? '/app/bat-dau/dat-viec' : '/app/dat-viec'
        : loginDestination(result.role))
    })
  }
  const field = 'h-11 px-3 border border-line rounded-r text-sm outline-none focus:border-accent w-full'
  return (
    <main className="min-h-dvh grid lg:grid-cols-[1.05fr_.95fr] bg-white">
      <section className="hidden lg:flex bg-ink text-white p-12 flex-col justify-between">
        <a href="#/" className="inline-flex items-center gap-2.5 text-sm font-medium"><span className="size-7 rounded-r bg-white text-ink grid place-items-center"><Icon name="spark" size={15} /></span>AI Studio</a>
        <div className="max-w-lg grid gap-4"><p className="text-xs text-white/50 font-mono">KHÔNG GIAN SÁNG TẠO AI</p><h2 className="text-4xl leading-tight">Đặt việc, góp ý trực quan và theo dõi đến từng bước.</h2><p className="text-sm text-white/60">Dữ liệu tài khoản được bảo vệ bằng phiên đăng nhập riêng, độc lập với hệ thống quản trị nội dung.</p></div>
        <p className="text-xs text-white/40">AI Studio</p>
      </section>
      <section className="grid place-items-center p-6">
        <div className="w-full max-w-[420px] grid gap-6">
          <a href="#/" className="lg:hidden inline-flex items-center gap-2 text-sm font-medium"><span className="size-7 rounded-r bg-ink text-white grid place-items-center"><Icon name="spark" size={15} /></span>AI Studio</a>
          <div className="grid gap-1.5"><h1 className="text-2xl">{mode === 'register' && !admin && !portal ? 'Tạo tài khoản khách hàng' : `Đăng nhập ${current.title.toLocaleLowerCase('vi-VN')}`}</h1><p className="text-sm text-ink-3">{current.description}</p></div>
          {!admin && !portal && (
            <div role="tablist" className="grid grid-cols-2 p-1 bg-soft rounded-r2">
              {(['login', 'register'] as const).map((item) => <button key={item} type="button" role="tab" aria-selected={mode === item} onClick={() => { setMode(item); setErr('') }} className={`h-9 rounded-r text-[13px] ${mode === item ? 'bg-white shadow-sm font-medium' : 'text-ink-3'}`}>{item === 'login' ? 'Đăng nhập' : 'Tạo tài khoản'}</button>)}
            </div>
          )}
          <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); submit() }}>
            {mode === 'register' && !admin && !portal && <div className="grid grid-cols-2 max-sm:grid-cols-1 gap-3"><label className="grid gap-1.5"><span className="text-[13px] font-medium">Tên của bạn</span><input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" className={field} /></label><label className="grid gap-1.5"><span className="text-[13px] font-medium">Doanh nghiệp / thương hiệu <span className="text-ink-3 font-normal">(tùy chọn)</span></span><input value={businessName} onChange={(e) => setBusinessName(e.target.value)} className={field} /></label></div>}
            <label className="grid gap-1.5"><span className="text-[13px] font-medium">Email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="ban@example.com" className={field} /></label>
            <label className="grid gap-1.5"><span className="text-[13px] font-medium">Mật khẩu</span><input type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === 'register' ? 'new-password' : 'current-password'} placeholder="Tối thiểu 8 ký tự" className={field} /></label>
            {err && <p role="alert" className="text-[13px] text-warn bg-warn/10 rounded-r px-3 py-2">{err}</p>}
            <Btn type="submit" kind="primary" size="l" disabled={pending || !email || password.length < 8}>{pending ? 'Đang xử lý…' : mode === 'register' && !admin && !portal ? 'Tạo tài khoản' : 'Đăng nhập'}</Btn>
          </form>
          {mode === 'login' && <button type="button" className="text-sm text-accent text-left min-h-11" onClick={() => {
            setForgot(true); setSupport('')
            void getPasswordSupport().then(result => setSupport(result.contact)).catch(() => undefined)
          }}>Quên mật khẩu?</button>}
          {forgot && <Modal title="Quên mật khẩu?" onClose={() => setForgot(false)}>
            <p className="text-sm">Liên hệ Studio qua Zalo/email để được cấp mật khẩu tạm.</p>
            {support ? <p className="text-sm whitespace-pre-wrap">{support}</p> : <p className="text-sm text-ink-3">Vui lòng liên hệ Studio qua kênh bạn đang trao đổi. Thông tin Zalo/email hỗ trợ chưa được cấu hình.</p>}
            <Btn onClick={() => setForgot(false)}>Đóng</Btn>
          </Modal>}
          <details className="text-[13px]"><summary className="min-h-11 cursor-pointer text-accent">Đăng nhập cổng khác ▾</summary><nav aria-label="Cổng đăng nhập khác" className="grid gap-1">{portals.filter(item => item.id !== current.id).map(item => <a key={item.id} href={item.href} className="min-h-11 flex items-center text-accent">{item.title}</a>)}</nav></details>
          <p className="text-xs text-ink-3 text-center">Bằng việc tiếp tục, bạn đồng ý với điều khoản dịch vụ và chính sách quyền riêng tư.</p>
        </div>
      </section>
    </main>
  )
}
