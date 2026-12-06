import { useEffect, useState } from 'react'
import { getPipeline } from '@/workos/actions/pipeline'
import { commercialLabels, type PipelineCard } from '@/workos/lib/pipeline'
import { pipelineFunnel } from '@/workos/lib/pipeline-funnel'
import { Btn } from '../ui'

export function PipelineFunnel({ since }: { since: number }) {
  const [cards, setCards] = useState<PipelineCard[] | null>(null)
  const [service, setService] = useState(''), [error, setError] = useState(''), [refresh, setRefresh] = useState(0)
  useEffect(() => {
    let alive = true
    setError('')
    void getPipeline().then(result => { if (alive) setCards(result.cards) }).catch(() => { if (alive) setError('Không tải được phễu. Bạn cần quyền xem công việc hoặc thử tải lại.') })
    return () => { alive = false }
  }, [refresh])
  const services = [...new Map((cards ?? []).filter(c => c.service).map(c => [c.service, c.serviceName])).entries()]
  return <section aria-label="Phễu bán hàng" className="grid gap-3 min-w-0">
    <h2>Phễu bán hàng</h2>
    <p className="text-xs text-ink-3">Nhóm mục tạo trong kỳ. Chuyển đổi chỉ tính mục có ghi nhận cả hai giai đoạn liên tiếp; thời gian trung bình chỉ tính lượt đã rời giai đoạn. Dữ liệu cũ thiếu lịch sử, mục bị hủy và brief chưa gửi không nằm trong mẫu.</p>
    <label className="grid gap-1 text-sm">Dịch vụ của phễu<select className="min-h-11 border border-line rounded-r p-2 bg-white" value={service} onChange={e => setService(e.target.value)}><option value="">Mọi dịch vụ</option>{services.map(([id, name]) => <option key={id} value={id}>{name}</option>)}</select></label>
    {error ? <p role="alert">{error} <Btn onClick={() => setRefresh(n => n + 1)}>Tải lại</Btn></p> : !cards ? <p role="status">Đang tải phễu…</p> : <div className="overflow-x-auto border border-line rounded-r"><table className="w-full text-sm min-w-[560px] text-left"><thead><tr><th className="p-2">Giai đoạn</th><th>Đã đến</th><th>Sang bước kế</th><th>Giờ trung bình</th><th>Lượt đo</th></tr></thead><tbody>{pipelineFunnel(cards, service, since).map(row => <tr key={row.stage} className="border-t border-line tabular-nums"><td className="p-2">{commercialLabels[row.stage]}</td><td>{row.reached}</td><td>{row.conversion === null ? '—' : `${Math.round(row.conversion * 100)}% (${row.converted}/${row.reached})`}</td><td>{row.averageHours === null ? '—' : row.averageHours.toFixed(1)}</td><td>{row.samples}</td></tr>)}</tbody></table></div>}
  </section>
}
