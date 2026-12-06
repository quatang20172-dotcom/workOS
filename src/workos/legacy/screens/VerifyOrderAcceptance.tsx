import { useEffect, useState } from 'react'
import { verifyOrderAcceptance } from '@/workos/actions/reviewRounds'
import { Btn } from '../ui'

export default function VerifyOrderAcceptance({ hash }: { hash: string }) {
  const [status, setStatus] = useState<'pending' | 'valid' | 'invalid' | 'error'>('pending')
  const [attempt, retry] = useState(0)
  useEffect(() => {
    let current = true
    verifyOrderAcceptance(hash).then(result => { if (current) setStatus(result.valid ? 'valid' : 'invalid') }, () => { if (current) setStatus('error') })
    return () => { current = false }
  }, [hash, attempt])
  return <main className="mx-auto grid max-w-xl justify-items-start gap-4 p-6">
    <h1 className="text-2xl font-semibold">Kiểm tra biên bản nghiệm thu</h1>
    {status === 'error' ? <>
      <p role="alert">Chưa kiểm tra được mã. Bạn hãy thử lại.</p>
      <Btn type="button" onClick={() => { setStatus('pending'); retry(previous => previous + 1) }}>Thử lại</Btn>
    </> : <p role="status" className="text-lg font-medium">{status === 'pending' ? 'Đang kiểm tra…' : status === 'valid' ? 'Mã hợp lệ' : 'Mã không hợp lệ'}</p>}
    <p className="text-sm text-ink-2">Trang này chỉ đối chiếu mã với bản ghi nghiệm thu, không kiểm tra nội dung tệp PDF của bạn.</p>
  </main>
}
