import { ResponsiveTable, TableCell } from '../../ui/ResponsiveTable'
import { useState } from 'react'
import { recommendPackage, smePackage } from '@/workos/lib/sme-packages'
import { useMine, useStore } from '../../store'
import { Btn, Page, PageHead, vnd } from '../../ui'
import CreateBriefQuote from '../../components/CreateBriefQuote'

export default function Packages() {
  const { db } = useStore()
  const { customer } = useMine()
  const [selected, setSelected] = useState('')
  const packages = db.catalog.filter(s => s.active && smePackage(s.code))
  const recommended = recommendPackage(customer.industry, customer.goal7Days)
  return <Page max={1180}>
    <PageHead title="Gói trọn gói" sub="Đầu ra rõ ràng, giá trọn gói. Thời gian mục tiêu tính từ khi đủ yêu cầu chi tiết (brief) và cọc; không cam kết doanh số." />
    {!packages.length && <p role="status">Chưa có gói đang bán. Vui lòng liên hệ Studio qua Chat.</p>}
    <div className="grid md:grid-cols-3 gap-4">
      {packages.map(service => {
        const pack = smePackage(service.code)!
        return <article key={service.code} className="min-w-0 rounded-r2 border border-line p-4 grid gap-3 content-start">
          {service.code === recommended && <p className="text-sm text-accent">Gợi ý theo ngành và mục tiêu 7 ngày</p>}
          <h2 className="text-lg">{service.name ?? pack.name}</h2>
          <p className="text-sm">{service.description ?? pack.description}</p>
          <p className="text-sm">Thành phần: {pack.components.map(c => c === 'post' ? 'Nội dung và thiết kế social' : c === 'qc' ? 'Kiểm tra chất lượng' : 'Landing page').join(' + ')}</p>
          <ul className="list-disc pl-5 text-sm">{(service.deliverables?.map(d => d.label) ?? pack.deliverables).map(d => <li key={d}>{d}</li>)}</ul>
          <p>{vnd(service.basePrice)} · Cọc {vnd(Math.round(service.basePrice * pack.depositPct / 100))} ({pack.depositPct}%)</p>
          <p className="text-sm">Mục tiêu {service.slaDays ?? pack.slaDays} ngày · {service.includedRevisions} lượt sửa</p>
          <Btn kind="primary" onClick={() => setSelected(service.code)}>Chọn gói</Btn>
        </article>
      })}
    </div>
    {!!packages.length && <div className="my-6">
      <ResponsiveTable label="So sánh gói dịch vụ"><caption className="text-left py-2">So sánh gói dịch vụ</caption><thead><tr>{['Gói', 'Giá VND', 'Cọc 50%', 'Ngày mục tiêu', 'Vòng sửa'].map(h => <th scope="col" key={h} className="p-2 whitespace-nowrap">{h}</th>)}</tr></thead>
      <tbody>{packages.map(s => <tr key={s.code} className="border-t border-line"><TableCell label="Gói" className="p-2">{s.name}</TableCell><TableCell label="Giá VND" className="p-2">{vnd(s.basePrice)}</TableCell><TableCell label="Cọc 50%" className="p-2">{vnd(Math.round(s.basePrice / 2))}</TableCell><TableCell label="Ngày mục tiêu" className="p-2">{s.slaDays}</TableCell><TableCell label="Vòng sửa" className="p-2">{s.includedRevisions}</TableCell></tr>)}</tbody></ResponsiveTable>
    </div>}
    {selected && packages.some(p => p.code === selected) && <CreateBriefQuote key={selected} serviceCode={selected} onClose={() => setSelected('')} closeLabel="Quay lại" />}
  </Page>
}
