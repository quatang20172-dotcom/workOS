import { useEffect, useState } from 'react'
import { listReviewUnread } from '@/workos/actions/review'

export function useReviewUnread(enabled = true) {
  const [rows, setRows] = useState<Awaited<ReturnType<typeof listReviewUnread>>>([])
  useEffect(() => {
    if (!enabled) { setRows([]); return }
    let alive = true
    const refresh = () => { void Promise.resolve().then(() => listReviewUnread()).then(value => { if (alive) setRows(value) }).catch(() => {}) }
    refresh()
    const timer = window.setInterval(refresh, 30000)
    window.addEventListener('focus', refresh)
    window.addEventListener('review-read', refresh)
    return () => { alive = false; clearInterval(timer); window.removeEventListener('focus', refresh); window.removeEventListener('review-read', refresh) }
  }, [enabled])
  return rows
}
export function ReviewUnread({ code }: { code?: string }) {
  const rows = useReviewUnread()
  const count = rows.filter(r => !code || r.code === code).reduce((n, r) => n + r.unread, 0)
  if (!count) return null
  return <span role="status" className="text-xs rounded-r bg-accent/10 text-accent px-2 py-1">{count} trả lời góp ý chưa đọc</span>
}
