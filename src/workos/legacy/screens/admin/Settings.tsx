import { hasBankTransfer } from '@/workos/lib/bank-transfer'
import { NotificationOutboxPanel } from '../../components/NotificationOutboxPanel'
import { useStore, type Settings as LegacySettings } from '../../store'
import { useEffect, useState } from 'react'
import { getAdminSettings, saveAdminSettings, checkPaymentSettings } from '@/workos/actions/adminSettings'
import { settingsSections, settingsLabels, sectionValues, type SettingsSection } from '@/workos/lib/admin-settings'
import { Btn, Page, PageHead } from '../../ui'
import { StickySaveBar } from '../../components/SettingsLayout'
import { ProductionSettingsPanel } from '../../components/ProductionPlanning'
import { useUnsavedSettings } from '../../components/useUnsavedSettings'

type Snapshot = Awaited<ReturnType<typeof getAdminSettings>>
const field = 'w-full min-w-0 min-h-11 px-3 border border-line rounded-r bg-background text-sm'
export default function Settings({ section = 'doanh-nghiep' }: { section?: string }) {
  const { saveSettings } = useStore()
  const [data, setData] = useState<Snapshot | null>(null)
  const [draft, setDraft] = useState<Record<string, unknown>>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState<{ section: string; at: string } | null>(null)
  const recorded = data?.audit.slice().reverse().find(entry => entry.section === section)
  const savedAt = saved?.section === section ? saved.at : recorded ? new Date(recorded.at).toLocaleTimeString('vi-VN') : ''
  const [payment, setPayment] = useState('')
  const key = Object.hasOwn(settingsSections, section) ? section as SettingsSection : null
  const config = key ? settingsSections[key] : null
  const baseline = key && data ? data.sections[key] : {}
  const dirty = Boolean(data && key && JSON.stringify(draft) !== JSON.stringify(baseline))
  useUnsavedSettings(dirty)
  async function load() { setError(''); try { setData(await getAdminSettings()) } catch (e) { setError(e instanceof Error ? e.message : 'Không tải được cài đặt.') } }
  useEffect(() => { void load() }, [])
  useEffect(() => { setDraft(key && data ? data.sections[key] : {}) }, [key, data])
  const parsed = config?.schema.safeParse(typeof draft.aiAlertPcts === 'string' ? {
    ...draft, aiAlertPcts: draft.aiAlertPcts.split(',').map(value => value.trim() ? Number(value) : NaN),
  } : draft)
  const issues = parsed && !parsed.success ? parsed.error.issues : []
  const set = (name: string, value: unknown) => setDraft(old => ({ ...old, [name]: value }))
  async function save() {
    if (!key || !parsed?.success || busy) return
    setBusy(true); setError('')
    try { const result = await saveAdminSettings({ section: key, values: parsed.data, expected: baseline }); setData(result); saveSettings(result.sections[key] as Partial<LegacySettings>); setSaved({ section: key, at: new Date().toLocaleTimeString('vi-VN') }) }
    catch (e) { setError(e instanceof Error ? e.message : 'Không lưu được cài đặt.') }
    finally { setBusy(false) }
  }
  return <Page max={880}><PageHead title={config?.label ?? 'Dữ liệu'} sub={config?.description ?? 'Xuất các mục cài đặt và đọc 200 thay đổi gần nhất; không chứa khóa bí mật.'} />
    {error && <p role="alert" className="text-sm text-warn">{error} <Btn onClick={() => void load()}>Thử tải lại</Btn></p>}
    {!data && !error && <p role="status">Đang tải cài đặt…</p>}
    {key === 'thanh-toan' && data && !hasBankTransfer({ bankName: data.sections[key].bankName, bankAccount: data.sections[key].bankAccount, accountName: data.sections[key].accountName }) && <p role="status">Chuyển khoản đang ẩn với khách. Bạn hãy lưu tài khoản nhận tiền thật của Studio.</p>}
    {key === 'thanh-toan' && data && !data.configured.payOS && !data.configured.SePay && <p className="text-sm">Chưa có webhook tự động. Bạn có thể đối soát chuyển khoản thủ công sau khi lưu tài khoản nhận tiền.</p>}
    {data && config && <form className="grid gap-4" onSubmit={event => { event.preventDefault(); void save() }}>
      {Object.entries(draft).filter(([name]) => name !== 'gateway' || data.configured.payOS || data.configured.SePay).map(([name, value]) => {
        const fieldIssues = issues.filter(issue => issue.path[0] === name)
        const accessibility = {
          'aria-invalid': fieldIssues.length > 0,
          'aria-describedby': fieldIssues.length ? `hint-${name} error-${name}` : `hint-${name}`,
        }
        return <div key={name} className="grid sm:grid-cols-[minmax(0,1fr)_minmax(0,280px)] gap-2 border-b border-line py-3">
        {name === 'notificationDefaults' ? null : <label htmlFor={`setting-${name}`} className="text-sm">{settingsLabels[name] ?? 'Tùy chọn thông báo'}</label>}
        <div className="min-w-0">{name === 'notificationDefaults' ? <fieldset {...accessibility} className="grid gap-3"><legend className="text-sm">Thông báo mặc định</legend>{Object.entries(value as Record<string, boolean>).map(([n, on]) => <label key={n} className="flex gap-2 text-sm min-h-11 items-center"><input type="checkbox" checked={on} onChange={e => set(name, { ...(value as object), [n]: e.target.checked })} />{({ draft: 'Bản nháp cần duyệt', payment: 'Thanh toán', marketing: 'Ưu đãi' } as Record<string, string>)[n]}</label>)}</fieldset> : name === 'aiAlertPcts' ? <input id={`setting-${name}`} {...accessibility} className={field} type="text" value={Array.isArray(value) ? value.join(', ') : String(value ?? '')} onChange={e => set(name, e.target.value)} /> : typeof value === 'boolean' ? <input id={`setting-${name}`} {...accessibility} type="checkbox" checked={value} onChange={e => set(name, e.target.checked)} className="size-6" /> : name.startsWith('legal') && name !== 'legalVersion' ? <textarea id={`setting-${name}`} {...accessibility} rows={14} className={field} value={String(value ?? '')} onChange={e => set(name, e.target.value)} /> : name === 'gateway' ? <select id={`setting-${name}`} {...accessibility} className={field} value={String(value)} onChange={e => set(name, e.target.value)}><option>payOS</option><option>SePay</option></select> : <input id={`setting-${name}`} {...accessibility} className={field} type={typeof value === 'number' ? 'number' : 'text'} step={name === 'monthlyAiBudgetUsd' ? 'any' : undefined} value={typeof value === 'number' && Number.isNaN(value) ? '' : String(value ?? '')} onChange={e => set(name, typeof value === 'number' ? (e.target.value === '' ? NaN : Number(e.target.value)) : e.target.value)} />}
          <p id={`hint-${name}`} className="text-xs text-ink-3 mt-1 break-words">{name === 'aiAlertPcts' ? 'Nhập các số nguyên từ 1 đến 100, cách nhau bằng dấu phẩy. Mặc định: 50, 80, 100.' : name === 'aiHardStop' ? 'Tắt để chỉ cảnh báo. Áp dụng với chi phí USD đã ghi nhận và khoản giữ chỗ AgentRun.' : `Mặc định: ${JSON.stringify(sectionValues(key!, {})[name])}`}</p>
          {fieldIssues.length > 0 && <div id={`error-${name}`} role="alert" className="text-xs text-danger-ink">{fieldIssues.map((issue, index) => <p key={index}>Giá trị chưa hợp lệ: {issue.message}</p>)}</div>}
        </div></div>
      })}
      {key === 'thanh-toan' && <div className="grid gap-2"><p className="text-sm">payOS: {data.configured.payOS ? 'Đã cấu hình' : 'Chưa cấu hình'} · SePay: {data.configured.SePay ? 'Đã cấu hình' : 'Chưa cấu hình'}</p><Btn type="button" disabled={busy} onClick={async () => { setBusy(true); try { const result = await checkPaymentSettings(); setData({ ...data, configured: result.configured }); setPayment(result.message) } catch (e) { setError(e instanceof Error ? e.message : 'Không kiểm tra được.') } finally { setBusy(false) } }}>Kiểm tra cấu hình</Btn><p role="status" className="text-xs text-ink-3">{payment}</p></div>}
      {key === 'ai-chi-phi' && <a href="#/admin/agent">Cấu hình trợ lý và mặc định dịch vụ/giai đoạn →</a>}
      <StickySaveBar><Btn type="submit" kind="primary" disabled={busy || !dirty || !parsed?.success}>{busy ? 'Đang lưu…' : 'Lưu mục này'}</Btn><Btn type="button" disabled={busy} onClick={() => { if (window.confirm('Khôi phục mặc định cho mục này? Thay đổi chỉ được áp dụng khi bạn lưu.')) setDraft(sectionValues(key!, {})) }}>Khôi phục mặc định</Btn>{dirty && <Btn type="button" onClick={() => setDraft(baseline)}>Hoàn tác</Btn>}<span role="status" className="text-xs">{dirty ? 'Có thay đổi chưa lưu' : savedAt ? `Đã lưu lúc ${savedAt}` : 'Chưa có thay đổi'}</span></StickySaveBar>
    </form>}
    {data && section === 'du-lieu' && <><Btn onClick={() => { const url = URL.createObjectURL(new Blob([JSON.stringify(data.sections, null, 2)], { type: 'application/json' })); const a = document.createElement('a'); a.href = url; a.download = 'studio-settings.json'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000) }}>Xuất cài đặt JSON</Btn><h2 className="text-sm">Nhật ký thay đổi cài đặt</h2>{!data.audit.length && <p>Chưa có thay đổi được ghi nhận.</p>}<ul className="grid gap-3">{data.audit.slice().reverse().map(a => <li key={a.id} className="border-b border-line text-sm pb-3 min-w-0"><b>{settingsSections[a.section]?.label ?? a.section}</b><p>{a.actor} · {new Date(a.at).toLocaleString('vi-VN')}</p><details><summary>Trước / sau</summary><pre className="whitespace-pre-wrap break-all text-xs">{JSON.stringify({ before: a.before, after: a.after }, null, 2)}</pre></details></li>)}</ul></>}
    {key === 'thong-bao' && <NotificationOutboxPanel />}
    {key === 'doanh-nghiep' && <><a href="#/admin/cai-dat/phap-ly" className="text-accent min-h-11">Biên tập chính sách pháp lý →</a><ProductionSettingsPanel /></>}
  </Page>
}
