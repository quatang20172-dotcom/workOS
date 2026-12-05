import ProfileForm from '../../components/ProfileForm'
import { recommendPackage, smePackage } from '@/workos/lib/sme-packages'
import { useEffect, useState, useTransition } from 'react'
import { completeAppOnboarding, updateAppProfile } from '@/workos/actions/appAuth'
import { navigate } from '../../router'
import { useMine, useStore, type Customer } from '../../store'
import { Btn, Icon } from '../../ui'

/** Two-step onboarding preserves profile input when saving fails. orderIntent: came from a public 'Đặt việc' CTA. */
export default function Onboarding({ orderIntent = false }: { orderIntent?: boolean }) {
  const me = useMine()
  const { db, saveProfile, syncApp } = useStore()
  const [step, setStep] = useState(0)
  const [f, setF] = useState<Partial<Customer>>({ goal7Days: me.customer.goal7Days, name: me.customer.businessName ?? '', contact: me.customer.contact, industry: me.customer.industry || '', taxId: me.customer.taxId, phone: me.customer.phone, channel: me.customer.channel })
  const [err, setErr] = useState('')
  const [saving, startSaving] = useTransition()
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!saving) { setSlow(false); return }
    const timer = setTimeout(() => setSlow(true), 4000)
    return () => clearTimeout(timer)
  }, [saving])
  const next = () => {
    if (step === 0) { if (!f.contact?.trim()) return setErr('Bạn cho Studio biết tên của bạn nhé.'); if (f.name?.trim() && f.name.trim().length < 2) return setErr('Tên doanh nghiệp cần ít nhất 2 ký tự hoặc để trống.'); if (f.taxId && !/^\d{10}(-\d{3})?$/.test(f.taxId)) return setErr('Mã số thuế gồm 10 số (hoặc 10 số kèm -xxx).'); setStep(1); return }
    if ((f.channel ?? 'email') !== 'email' && !/^0\d{9}$/.test(f.phone ?? '')) return setErr('Số điện thoại gồm 10 số, bắt đầu bằng 0.')
    startSaving(async () => {
      try {
      const result = await updateAppProfile({
        businessName: f.name ?? '', contact: f.contact ?? '', phone: f.phone,
        goal7Days: f.goal7Days, industry: f.industry, taxId: f.taxId, channel: f.channel,
      })
      if (!result.ok) { setErr(result.error); return }
      await syncApp()
      saveProfile(f)
      const suggested = recommendPackage(f.industry, f.goal7Days)
      navigate((db.catalog ?? []).some(service => service.active && service.code === suggested) ? `/app/dat-viec/${suggested}` : '/app/dat-viec')
      } catch { setErr('Chưa thể lưu hồ sơ. Vui lòng thử lại.') }
    })
  }
  return (
    <div className="min-h-[calc(100dvh-53px)] grid place-items-center px-4 py-10">
      <div className="w-full max-w-[440px] grid gap-6">
        <div className="flex gap-1.5" aria-label={`Bước ${step + 1}/2`}>{[0, 1].map((i) => <span key={i} className={`h-1 flex-1 rounded-sm ${i <= step ? 'bg-accent' : 'bg-hover'}`} />)}</div>
        <div className="grid gap-1"><p className="text-xs text-ink-3 font-mono">Bước {step + 1}/2</p><h1 className="text-xl">{step === 0 ? 'Thông tin của bạn' : 'Studio liên hệ bạn qua đâu?'}</h1><p className="text-[13px] text-ink-3">{step === 0 ? 'Bạn có thể dùng tài khoản cá nhân; thông tin doanh nghiệp chỉ cần khi làm cho thương hiệu.' : 'Thông báo tiến độ và bản nháp sẽ gửi qua kênh này.'}</p></div>
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); next() }}>
          <ProfileForm value={f} section={step === 0 ? 'profile' : 'contact'} onChange={value => { setF(value); setErr('') }} />
          {step === 0 && (db.catalog ?? []).some(service => service.active && service.code === recommendPackage(f.industry, f.goal7Days)) && <p className="text-sm text-ink-3">Gói gợi ý: {smePackage(recommendPackage(f.industry, f.goal7Days))?.name}. Bạn sẽ xem giá và đầu ra trước khi đặt việc.</p>}
          {step === 1 && <p className="text-sm text-ink-3">Tiếp theo: chọn dịch vụ và gửi yêu cầu để nhận báo giá.</p>}
          {err && <p role="alert" className="text-[13px] text-red-600">{err}</p>}
          <div className="flex gap-2">
            {step === 1 && <Btn size="l" onClick={() => setStep(0)}><Icon name="back" size={14} /> Quay lại</Btn>}
            <Btn type="submit" kind="primary" size="l" className="flex-1" disabled={saving} aria-busy={saving}>{saving && <span aria-hidden="true" className="size-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />}{saving ? 'Đang lưu…' : step === 0 ? 'Tiếp tục' : 'Đặt việc đầu tiên'}</Btn>
          </div>
          {saving && slow && <p role="status" className="text-center text-[12.5px] text-ink-3">Máy chủ đang khởi động, có thể mất 15–20 giây. Vui lòng không tải lại trang.</p>}
          <button type="button" disabled={saving} onClick={() => startSaving(async () => {
            setErr('')
            try {
              const result = await completeAppOnboarding()
              if (!result.ok) { setErr(result.error); return }
              await syncApp(); saveProfile({}); navigate(orderIntent ? '/app/dat-viec' : '/app')
            } catch { setErr('Chưa thể lưu. Vui lòng thử lại.') }
          })} className="text-[13px] text-ink-3 hover:text-ink justify-self-center min-h-9">Bỏ qua, điền sau</button>
        </form>
      </div>
    </div>
  )
}
