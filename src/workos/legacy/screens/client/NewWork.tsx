import { useState } from 'react'
import { recommendPackage, smePackage } from '@/workos/lib/sme-packages'
import { useMine, useStore } from '../../store'
import { Btn, Page, PageHead, Stepper, vnd } from '../../ui'
import CreateBriefQuote from '../../components/CreateBriefQuote'

export default function NewWork({ code }: { code?: string }) {
  const { db } = useStore()
  const { customer } = useMine()
  const available = (db.catalog ?? []).filter(service => service.active)
  const [selected, setSelected] = useState(() => available.some(service => service.code === code) ? code! : '')
  const [quote, setQuote] = useState('')
  const service = available.find(service => service.code === selected)
  const recommended = recommendPackage(customer.industry, customer.goal7Days)
  const packages = available.filter(service => smePackage(service.code))
  const singles = available.filter(service => !smePackage(service.code))
  return <Page max={1180}>
    <PageHead title="Đặt việc" sub="Chọn đầu ra, gửi yêu cầu chi tiết và nhận báo giá trước khi thanh toán." />
    <Stepper steps={[{ id: 'choose', label: 'Chọn việc' }, { id: 'brief', label: 'Yêu cầu chi tiết' }, { id: 'quote', label: 'Báo giá' }]} current={quote ? 'quote' : service ? 'brief' : 'choose'} />
    {quote ? <section className="grid gap-3 border border-line rounded-r2 p-5" role="status"><h2>Báo giá đã sẵn sàng</h2><a className="text-accent underline" href={`#/app/bao-gia/${quote}`}>Xem chi tiết báo giá {quote}</a><Btn onClick={() => { setQuote(''); setSelected('') }}>Đặt việc khác</Btn></section>
      : service ? <CreateBriefQuote key={service.code} serviceCode={service.code} onClose={() => setSelected('')} onCreated={setQuote} closeLabel="Quay lại" />
      : <>
        {code && !available.some(service => service.code === code) && <p role="status">Lựa chọn này hiện không còn bán. Bạn có thể chọn dịch vụ khác bên dưới.</p>}
        {([['Gói dịch vụ', packages], ['Dịch vụ lẻ', singles]] as const).map(([title, services]) => services.length > 0 && <section key={title} className="grid gap-3"><h2 className="text-lg">{title}</h2><div className="grid md:grid-cols-3 gap-4">
          {services.map(service => <article key={service.code} className="grid content-start gap-3 border border-line rounded-r2 p-4">
            {service.code === recommended && <p className="text-sm text-accent">Gợi ý theo ngành và mục tiêu 7 ngày</p>}
            <h3>{service.name}</h3><p className="text-sm">{service.description}</p>
            <ul className="list-disc pl-5 text-sm">{(service.deliverables ?? []).map(item => <li key={item.label}>{item.label}</li>)}</ul>
            <p>{vnd(service.basePrice)} · {service.slaDays} ngày mục tiêu · {service.includedRevisions} lượt sửa</p>
            {smePackage(service.code) && <p className="text-sm">Cọc 50% · {vnd(Math.round(service.basePrice / 2))}</p>}
            <Btn kind="primary" onClick={() => setSelected(service.code)}>Chọn {service.name}</Btn>
          </article>)}
        </div></section>)}
        {!available.length && <p role="status">Studio đang cập nhật dịch vụ. Trợ lý có thể tiếp nhận nhu cầu của bạn.</p>}
        <a className="text-accent underline min-h-11 inline-flex items-center" href="#/app/chat">Chưa chắc? Hỏi Trợ lý</a>
      </>}
  </Page>
}
