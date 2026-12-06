import { useEffect, useState } from 'react'
import { getOrderAcceptance } from '@/workos/actions/reviewRounds'
import { routeHash } from '../nav'
import { Btn } from '../ui'

type Document = Awaited<ReturnType<typeof getOrderAcceptance>>

export default function OrderAcceptancePrint({ code, roundId, staff }: { code: string; roundId: string; staff: boolean }) {
  const [record, setRecord] = useState<Document | 'error' | null>(null)
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let current = true
    getOrderAcceptance({ code, roundId }).then(value => { if (current) setRecord(value) }, () => { if (current) setRecord('error') })
    return () => { current = false }
  }, [code, roundId, attempt])

  return <main className="mx-auto w-full min-w-0 max-w-3xl px-4 py-6 print:max-w-none print:p-0">
    <nav className="mb-4 flex flex-wrap items-center justify-between gap-2 print:hidden" aria-label="Biên bản nghiệm thu">
      <a className="inline-flex min-h-11 items-center text-accent underline" href={routeHash(staff ? ['admin', 'viec', code] : ['app', 'don-hang', code])}>Về chi tiết đơn</a>
      {record && record !== 'error' ? <Btn type="button" kind="primary" onClick={() => window.print()}>In / Lưu PDF</Btn> : null}
    </nav>
    {record === null ? <p role="status">Đang tải biên bản…</p> : record === 'error' ? <div className="grid gap-2 justify-items-start">
      <p role="alert">Không mở được biên bản. Bạn hãy kiểm tra tài khoản và thử lại.</p>
      <Btn type="button" onClick={() => { setRecord(null); retry(previous => previous + 1) }}>Thử lại</Btn>
    </div> : <AcceptancePaper record={record} />}
  </main>
}

function AcceptancePaper({ record: { snapshot, hash } }: { record: Document }) {
  const verifyUrl = new URL(`${window.location.pathname}${routeHash(['xac-minh-nghiem-thu', hash])}`, window.location.origin).href
  const approvedAt = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone: snapshot.timeZone }).format(new Date(snapshot.approvedAt))
  return <article className="grid min-w-0 grid-cols-1 gap-5 bg-white p-4 text-black [overflow-wrap:anywhere] sm:p-8 print:block print:p-0 print:text-[11pt] print:[&>section]:mt-5">
    <style>{'@page { size: A4; margin: 16mm; @bottom-center { content: "Trang " counter(page); } } @media print { body { background: white; } }'}</style>
    <header className="border-b border-neutral-300 pb-4">
      <p className="font-medium">{snapshot.studio.name}</p>
      {snapshot.studio.taxId ? <p>Mã số thuế: {snapshot.studio.taxId}</p> : null}
      <h1 className="mt-4 font-serif text-2xl font-semibold sm:text-3xl">Biên bản nghiệm thu</h1>
      <p>Đơn {snapshot.orderCode} · Vòng {snapshot.roundNumber}</p>
    </header>
    <section>
      <h2 className="font-semibold">Các bên và phạm vi</h2>
      <p>Bên thực hiện: {snapshot.studio.name}</p>
      <p>Bên nghiệm thu: {snapshot.customer.name}{snapshot.customer.brand ? ` · ${snapshot.customer.brand}` : ''}</p>
      <p className="whitespace-pre-wrap">Phạm vi: {snapshot.scope || 'Các tệp của phiên bản được duyệt trong đơn hàng.'}</p>
    </section>
    <section>
      <h2 className="font-semibold">Tệp trong phạm vi nghiệm thu</h2>
      {snapshot.deliverables.length ? <table className="mt-2 w-full table-fixed border-collapse text-left text-sm">
        <thead className="print:table-header-group"><tr className="border-b border-neutral-400"><th scope="col" className="w-1/2 py-1 pr-2">Tên tệp</th><th scope="col" className="py-1 pr-2">Loại</th><th scope="col" className="py-1">Phiên bản</th></tr></thead>
        <tbody>{snapshot.deliverables.map((file, index) => <tr key={index} className="border-b border-neutral-200 align-top print:break-inside-avoid"><td className="py-1 pr-2">{file.filename}</td><td className="py-1 pr-2">{file.kind === 'preview' ? 'Bản duyệt' : 'Tệp gốc'}</td><td className="py-1">{file.version}</td></tr>)}</tbody>
      </table> : <p>Không có tệp đính kèm được ghi nhận khi duyệt.</p>}
    </section>
    <section>
      <h2 className="font-semibold">Bằng chứng duyệt</h2>
      <p>Quyết định: {snapshot.decision === 'approved' ? 'Duyệt' : 'Duyệt kèm yêu cầu sửa nhỏ'}</p>
      <p>Thời điểm ghi nhận: <time dateTime={snapshot.approvedAt}>{approvedAt}</time> (giờ Việt Nam)</p>
      <p>Nguồn duyệt: {snapshot.approver === 'account' ? 'Tài khoản khách hàng' : 'Liên kết duyệt'}</p>
      <p>Mã băm IP: {snapshot.ipHash ? <code>{snapshot.ipHash}</code> : 'Không ghi nhận'}</p>
      <p className="whitespace-pre-wrap">Ghi chú: {snapshot.note || 'Không có'}</p>
    </section>
    <footer className="border-t border-neutral-300 pt-3 text-sm print:mt-5 print:break-inside-avoid">
      <p>Mã SHA-256 của bản ghi: <code>{hash}</code></p>
      <p>Đối chiếu mã tại <a className="underline" href={verifyUrl}>{verifyUrl}</a>.</p>
      <p>Biên bản ghi nhận quyết định duyệt, không xác nhận thanh toán hoặc thay thế chữ ký số.</p>
    </footer>
  </article>
}
