import { useEffect, useState } from 'react'
import { getOperationsReport } from '@/workos/actions/operations'
import { Btn, vnd, when } from '../ui'
import { saigonDay } from '@/workos/lib/operations-report'

export function OperationsReport() {
  const [data, setData] = useState<Awaited<ReturnType<typeof getOperationsReport>> | null>(null)
  const [error, setError] = useState('')
  const [selectedMonth, setSelectedMonth] = useState('')
  const [page, setPage] = useState(0)
  useEffect(() => {
    let active = true, fetching = false
    const load = async () => { if (fetching || document.hidden) return; fetching = true; try { const result = await getOperationsReport(); if (active) { setData(result); setError('') } } catch { if (active) setError('Không cập nhật được số liệu; dữ liệu đang hiển thị có thể đã cũ.') } finally { fetching = false } }
    void load(); const timer = setInterval(() => void load(), 15000)
    return () => { active = false; clearInterval(timer) }
  }, [])
  return <section className="grid gap-3" aria-label="Hoạt động trực tiếp">
    <div className="flex flex-wrap gap-2 items-baseline"><h2 className="text-sm">Hoạt động thực tế</h2><span className="ml-auto text-xs text-ink-3">{data ? `Cập nhật ${when(Date.parse(data.updatedAt))} · giờ Việt Nam` : 'Đang tải…'}</span></div>
    {error && <p role="alert" className="text-xs text-warn">{error}</p>}
    <dl className="grid grid-cols-3 max-md:grid-cols-1 border-y border-line">{[
      ['Đã bàn giao tháng này', data ? String(data.deliveredMonth) : '—', data ? `${data.deliveredToday} hôm nay · tháng ${data.month}` : ''],
      ['Credit khách hàng còn lại', data?.creditBalanceVnd != null ? vnd(data.creditBalanceVnd) : '—', data?.creditBalanceVnd == null ? 'Không có quyền xem credit' : 'Tổng số dư còn dùng được trong ứng dụng'],
      ['Lượt chạy nền hôm nay', data ? String(data.backgroundToday) : '—', data ? `${data.running} đang chạy` : ''],
    ].map(([label,value,sub]) => <div key={label} className="py-4 px-3 grid gap-1"><dt className="text-xs text-ink-3">{label}</dt><dd className="text-2xl font-medium tabular-nums">{value}</dd><dd className="text-xs text-ink-3">{sub}</dd></div>)}</dl>
    {data && <details className="border border-line rounded-r2 px-4 py-2.5 bg-white"><summary className="cursor-pointer text-[13px] font-medium select-none">Nhật ký 14 ngày gần nhất</summary><div className="overflow-x-auto mt-2"><table className="w-full text-[13px] tabular-nums"><thead className="text-xs text-ink-3"><tr>{['Ngày','Đã bàn giao','Chạy nền','Hoàn tất','Lỗi'].map(x => <th key={x} className="text-left font-normal py-2">{x}</th>)}</tr></thead><tbody>{data.days.slice().reverse().map(d => <tr key={d.day} className="border-t border-line"><td className="py-2">{d.day}</td><td>{d.delivered}</td><td>{d.backgroundRuns}</td><td>{d.completed}</td><td>{d.failed}</td></tr>)}</tbody></table></div></details>}
    {data && <>
      <h3 className="text-sm mt-3">Hiệu suất bàn giao theo tháng</h3>
      <div className="overflow-x-auto"><table className="w-full text-[13px] tabular-nums"><thead className="text-xs text-ink-3"><tr>{['Tháng','Tổng bàn giao','Đơn báo giá','Việc qua chat','Có agent thực hiện'].map(x => <th key={x} className="text-left font-normal py-2 px-2 whitespace-nowrap">{x}</th>)}</tr></thead><tbody>{data.months.map(m => <tr key={m.month} className="border-t border-line"><td className="py-2 px-2"><Btn size="s" kind={(selectedMonth || data.month) === m.month ? 'primary' : 'plain'} onClick={() => { setSelectedMonth(m.month); setPage(0) }}>{m.month}</Btn></td><td className="px-2">{m.delivered}</td><td className="px-2">{m.orders}</td><td className="px-2">{m.chat}</td><td className="px-2">{m.agent}</td></tr>)}</tbody></table></div>
      <h3 className="text-sm">Bàn giao thực tế · {selectedMonth || data.month}</h3>
      {(() => {
        const items = data.deliveries.filter(d => saigonDay(d.deliveredAt).startsWith(selectedMonth || data.month))
        const currentPage = Math.min(page, Math.max(0, Math.ceil(items.length / 10) - 1))
        return <><ul className="divide-y divide-line">{items.slice(currentPage * 10, currentPage * 10 + 10).map(d => <li key={`${d.kind}-${d.id}`} className="py-3 grid gap-1"><span className="text-sm break-words">{d.title}</span><span className="text-xs text-ink-3 break-words">{d.kind === 'chat' ? 'Đã gửi kết quả vào chat' : 'Đã mở tệp gốc cho khách'} · {d.service} · {d.agentName}</span><time className="text-xs text-ink-3">{new Date(d.deliveredAt).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })}</time></li>)}</ul>{!items.length && <p className="text-xs text-ink-3 py-3">Chưa có bàn giao được xác minh trong tháng này.</p>}{items.length > 10 && <div className="flex items-center gap-2"><Btn size="s" disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>Trước</Btn><span className="text-xs text-ink-3">{currentPage + 1} / {Math.ceil(items.length / 10)}</span><Btn size="s" disabled={(currentPage + 1) * 10 >= items.length} onClick={() => setPage(currentPage + 1)}>Sau</Btn></div>}</>
      })()}
      {data.unverifiedDeliveries > 0 && <p className="text-xs text-warn">{data.unverifiedDeliveries} bàn giao thiếu bằng chứng hoặc thời điểm, chưa tính hiệu suất.</p>}
      {data.unclassifiedRuns > 0 && <p className="text-xs text-ink-3">{data.unclassifiedRuns} lượt cũ chưa có dấu chạy nền.</p>}
    </>}
  </section>
}