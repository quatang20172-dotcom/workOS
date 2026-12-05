import type { Customer } from '../store'

const INDUSTRIES = ['Cà phê · F&B', 'Bánh ngọt', 'Làm đẹp', 'Bán lẻ', 'Thời trang', 'Giáo dục', 'Dịch vụ khác']

/** Shared controlled profile fields; callers own saving and the surrounding form. */
export default function ProfileForm({ value, onChange, section = 'all' }: {
  value: Partial<Customer>; onChange: (value: Partial<Customer>) => void; section?: 'profile' | 'contact' | 'all' | 'business'
}) {
  const field = 'h-11 px-3 border border-line rounded-r text-sm outline-none focus:border-accent w-full bg-white'
  const set = (key: keyof Customer, text: string) => onChange({ ...value, [key]: text })
  return <div className="grid gap-4">
    {section !== 'contact' && <>
      {([['name', 'Doanh nghiệp / thương hiệu (tùy chọn)'], ['contact', 'Tên của bạn'], ['taxId', 'Mã số thuế (tùy chọn)'], ['goal7Days', 'Bạn muốn có gì trong 7 ngày tới?']] as const).filter(([key]) => section !== 'business' || key === 'name' || key === 'taxId').map(([key, label]) => <label key={key} className="grid gap-1.5 text-sm">{label}<input className={field} value={value[key] ?? ''} maxLength={key === 'goal7Days' ? 1200 : 160} onChange={event => set(key, event.target.value)} /></label>)}
      <label className="grid gap-1.5 text-sm">Ngành<select className={field} value={value.industry ?? ''} onChange={event => set('industry', event.target.value)}><option value="">Chọn ngành</option>{value.industry && !INDUSTRIES.includes(value.industry) && <option>{value.industry}</option>}{INDUSTRIES.map(industry => <option key={industry}>{industry}</option>)}</select></label>
    </>}
    {section !== 'profile' && section !== 'business' && <>
      <fieldset className="grid gap-2"><legend className="text-sm mb-2">Kênh liên hệ</legend>{([['email', 'Email'], ['zalo', 'Zalo'], ['phone', 'Điện thoại / SMS']] as const).map(([channel, label]) => <label key={channel} className="min-h-11 flex items-center gap-3 border border-line rounded-r p-3 text-sm"><input type="radio" name="profile-channel" checked={(value.channel ?? 'email') === channel} onChange={() => onChange({ ...value, channel })} />{label}</label>)}</fieldset>
      <label className="grid gap-1.5 text-sm">Số điện thoại<input className={field} type="tel" inputMode="tel" value={value.phone ?? ''} onChange={event => set('phone', event.target.value)} /></label>
    </>}
  </div>
}
