import { ProductionSettingsPanel } from '../../components/ProductionPlanning'
import { useState, useTransition } from 'react'
import { updateManagedSettings } from '@/workos/actions/staff'
import { defaultSettings, useStore, type Settings as S } from '../../store'
import { Btn, Icon, Page, PageHead } from '../../ui'
import { StickySaveBar } from '../../components/SettingsLayout'

const Row = ({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) => (
  <div className="grid grid-cols-[minmax(0,1fr)_240px] max-sm:grid-cols-1 gap-x-6 gap-y-1.5 py-3 border-t border-line first:border-t-0 items-center"><div><p className="text-[13px] font-medium">{label}</p>{hint && <p className="text-xs text-ink-3">{hint}</p>}</div><div>{children}</div></div>
)
const Toggle = ({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) => (
  <button type="button" role="switch" aria-label={label} aria-checked={on} onClick={() => onChange(!on)} className={`w-9 h-5 rounded-full relative transition-colors ${on ? 'bg-accent' : 'bg-line'}`}><span className={`absolute top-0.5 size-4 rounded-full bg-background transition-all ${on ? 'left-[18px]' : 'left-0.5'}`} /></button>
)

export default function Settings({ section = 'doanh-nghiep' }: { section?: string }) {
  const { db, saveSettings } = useStore()
  const [f, setF] = useState<S>(db.settings)
  const [saved, setSaved] = useState(false)
  const [saving, startSaving] = useTransition()
  const [error, setError] = useState('')
  const dirty = JSON.stringify(f) !== JSON.stringify(db.settings)
  const set = <K extends keyof S>(k: K, v: S[K]) => { setF({ ...f, [k]: v }); setSaved(false) }
  const num = (k: keyof S, min: number, max: number) => (e: React.ChangeEvent<HTMLInputElement>) => set(k, Math.min(max, Math.max(min, Number(e.target.value.replace(/\D/g, '')) || 0)) as never)
  const field = 'h-8 max-md:h-11 px-2.5 border border-line rounded-r text-[13px] outline-none focus:border-accent w-full'
  return (
    <Page max={880}>
      <PageHead title="Cài đặt" sub="Áp dụng cho báo giá và thanh toán mới; không thay đổi đơn đã tạo." />

      <section hidden={section !== 'thanh-toan'} className="border border-line rounded-r2 px-5 py-2"><h2 className="text-sm pt-3 pb-1">Thanh toán</h2>
        <Row label="Tỷ lệ cọc" hint="Tỷ lệ thanh toán trước để bắt đầu đơn; đề xuất 50%"><div className="flex items-center gap-2"><input type="range" min={20} max={100} step={10} value={f.depositPct} onChange={(e) => set('depositPct', Number(e.target.value))} className="flex-1 accent-accent" aria-label="Tỷ lệ cọc" /><span className="font-mono text-[13px] w-10 text-right">{f.depositPct}%</span></div></Row>
        <Row label="Đơn nhỏ trả 100%" hint="Đơn dưới mức này thu đủ một lần"><input value={f.smallOrder.toLocaleString('vi-VN')} onChange={num('smallOrder', 0, 10_000_000)} inputMode="numeric" className={`${field} font-mono text-right`} /></Row>
        <Row label="Giá lượt sửa thêm"><input value={f.extraRevision.toLocaleString('vi-VN')} onChange={num('extraRevision', 0, 5_000_000)} inputMode="numeric" className={`${field} font-mono text-right`} /></Row>
        <Row label="Mã QR hết hạn sau" hint="phút"><input value={f.qrTtlMin} onChange={num('qrTtlMin', 5, 60)} inputMode="numeric" className={`${field} font-mono text-right`} /></Row>
        <Row label="Báo giá hiệu lực" hint="giờ"><input value={f.quoteTtlH} onChange={num('quoteTtlH', 1, 168)} inputMode="numeric" className={`${field} font-mono text-right`} /></Row>
        <Row label="Cổng thanh toán" hint="Nhà cung cấp nhận và đối soát thanh toán chuyển khoản">
          <div role="group" className="flex p-0.5 gap-0.5 border border-line rounded-r">{(['payOS', 'SePay'] as const).map((g) => <button key={g} type="button" aria-pressed={f.gateway === g} onClick={() => set('gateway', g)} className={`flex-1 h-7 max-md:h-10 rounded text-xs ${f.gateway === g ? 'bg-hover font-medium' : 'text-ink-2'}`}>{g}</button>)}</div>
        </Row>
        <Row label="Ngân hàng nhận"><input value={f.bankName} onChange={(e) => set('bankName', e.target.value)} className={field} /></Row>
        <Row label="Số tài khoản"><input value={f.bankAccount} onChange={(e) => set('bankAccount', e.target.value)} className={`${field} font-mono`} /></Row>
        <Row label="Chủ tài khoản"><input value={f.accountName} onChange={(e) => set('accountName', e.target.value.toUpperCase())} className={field} /></Row>
      </section>

      <section hidden={section !== 'ai-chi-phi'} className="border border-line rounded-r2 px-5 py-2"><h2 className="text-sm pt-3 pb-1">Trợ lý AI & chi phí</h2>
        <Row label="Trợ lý AI trả lời khách" hint="Tắt: mọi tin nhắn chuyển thẳng vào hộp thư"><Toggle label="Trợ lý AI" on={f.aiEnabled} onChange={(v) => set('aiEnabled', v)} /></Row>
        <Row label="Trần chi phí model + tool" hint="Tỷ lệ chi phí AI và công cụ trên giá đơn; cảnh báo ở Tài chính khi vượt"><div className="flex items-center gap-2"><input type="range" min={5} max={30} value={f.modelBudgetPct} onChange={(e) => set('modelBudgetPct', Number(e.target.value))} className="flex-1 accent-accent" aria-label="Trần chi phí" /><span className="font-mono text-[13px] w-10 text-right">{f.modelBudgetPct}%</span></div></Row>
        <a href="#/admin/agent" className="text-sm text-accent inline-block py-3">Mở Studio AI</a>
      </section>

      <section hidden={section !== 'doanh-nghiep'} className="border border-line rounded-r2 px-5 py-2"><h2 className="text-sm pt-3 pb-1">Doanh nghiệp</h2>
        <Row label="Tên hiển thị trên hóa đơn"><input value={f.businessName} onChange={(e) => set('businessName', e.target.value)} className={field} /></Row>
        <Row label="Mã số thuế"><input aria-label="Mã số thuế" value={f.taxId ?? ''} onChange={e => set('taxId', e.target.value)} className={field} /></Row>
        <Row label="Liên hệ hỗ trợ (Zalo/email)" hint="Hiển thị trong hộp thoại Quên mật khẩu để khách liên hệ Studio, ví dụ: Zalo 0901 234 567 hoặc hotro@studio.vn"><input aria-label="Liên hệ hỗ trợ (Zalo/email)" placeholder="Zalo 0901 234 567 hoặc hotro@studio.vn" value={f.supportContact ?? ''} onChange={e => set('supportContact', e.target.value)} className={field} /></Row>
        <Row label="Giờ làm việc của chuyên viên"><input value={f.hours} onChange={(e) => set('hours', e.target.value)} className={field} /></Row>
      </section>

      <section hidden={section !== 'thong-bao'} className="border border-line rounded-r2 px-5 py-2">
        <h2 className="text-sm pt-3 pb-1">Thông báo cho khách mới</h2>
        <p className="text-xs text-ink-3">Khách hiện tại giữ tùy chọn riêng. Bật tùy chọn không thay thế việc kết nối kênh gửi.</p>
        {(['draft', 'payment', 'marketing'] as const).map((key, i) => <Row key={key} label={['Bản nháp cần duyệt', 'Thanh toán', 'Tin ưu đãi'][i]}><Toggle label={['Bản nháp cần duyệt', 'Thanh toán', 'Tin ưu đãi'][i]} on={(f.notificationDefaults ?? { draft: true, payment: true, marketing: false })[key]} onChange={value => set('notificationDefaults', { draft: true, payment: true, marketing: false, ...f.notificationDefaults, [key]: value })} /></Row>)}
      </section>

      {section === 'doanh-nghiep' && <ProductionSettingsPanel />}

      <StickySaveBar reason={saving ? 'Đang lưu cài đặt…' : !dirty ? 'Chưa có thay đổi để lưu.' : undefined}>
        <Btn kind="primary" disabled={!dirty || saving} onClick={() => startSaving(async () => {
          setError('')
          try {
          const result = await updateManagedSettings(f)
          if (!result.ok) { setError(result.error); return }
          saveSettings({ ...result.settings, simSpeed: f.simSpeed })
          setF({ ...f, ...result.settings })
          setSaved(true)
          } catch { setError('Không lưu được cài đặt. Vui lòng thử lại.') }
        })}>{saving ? 'Đang lưu…' : 'Lưu cài đặt'}</Btn>
        {dirty && <Btn kind="plain" disabled={saving} onClick={() => setF(db.settings)}>Hoàn tác</Btn>}
        {saved && !dirty && <span role="status" className="text-[13px] text-ok inline-flex items-center gap-1"><Icon name="check" size={14} /> Đã lưu</span>}
        <Btn kind="plain" className="ml-auto" disabled={saving} onClick={() => { if (window.confirm('Đưa tất cả cài đặt về mặc định? Bạn cần lưu để áp dụng.')) { setF(defaultSettings()); setSaved(false) } }}>Về mặc định</Btn>
      </StickySaveBar>
      {error && <p role="alert" className="text-[13px] text-warn">{error}</p>}
    </Page>
  )
}
