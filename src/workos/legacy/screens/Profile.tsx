import { useEffect, useState, type ReactNode } from 'react'
import { getOwnProfile, saveOwnCapacity, saveOwnProfile, uploadOwnAvatar } from '@/workos/actions/profile'
import { profileCompletion, type ProfileInput, type ProfileView } from '@/workos/lib/profile'
import ProfileForm from '../components/ProfileForm'
import AccountData from '../components/AccountData'
import DeliveryLibrary from '../components/DeliveryLibrary'
import { PasswordPage } from '../components/PasswordSecurity'
import { SettingsLayout } from '../components/SettingsLayout'
import { useStore } from '../store'
import { Btn, DetailLayout, Page, StatRow } from '../ui'

import { PROFILE_UPDATED } from '../components/ProfileMenu'
const labels = { 'ca-nhan': 'Thông tin cá nhân', 'bao-mat': 'Bảo mật', 'thong-bao': 'Thông báo', 'giao-dien': 'Giao diện', 'doanh-nghiep': 'Doanh nghiệp', 'nghe-nghiep': 'Hồ sơ nghề' }
export default function Profile({ section = 'ca-nhan', targetId }: { section?: string; targetId?: string }) {
  const { db, syncApp } = useStore()
  const [view, setView] = useState<ProfileView | null>(null)
  const [form, setForm] = useState<ProfileInput | null>(null)
  const [capacity, setCapacity] = useState(5)
  const [savedCapacity, setSavedCapacity] = useState(5)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    let alive = true
    setView(null); setForm(null); setError(''); setMessage('')
    void getOwnProfile(targetId).then(v => { if (alive) { setView(v); setForm(v.data); setCapacity(v.capacity); setSavedCapacity(v.capacity) } }).catch(e => { if (alive) setError(e instanceof Error ? e.message : 'Không tải được hồ sơ.') })
    return () => { alive = false }
  }, [targetId, retry])
  const field = 'min-h-11 w-full min-w-0 border border-line rounded-r px-3 bg-white text-sm'
  const professional = !!view && ['admin', 'manager', 'finance', 'specialist'].includes(view.role)
  const available = ['ca-nhan', ...(!targetId && !view?.readOnly ? ['bao-mat', 'thong-bao', 'giao-dien'] : []), ...(view?.role === 'customer' ? ['doanh-nghiep'] : professional ? ['nghe-nghiep'] : [])]
  const selected = available.includes(section) ? section : 'ca-nhan'
  const tabs = available.map(slug => ({ slug, label: labels[slug as keyof typeof labels], permissions: [], component: 'Profile' }))
  const renderPage = (children: ReactNode) => <Page max={1080}><DetailLayout title={view?.readOnly ? `Hồ sơ · ${view.data.name}` : 'Hồ sơ của tôi'} back={view?.readOnly ? () => { location.hash = '/admin/nhan-su' } : undefined}>
    <SettingsLayout tabs={tabs} value={selected} navigationLabel="Các mục trong trang" baseHref={targetId ? `#/ho-so/nhan-su/${encodeURIComponent(targetId)}` : '#/ho-so'}>{children}</SettingsLayout>
  </DetailLayout></Page>
  if (selected === 'bao-mat') return renderPage(<PasswordPage embedded />)
  if (!view || !form) return renderPage(error ? <><p role="alert">{error}</p><Btn onClick={() => setRetry(v => v + 1)}>Thử lại</Btn><a href="#/dang-nhap">Đăng nhập</a></> : <p role="status">Đang tải hồ sơ…</p>)
  const completion = profileCompletion(form, view.role, !!view.avatarUrl)
  const set = <K extends keyof ProfileInput>(key: K, value: ProfileInput[K]) => { setForm({ ...form, [key]: value }); setMessage('') }
  const input = (key: 'name' | 'phone' | 'zalo' | 'title' | 'billingAddress' | 'portfolio', label: string, type = 'text') => <label className="grid gap-1 text-sm">{label}<input className={field} type={type} value={form[key]} onChange={e => set(key, e.target.value)} /></label>
  return renderPage(<>
    <StatRow items={[{ label: 'Hoàn thiện hồ sơ', value: `${completion.percent}%`, hint: <><progress aria-label="Hoàn thiện hồ sơ" className="w-full" value={completion.percent} max={100} /><span className="block text-xs">{completion.missing.length ? `Bổ sung: ${completion.missing.join(', ')}` : 'Hồ sơ đã đầy đủ.'}</span></> }]} />
    {view.readOnly && <p className="text-sm py-3">Chỉ xem — mỗi thành viên tự chỉnh sửa hồ sơ của mình.</p>}
      <form className="grid gap-4 py-4 min-w-0" onSubmit={async e => {
        e.preventDefault(); setBusy(true); setError(''); setMessage('')
        try {
          await saveOwnProfile(form)
          if (professional && capacity !== savedCapacity) { await saveOwnCapacity(capacity); setSavedCapacity(capacity) }
          const fresh = await getOwnProfile(); setView(fresh); setForm(fresh.data)
          window.dispatchEvent(new Event(PROFILE_UPDATED))
          setMessage('Đã lưu hồ sơ.')
          await syncApp()
        } catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được hồ sơ.') } finally { setBusy(false) }
      }}>
        <h2 className="text-base">{labels[selected as keyof typeof labels]}</h2>
        <fieldset disabled={view.readOnly || busy} className="grid gap-4 min-w-0">
          {selected === 'ca-nhan' && <>
            {view.avatarUrl && <img src={view.avatarUrl} alt={`Ảnh đại diện ${form.name}`} className="size-20 rounded-full object-cover" />}
            {!view.readOnly && <label className="grid gap-2 text-sm">Ảnh đại diện (PNG, JPEG, WebP · tối đa 2 MB)<input type="file" accept="image/png,image/jpeg,image/webp" onChange={async e => {
              const file = e.target.files?.[0]; e.target.value = ''; if (!file) return
              if (file.size > 2 * 1024 * 1024) { setError('Ảnh tối đa 2 MB.'); return }
              setBusy(true); setError(''); setMessage('')
              try {
                const dataUrl = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error('Không đọc được ảnh.')); reader.readAsDataURL(file) })
                await uploadOwnAvatar({ dataUrl }); const fresh = await getOwnProfile(); setView(fresh)
                window.dispatchEvent(new Event(PROFILE_UPDATED)); setMessage('Đã lưu ảnh đại diện.')
              } catch (e) { setError(e instanceof Error ? e.message : 'Không tải được ảnh.') } finally { setBusy(false) }
            }} /></label>}
            {input('name', 'Họ tên')}{input('phone', 'Số điện thoại', 'tel')}{input('zalo', 'Zalo', 'tel')}{input('title', 'Chức danh')}
            <p className="text-sm break-all">Email đăng nhập: {view.email}</p>
          </>}
          {selected === 'doanh-nghiep' && <>
            <ProfileForm section="business" value={{ name: form.businessName, contact: form.name, taxId: form.taxId, industry: form.industry }} onChange={v => { setForm({ ...form, businessName: v.name ?? '', name: v.contact ?? '', taxId: v.taxId ?? '', industry: v.industry ?? '' }); setMessage('') }} />
            {input('billingAddress', 'Địa chỉ xuất hóa đơn')}
            <h3 className="text-sm">Người liên hệ</h3>
            {form.contacts.map((contact, index) => <fieldset key={index} className="border border-line p-3 grid gap-3 rounded-r min-w-0"><legend className="text-sm">Liên hệ {index + 1}</legend>
              {([['name', 'Tên'], ['role', 'Vai trò'], ['phone', 'SĐT'], ['email', 'Email']] as const).map(([key, label]) => <label key={key} className="grid gap-1 text-sm">{label}<input className={field} type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'text'} value={contact[key]} onChange={e => set('contacts', form.contacts.map((c, i) => i === index ? { ...c, [key]: e.target.value } : c))} /></label>)}
              <label className="min-h-11 flex gap-2 items-center text-sm"><input type="checkbox" checked={contact.notify} onChange={e => set('contacts', form.contacts.map((c, i) => i === index ? { ...c, notify: e.target.checked } : c))} />Nhận thông báo</label><Btn onClick={() => set('contacts', form.contacts.filter((_, i) => i !== index))}>Xóa liên hệ {index + 1}</Btn>
            </fieldset>)}
            <Btn disabled={form.contacts.length >= 20} onClick={() => set('contacts', [...form.contacts, { name: '', role: '', phone: '', email: '', notify: true }])}>Thêm người liên hệ</Btn>
            <a className="text-accent min-h-11" href="#/app/thuong-hieu">Mở Brand Kit</a>
          </>}
          {selected === 'thong-bao' && <>{([['draft', 'Bản nháp mới'], ['payment', 'Thanh toán và hóa đơn'], ['inputRequired', 'Yêu cầu bổ sung thông tin'], ['delivery', 'Bàn giao kết quả'], ['marketing', 'Ưu đãi và tin tức']] as const).map(([key, label]) => <label key={key} className="flex gap-3 items-center min-h-11 text-sm"><input type="checkbox" checked={form.notifications[key]} onChange={e => set('notifications', { ...form.notifications, [key]: e.target.checked })} />{label}</label>)}<p className="text-xs text-ink-3">Tùy chọn được lưu cho kênh thông báo; việc gửi phụ thuộc kênh đã kết nối.</p></>}
          {selected === 'giao-dien' && <>
            <label className="grid gap-1 text-sm">Ngôn ngữ ưu tiên<select className={field} value={form.language} onChange={e => set('language', e.target.value as 'vi' | 'en')}><option value="vi">Tiếng Việt</option><option value="en">English</option></select></label>
            <p className="text-xs text-ink-3">Lưu ngôn ngữ ưu tiên. Giao diện hiện hỗ trợ tiếng Việt.</p>
            <label className="grid gap-1 text-sm">Múi giờ<input className={field} value={form.timezone} onChange={e => set('timezone', e.target.value)} list="profile-timezones" /></label><datalist id="profile-timezones"><option value="Asia/Saigon" /><option value="Asia/Ho_Chi_Minh" /><option value="UTC" /></datalist>
          </>}
          {selected === 'nghe-nghiep' && <>
            <fieldset><legend className="text-sm">Kỹ năng theo dịch vụ</legend>{db.catalog.map(service => <label key={service.code} className="flex gap-2 items-center min-h-11 text-sm"><input type="checkbox" checked={form.skills.includes(service.code)} onChange={e => set('skills', e.target.checked ? [...form.skills, service.code] : form.skills.filter(s => s !== service.code))} />{service.code}</label>)}</fieldset>
            <label className="grid gap-1 text-sm">Mức kinh nghiệm<select className={field} value={form.experience} onChange={e => set('experience', e.target.value as ProfileInput['experience'])}><option value="">Chọn mức kinh nghiệm</option>{[['junior', 'Mới vào nghề'], ['middle', 'Có kinh nghiệm'], ['senior', 'Chuyên sâu'], ['expert', 'Chuyên gia']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            {input('portfolio', 'Liên kết portfolio', 'url')}
            <p className="text-sm">Giờ làm theo lịch Studio B31: {view.workingHours}</p>
            <label className="grid gap-1 text-sm">Sức chứa (điểm B31)<input type="number" min={1} max={100} step={1} className={field} value={capacity} onChange={e => { setCapacity(Number(e.target.value)); setMessage('') }} /></label>
          </>}
          {!view.readOnly && <Btn type="submit" kind="primary">{busy ? 'Đang lưu…' : 'Lưu thay đổi'}</Btn>}
        </fieldset>
        {error && <p role="alert" className="text-sm text-warn">{error}</p>}{message && <p role="status" className="text-sm text-ok">{message}</p>}
      </form>
    {!view.readOnly && view.role === 'customer' && selected === 'ca-nhan' && <><DeliveryLibrary /><AccountData /></>}
  </>)
}
