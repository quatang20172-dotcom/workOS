import { reconcileOutbox, serializeOutbox } from './notification-outbox.server'

const actions: Record<string, Set<string>> = {
  workflow: new Set(['initializeOrderWorkflow', 'commandOrderWorkflow']),
  commerce: new Set(['persistQuote', 'persistStaffQuote', 'requoteManagedQuote', 'acceptManagedQuote']),
  reviewLinks: new Set(['decidePublicReview']),
  reviewRounds: new Set(['openReviewRound', 'decideReviewRound']),
  payment: new Set(['payManagedDepositWithCredit', 'payManagedPartialDepositWithCredit', 'approveManagedDraft', 'payManagedFinalWithCredit', 'settleManagedPayment', 'confirmManualDeposit']),
}
// Reconcile after the authorized workflow commits; never send network messages in an RPC.
export async function recordNotificationEvents() {
  try { await serializeOutbox(reconcileOutbox) }
  catch { console.error('[workos] Notification enqueue failed; scheduled reconciliation is required.') }
}

// Reconciling re-reads every source collection, so it runs after the response instead of inside it.
// Requests arriving while one pass runs share a single follow-up pass, which still sees their commits.
let running: Promise<void> | null = null
let rerun = false
export function scheduleNotificationEvents(): Promise<void> {
  if (running) { rerun = true; return running }
  running = (async () => {
    try { do { rerun = false; await recordNotificationEvents() } while (rerun) }
    finally { running = null }
  })()
  return running
}
/** Resolves once background reconciliation has drained (tests, graceful shutdown). */
export function notificationEventsSettled(): Promise<void> { return running ?? Promise.resolve() }

export function withNotificationEvents(module: string, exports: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(exports).map(([name, fn]) => [name, typeof fn === 'function' && actions[module]?.has(name) ? async (...args: unknown[]) => {
    const result = await fn(...args)
    if (!(result && typeof result === 'object' && 'ok' in result && result.ok === false)) void scheduleNotificationEvents()
    return result
  } : fn]))
}
