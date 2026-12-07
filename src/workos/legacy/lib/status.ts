// One status → tone map for the internal UI, so every screen colours the same state the same way.
import { JOB_STAGE_LABELS, type JobState } from './job-machine'
import { QUOTE_STATUS_LABEL, type QuoteStatusLike } from './quote-status'

export type StatusTone = 'neutral' | 'info' | 'accent' | 'ok' | 'warn' | 'danger'
/** Legacy dot tones used by older components (StatusDot, orderLabel). */
export type LegacyTone = 'run' | 'done' | 'wait' | 'queue' | 'stop'

export const legacyTone: Record<LegacyTone, StatusTone> = { run: 'accent', done: 'ok', wait: 'warn', queue: 'neutral', stop: 'danger' }

export const jobTone: Record<JobState, StatusTone> = {
  queued: 'neutral', offered: 'neutral', assigned: 'info', running: 'accent', input_required: 'warn', submitted: 'info',
  qc_review: 'info', pending_approval: 'warn', client_review: 'warn', revision_requested: 'warn', accepted: 'accent',
  completed: 'ok', on_hold: 'neutral', stalled: 'danger', escalated: 'danger', canceled: 'danger', failed: 'danger',
}

type OrderLike = { status: 'awaiting_deposit' | 'active' | 'awaiting_final' | 'completed' | 'canceled'; job: JobState }

/** Staff-facing order status (label + tone) — the same text everywhere in the studio. */
export function orderStatus(o: OrderLike): { label: string; tone: StatusTone } {
  if (o.status === 'canceled') return { label: 'Đã hủy', tone: 'danger' }
  if (o.status === 'awaiting_deposit') return { label: 'Chờ cọc', tone: 'warn' }
  if (o.status === 'awaiting_final') return { label: 'Chờ thanh toán cuối', tone: 'warn' }
  return { label: JOB_STAGE_LABELS[o.job], tone: jobTone[o.job] }
}

export const quoteTone: Record<QuoteStatusLike, StatusTone> = { sent: 'warn', accepted: 'ok', expired: 'neutral', rejected: 'danger' }
export const quoteStatus = (s: QuoteStatusLike) => ({ label: QUOTE_STATUS_LABEL[s], tone: quoteTone[s] })

export const paymentStatus: Record<'pending' | 'paid' | 'expired', { label: string; tone: StatusTone }> = {
  pending: { label: 'Chờ thanh toán', tone: 'warn' }, paid: { label: 'Đã thanh toán', tone: 'ok' }, expired: { label: 'Hết hạn', tone: 'neutral' },
}

export const agentRunStatus: Record<'running' | 'completed' | 'failed' | 'canceled', { label: string; tone: StatusTone }> = {
  running: { label: 'Đang chạy', tone: 'accent' }, completed: { label: 'Hoàn tất', tone: 'ok' }, failed: { label: 'Lỗi', tone: 'danger' }, canceled: { label: 'Đã hủy', tone: 'neutral' },
}

export const runtimeStatus: Record<'connected' | 'paused' | 'disconnected', { label: string; tone: StatusTone }> = {
  connected: { label: 'Hoạt động', tone: 'ok' }, paused: { label: 'Tạm dừng', tone: 'warn' }, disconnected: { label: 'Chưa kết nối', tone: 'neutral' },
}

export const memberStatus = (active: boolean) => active ? { label: 'Đang hoạt động', tone: 'ok' as StatusTone } : { label: 'Đã khóa', tone: 'neutral' as StatusTone }
export const serviceStatus = (active: boolean) => active ? { label: 'Đang bán', tone: 'ok' as StatusTone } : { label: 'Ngừng bán', tone: 'neutral' as StatusTone }
