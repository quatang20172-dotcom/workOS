import { beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findByID: vi.fn(), update: vi.fn(), runAgent: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
vi.mock('./modules', () => ({ runAgent: m.runAgent }))
import { approveReviewAgentReply, listReviewAgentReplies, sendReviewToAgent } from './reviewAgent'
import { revisionBrief, REVISION_BRIEF_PREFIX } from '../collections/revision-brief'
const comment = { id: 'c1', order: 'o1', version: 2, x: 10, y: 20, text: 'Fix colour', status: 'open', replies: [] }
const key = [...comment.id].reduce((hash, char) => ((hash * 31) + char.charCodeAt(0)) >>> 0, 7)
const run = { id: 'run1', order: 'o1', orderVersion: 2, status: 'completed', output: 'Real agent reply', createdAt: '2026-12-06T00:00:00Z', input: REVISION_BRIEF_PREFIX + JSON.stringify(revisionBrief('AIS-1', 2, [comment])) }
beforeEach(() => {
  vi.resetAllMocks()
  m.currentUser.mockResolvedValue({ id: 'staff1', collection: 'users', role: 'admin', active: true })
  m.find.mockImplementation(async ({ collection }: { collection: string }) => ({ docs: collection === 'orders' ? [{ id: 'o1', version: 2 }] : collection === 'review-comments' ? [comment] : collection === 'agent-runs' ? [run, { ...run, id: 'foreign', order: 'other' }, { ...run, id: 'old', orderVersion: 1 }] : [] }))
  m.findByID.mockResolvedValue(run)
  m.runAgent.mockResolvedValue({ id: 'run1' })
})
it('dispatches a structured brief to the real action contract, without posting customer-visible replies', async () => {
  expect(await sendReviewToAgent('AIS-1', 'agent1')).toEqual({ id: 'run1' })
  expect(m.runAgent).toHaveBeenCalledWith(expect.objectContaining({ agent: 'agent1', orderCode: 'AIS-1', input: expect.stringContaining('"thread":"c1"') }))
  expect(m.update).not.toHaveBeenCalled()
})
it('keeps output staff-only and filters foreign orders and stale versions', async () => {
  expect(await listReviewAgentReplies('AIS-1')).toEqual([{ run: 'run1', thread: key, text: run.output, at: run.createdAt }])
  m.currentUser.mockResolvedValue({ id: 'customer', collection: 'users', role: 'customer' })
  await expect(listReviewAgentReplies('AIS-1')).rejects.toThrow()
  await expect(sendReviewToAgent('AIS-1', 'agent1')).rejects.toThrow()
  await expect(approveReviewAgentReply('AIS-1', key, 'run1')).rejects.toThrow()
  expect(m.update).not.toHaveBeenCalled()
})
it('publishes only a verified completed run after reviewer approval', async () => {
  await approveReviewAgentReply('AIS-1', key, 'run1')
  expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ collection: 'review-comments', id: 'c1', overrideAccess: false, data: { replies: [expect.objectContaining({ from: 'owner', text: expect.stringContaining('AI · Studio đã duyệt [run1]') })] } }))
  m.update.mockClear()
  m.findByID.mockResolvedValue({ ...run, order: 'other' })
  await expect(approveReviewAgentReply('AIS-1', key, 'run1')).rejects.toThrow()
  expect(m.update).not.toHaveBeenCalled()
})
it('does not start a run when no authorized order is found', async () => {
  m.find.mockResolvedValue({ docs: [] })
  await expect(sendReviewToAgent('missing', 'agent1')).rejects.toThrow()
  expect(m.runAgent).not.toHaveBeenCalled()
})
it('uses the preceding revision notes for the just-created internal QC version', async () => {
  m.find.mockImplementation(async ({ collection }: { collection: string }) => ({ docs: collection === 'orders'
    ? [{ id: 'o1', version: 3, jobState: 'pending_approval' }]
    : collection === 'review-comments' ? [comment] : [] }))
  await expect(sendReviewToAgent('AIS-1', 'agent1', 2)).rejects.toThrow('Bản sửa không còn')
  expect(m.runAgent).not.toHaveBeenCalled()
  await sendReviewToAgent('AIS-1', 'agent1', 3)
  expect(m.runAgent).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ input: expect.stringContaining('"code":"AIS-1","version":3,"annotations":[{"thread":"c1"') }))
})
