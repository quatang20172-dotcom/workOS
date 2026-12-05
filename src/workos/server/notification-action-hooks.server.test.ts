import { beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ reconcile: vi.fn() }))
vi.mock('./notification-outbox.server', () => ({ reconcileOutbox: m.reconcile, serializeOutbox: (work: () => Promise<unknown>) => work() }))
import { withNotificationEvents } from './notification-action-hooks.server'
beforeEach(() => { vi.clearAllMocks(); m.reconcile.mockResolvedValue(undefined) })
it('records only successful authorized workflow actions, preserving their results', async () => {
  const success = vi.fn().mockResolvedValue({ ok: true, code: 'BG-1' })
  const fail = vi.fn().mockResolvedValue({ ok: false, error: 'denied' })
  const read = vi.fn().mockResolvedValue([])
  const wrapped = withNotificationEvents('commerce', { persistQuote: success, persistStaffQuote: fail, list: read }) as Record<string, (...args: unknown[]) => Promise<unknown>>
  expect(await wrapped.persistQuote('input')).toEqual({ ok: true, code: 'BG-1' })
  expect(success).toHaveBeenCalledWith('input')
  await wrapped.persistStaffQuote(); await wrapped.list()
  expect(m.reconcile).toHaveBeenCalledTimes(1)
  success.mockRejectedValue(new Error('denied'))
  await expect(wrapped.persistQuote()).rejects.toThrow('denied')
  expect(m.reconcile).toHaveBeenCalledTimes(1)
})
it('does not turn a committed workflow into a failed customer response when enqueue fails', async () => {
  const log = vi.spyOn(console, 'error').mockImplementation(() => {})
  m.reconcile.mockRejectedValue(new Error('private database detail'))
  const wrapped = withNotificationEvents('reviewRounds', { openReviewRound: async () => ({ id: 'round' }) }) as Record<string, () => Promise<unknown>>
  expect(await wrapped.openReviewRound()).toEqual({ id: 'round' })
  expect(log).toHaveBeenCalledWith('[workos] Notification enqueue failed; scheduled reconciliation is required.')
  log.mockRestore()
})
