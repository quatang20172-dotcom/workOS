import { useState } from 'react'
import { initializeSmePackages } from '@/workos/actions/staff'
import { smePackage } from '@/workos/lib/sme-packages'
import { findService } from '../../lib/catalog'
import { useStore } from '../../store'
import CreateService from '../../components/CreateService'
import ServiceDetail from './ServiceDetail'
import { Btn, Page, PageHead, vnd } from '../../ui'

export default function Services({ packages = false, selected, tab }: { packages?: boolean; selected?: string; tab?: string }) {
  const { db, syncApp, appLoadError, appLoading } = useStore()
  const [creating, setCreating] = useState(false)
  const [initializing, setInitializing] = useState(false)
  const [error, setError] = useState('')
  const section = packages ? 'goi-sme' : 'dich-vu'
  const rows = db.catalog.filter(r => Boolean(smePackage(r.code)) === packages)
  if (appLoadError) return <Page><p role="alert">{appLoadError}</p><Btn onClick={() => void syncApp().catch(() => undefined)}>Thử tải lại</Btn></Page>
  if (appLoading && (selected ? !rows.some(row => row.code === selected) : !rows.length)) return <Page><p role="status">Đang tải danh mục…</p></Page>
  if (selected) {
    const row = rows.find(r => r.code === selected)
    return row ? <ServiceDetail key={row.code} row={row} tab={tab} backTab={section} /> : <Page><p>Không tìm thấy dịch vụ.</p><a href={`#/admin/dich-vu/${section}`}>Về danh sách</a></Page>
  }
  const initialize = async () => {
    if (initializing) return
    setInitializing(true); setError('')
    try { const result = await initializeSmePackages(); if (!result.ok) setError(result.error); else await syncApp() }
    catch { setError('Không thể khởi tạo gói. Vui lòng thử lại.') }
    finally { setInitializing(false) }
  }
  return <Page max={1180}>
    <PageHead title={packages ? 'Gói SME' : 'Dịch vụ'} sub="Giá mới áp dụng cho yêu cầu mới. Báo giá đã gửi giữ nguyên snapshot." end={!packages && <Btn kind="primary" onClick={() => setCreating(true)}>Thêm dịch vụ</Btn>} />
    {error && <p role="alert" className="text-warn text-sm">{error}</p>}
    {rows.length === 0 ? <div className="border border-line rounded-r2 p-6 grid gap-3"><p>{packages ? 'Chưa có gói SME.' : 'Chưa có dịch vụ. Dùng nút Thêm dịch vụ để bắt đầu.'}</p>{packages && <Btn disabled={initializing} onClick={() => { void initialize() }}>{initializing ? 'Đang khởi tạo…' : 'Khởi tạo 3 gói SME'}</Btn>}</div> : <div className="overflow-x-auto border border-line rounded-r2"><table className="w-full text-sm text-left"><thead><tr>{['Tên', ...(packages ? ['Dịch vụ thành phần'] : []), 'Giá gốc', 'Trạng thái', ...(packages ? ['Cọc'] : ['Câu hỏi brief']), packages ? 'Số vòng' : 'Lượt sửa miễn phí'].map(label => <th key={label} scope="col" className="p-3 border-b border-line">{label}</th>)}</tr></thead><tbody>
      {rows.map(row => {
        const base = findService(row.code)
        const pack = smePackage(row.code)
        const href = `#/admin/dich-vu/${section}/${encodeURIComponent(row.code)}/gia`
        return <tr key={row.code} className="border-b border-line hover:bg-side">
          <td className="p-3"><a className="underline text-accent" href={href}>{base?.name ?? row.name ?? row.code}</a></td>
          {packages && <td className="p-3">{pack?.components.map(code => findService(code)?.name ?? code).join(', ')}</td>}
          <td className="p-3 tabular-nums">{vnd(row.basePrice)}</td><td className="p-3">{row.active ? 'Đang bán' : 'Tạm ẩn'}</td>
          <td className="p-3">{packages ? `${pack?.depositPct ?? 50}%` : (row.briefForm ?? base?.briefForm)?.fields.length ?? 0}</td><td className="p-3">{row.includedRevisions}</td>
        </tr>
      })}
    </tbody></table></div>}
    {packages && rows.length > 0 && rows.length < 3 && <Btn disabled={initializing} onClick={() => { void initialize() }}>Khởi tạo gói SME còn thiếu</Btn>}
    {creating && <CreateService onClose={() => setCreating(false)} />}
  </Page>
}
