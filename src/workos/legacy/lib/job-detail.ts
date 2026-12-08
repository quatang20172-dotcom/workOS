import type { JobState } from './job-machine'

export const JOB_TABS = [
  { slug: 'tong-quan', label: 'Tổng quan' },
  { slug: 'brief', label: 'Brief' },
  { slug: 'duyet', label: 'Duyệt' },
  { slug: 'tep', label: 'Tệp' },
  { slug: 'thanh-toan', label: 'Thanh toán' },
  { slug: 'nhat-ky', label: 'Nhật ký' },
] as const

export type JobTab = typeof JOB_TABS[number]['slug']
export const resolveJobTab = (tab?: string | null): JobTab => JOB_TABS.find(t => t.slug === tab)?.slug ?? 'tong-quan'
/** Linkable job tab: `#/admin/viec/<code>?tab=duyet`. The old path form `/<code>/duyet` still resolves. */
export const jobHref = (code: string, tab?: JobTab) => `#/admin/viec/${encodeURIComponent(code)}${tab && tab !== 'tong-quan' ? `?tab=${tab}` : ''}`
/** Adds a query value to a hash link whether or not it already has a query. */
export const withParam = (href: string, key: string, value: string) => `${href}${href.includes('?') ? '&' : '?'}${encodeURIComponent(key)}=${encodeURIComponent(value)}`
/** Tab from the route: the path segment wins (old links), otherwise `?tab=`. */
export function routeJobTab(pathTab: string | undefined, hash: string): string | undefined {
  if (pathTab) return pathTab
  return new URLSearchParams(hash.split('?')[1] || '').get('tab') ?? undefined
}

export const REVIEW_STATES: readonly JobState[] = ['submitted', 'qc_review', 'pending_approval', 'client_review', 'revision_requested']

export type JobPrimaryAction = { id: 'deposit' | 'assign' | 'review' | 'revise' | 'answer' | 'ai' | 'payments' | 'files'; label: string; tab: JobTab; anchor?: string; /** Set when the action cannot run yet; the header disables the button and shows this reason. */ disabledReason?: string; /** Short reason shown beside an action that leads to a prerequisite step. */ hint?: string }
type PrimaryInput = { status: string; job: JobState; reviewer?: string | null; paid: number; price: { depositAmount: number }; version?: number }

/** Why a new review round cannot open while the customer's revision request is pending. */
export const revisionNeededReason = (version = 0) => `Cần nộp bản sửa v${version + 1} trước khi mở vòng duyệt mới.`
type Perms = { readWork: boolean; manageWork: boolean; manageFinance: boolean }

/** The one action the header offers for the job's current state; everything else lives in the "Thao tác khác" menu. */
export function primaryJobAction(o: PrimaryInput, can: Perms): JobPrimaryAction {
  if (o.status === 'awaiting_deposit' && can.manageFinance && o.paid < o.price.depositAmount) return { id: 'deposit', label: 'Ghi nhận cọc', tab: 'tong-quan' }
  if (o.status === 'active' && can.manageWork && !o.reviewer) return { id: 'assign', label: 'Phân công', tab: 'tong-quan', anchor: 'job-assign' }
  // After "Yêu cầu sửa" every round of the current version is decided: a new round needs the revised version first.
  if (can.readWork && o.job === 'revision_requested' && o.status === 'active') {
    const reason = revisionNeededReason(o.version)
    return can.manageWork
      ? { id: 'revise', label: `Nộp bản sửa v${(o.version ?? 0) + 1}`, tab: 'tep', anchor: 'job-delivery', hint: reason }
      : { id: 'review', label: 'Mở vòng duyệt', tab: 'duyet', anchor: 'job-review', disabledReason: reason }
  }
  if (can.readWork && REVIEW_STATES.includes(o.job) && o.status === 'active') return { id: 'review', label: 'Mở vòng duyệt', tab: 'duyet', anchor: 'job-review' }
  if (o.status === 'active' && can.manageWork && o.job === 'input_required') return { id: 'answer', label: 'Trả lời thay khách', tab: 'tong-quan', anchor: 'job-ai' }
  if (o.status === 'active' && can.manageWork && ['queued', 'offered', 'assigned', 'running', 'stalled', 'escalated'].includes(o.job)) return { id: 'ai', label: 'Chạy trợ lý AI', tab: 'tong-quan', anchor: 'job-ai' }
  if (o.status === 'completed' && can.readWork) return { id: 'files', label: 'Tệp & bàn giao', tab: 'tep' }
  return { id: 'payments', label: 'Xem thanh toán', tab: 'thanh-toan' }
}
