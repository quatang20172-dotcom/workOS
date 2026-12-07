import { useEffect, useState, type ReactNode } from 'react'
import { Button } from './Button'

export const LOAD_TIMEOUT_MS = 15_000

/** True once `loading` has lasted longer than `ms` without finishing. Resets when loading stops or `resetKey` changes. */
export function useLoadTimeout(loading: boolean, ms = LOAD_TIMEOUT_MS, resetKey?: unknown) {
  const [timedOut, setTimedOut] = useState(false)
  useEffect(() => {
    setTimedOut(false)
    if (!loading) return
    const timer = setTimeout(() => setTimedOut(true), ms)
    return () => clearTimeout(timer)
  }, [loading, ms, resetKey])
  return loading && timedOut
}

export function LoadingState({ label = 'Đang tải…', rows = 0 }: { label?: string; rows?: number }) {
  return <div role="status" aria-live="polite" className="grid gap-2 p-4 text-ui text-ink-3">
    <span>{label}</span>
    {Array.from({ length: rows }).map((_, i) => <span key={i} aria-hidden="true" className="sk h-3" style={{ width: `${70 - i * 12}%` }} />)}
  </div>
}

export function EmptyState({ title, hint, action, className = '' }: { title: ReactNode; hint?: ReactNode; action?: ReactNode; className?: string }) {
  return <div className={`grid justify-items-start gap-2 rounded-r2 border border-dashed border-line bg-side p-6 text-ui ${className}`}>
    <p className="text-sm font-medium text-ink">{title}</p>
    {hint && <p className="text-ink-3 max-w-prose">{hint}</p>}
    {action && <div className="pt-1 flex flex-wrap gap-2">{action}</div>}
  </div>
}

export function ErrorState({ message, onRetry }: { message: ReactNode; onRetry?: () => void }) {
  return <div role="alert" className="flex flex-wrap items-center gap-3 rounded-r2 border border-danger/30 bg-danger-soft p-4 text-ui text-danger-ink">
    <span className="flex-1 min-w-0">{message}</span>
    {onRetry && <Button size="s" onClick={onRetry}>Thử lại</Button>}
  </div>
}

/**
 * Loading → content / empty / error, with one rule: a load that lasts more than 15 s becomes an error with "Thử lại",
 * so no screen stays on "Đang tải…" forever.
 */
export function AsyncState({ loading, error, empty, onRetry, loadingLabel, timeoutMessage = 'Không tải được dữ liệu: máy chủ phản hồi quá lâu.', timeoutMs = LOAD_TIMEOUT_MS, children }: {
  loading: boolean; error?: ReactNode; empty?: ReactNode | false; onRetry?: () => void; loadingLabel?: string
  timeoutMessage?: string; timeoutMs?: number; children?: ReactNode
}) {
  const timedOut = useLoadTimeout(loading && !error, timeoutMs)
  if (error) return <ErrorState message={error} onRetry={onRetry} />
  if (timedOut) return <ErrorState message={timeoutMessage} onRetry={onRetry} />
  if (loading) return <LoadingState label={loadingLabel} />
  if (empty) return <>{empty}</>
  return <>{children}</>
}
