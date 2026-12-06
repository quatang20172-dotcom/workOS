import { useEffect, useState } from 'react'
import { getPublicLegal } from '@/workos/actions/legal'
import { LEGAL_NOTICE, type LegalSettings } from '@/workos/lib/legal'

const pages = { terms: ['Điều khoản dịch vụ', 'legalTerms'], privacy: ['Chính sách bảo mật', 'legalPrivacy'], refund: ['Chính sách hoàn tiền / hủy', 'legalRefund'] } as const
export default function Legal({ kind }: { kind: keyof typeof pages }) {
  const [data, setData] = useState<LegalSettings | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    setError(false)
    void getPublicLegal().then(result => { if (active) setData(result) }).catch(() => { if (active) setError(true) })
    return () => { active = false }
  }, [attempt])
  return <main className="min-h-dvh bg-studio-paper text-studio-dark"><div className="mx-auto grid max-w-2xl gap-6 px-4 py-12 sm:px-6">
    <a href="#/" className="min-h-11">← AI Studio</a>
    <h1 className="text-3xl">{pages[kind][0]}</h1>
    <p className="text-sm">{LEGAL_NOTICE}</p>
    {error ? <p role="alert">Không tải được chính sách. <button className="min-h-11 underline underline-offset-2" type="button" onClick={() => setAttempt(v => v + 1)}>Thử lại</button></p> : !data ? <p role="status">Đang tải chính sách…</p> : <><p className="text-xs">Phiên bản: {data.legalVersion}</p><div className="min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere] text-sm leading-relaxed">{data[pages[kind][1]]}</div></>}
    <nav aria-label="Chính sách" className="flex flex-wrap gap-x-4 text-sm [&>a]:inline-flex [&>a]:min-h-11 [&>a]:items-center"><a href="#/dieu-khoan">Điều khoản</a><a href="#/bao-mat">Bảo mật</a><a href="#/hoan-tien">Hoàn tiền / hủy</a><a href="#/dang-nhap">Đăng nhập</a></nav>
  </div></main>
}
