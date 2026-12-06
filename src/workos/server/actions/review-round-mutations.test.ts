import { beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findByID: vi.fn(), findGlobal: vi.fn(), rpc: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
vi.mock('../local-backend.server', () => ({ getBackendAdmin: async () => ({ rpc: m.rpc }), isLocalBackendMode: () => true }))
import { acceptReviewMinorChanges, decideReviewRound, openReviewRound, setReviewDue } from './reviewRounds'

beforeEach(() => {
  vi.resetAllMocks()
  m.currentUser.mockResolvedValue({ id: 'c1', collection: 'users', role: 'customer', active: true })
  m.find.mockImplementation(async ({ collection }: { collection: string }) => ({ docs: collection === 'orders' ? [{ id: 'o1', code: 'AIS-1', customer: 'c1', version: 1, status: 'active', jobState: 'client_review', includedRevisions: 1, usedRevisions: 0 }] : [] }))
  m.findGlobal.mockResolvedValue({ studioName: 'Studio A' })
  m.findByID.mockResolvedValue({ id: 'r1', order: 'o1', stage: 'client', version: 1, status: 'pending' })
  m.rpc.mockResolvedValue({ data: { id: 'r1', status: 'approved' }, error: null })
})
const staff = () => m.currentUser.mockResolvedValue({ id: 's1', collection: 'users', role: 'specialist', permissions: ['work.read', 'approvals.manage'] })

it('denies customers QC decisions, including replays', async () => {
  for (const status of ['pending', 'approved']) {
    m.findByID.mockResolvedValue({ id: 'r1', order: 'o1', stage: 'internal_qc', status, version: 1 })
    await expect(decideReviewRound({ code: 'AIS-1', roundId: 'r1', decision: 'approved' })).rejects.toThrow('không có quyền')
  }
  expect(m.rpc).not.toHaveBeenCalled()
})
it('denies staff decisions in the customer stage and another order round', async () => {
  staff()
  await expect(decideReviewRound({ code: 'AIS-1', roundId: 'r1', decision: 'approved' })).rejects.toThrow('không có quyền')
  m.findByID.mockResolvedValue({ id: 'r2', order: 'o2', stage: 'internal_qc', status: 'pending', version: 1 })
  await expect(decideReviewRound({ code: 'AIS-1', roundId: 'r2', decision: 'approved' })).rejects.toThrow('Không tìm thấy')
  expect(m.rpc).not.toHaveBeenCalled()
})
it('requires a minor-change note before calling the transaction', async () => {
  await expect(decideReviewRound({ code: 'AIS-1', roundId: 'r1', decision: 'approved_with_changes', note: ' ' })).rejects.toThrow('cần có góp ý')
  expect(m.rpc).not.toHaveBeenCalled()
  await decideReviewRound({ code: 'AIS-1', roundId: 'r1', decision: 'approved_with_changes', note: ' Sửa màu ' })
  expect(m.rpc).toHaveBeenCalledWith('workos_decide_review_round', expect.objectContaining({ p_actor: 'c1', p_note: 'Sửa màu', p_expected: expect.objectContaining({ status: 'pending' }),
    p_acceptance: expect.objectContaining({ acceptance: expect.objectContaining({ decision: 'approved_with_changes', note: 'Sửa màu' }) }) }))
})
it('sends same-decision replays to SQL without requiring remaining revisions', async () => {
  m.findByID.mockResolvedValue({ id: 'r1', order: 'o1', stage: 'client', status: 'changes_requested', version: 1 })
  await decideReviewRound({ code: 'AIS-1', roundId: 'r1', decision: 'changes_requested' })
  expect(m.rpc).toHaveBeenCalledTimes(1)
  await expect(decideReviewRound({ code: 'AIS-1', roundId: 'r1', decision: 'approved' })).rejects.toThrow('quyết định khác')
  expect(m.rpc).toHaveBeenCalledTimes(1)
})
it('does not bypass the SQL QC gate when opening a client round', async () => {
  staff()
  m.rpc.mockResolvedValue({ data: null, error: { message: 'QC chưa duyệt phiên bản này.' } })
  await expect(openReviewRound({ code: 'AIS-1', version: 1, stage: 'client' })).rejects.toThrow('QC chưa duyệt')
  expect(m.rpc).toHaveBeenCalledWith('workos_open_review_round', expect.objectContaining({ p_order: 'o1', p_actor: 's1', p_version: 1, p_stage: 'client', p_submit: false }))
})
it('denies customers opening rounds, changing due dates and granting free minor work', async () => {
  await expect(openReviewRound({ code: 'AIS-1', version: 1, stage: 'internal_qc' })).rejects.toThrow('không có quyền')
  await expect(setReviewDue({ code: 'AIS-1', roundId: 'r1', dueAt: null })).rejects.toThrow('không có quyền')
  await expect(acceptReviewMinorChanges({ code: 'AIS-1', roundId: 'r1' })).rejects.toThrow('không có quyền')
  expect(m.rpc).not.toHaveBeenCalled()
})
it('validates due dates and delegates to one staff transaction', async () => {
  staff()
  await expect(setReviewDue({ code: 'AIS-1', roundId: 'r1', dueAt: 'bad-date' })).rejects.toThrow()
  expect(m.rpc).not.toHaveBeenCalled()
  await setReviewDue({ code: 'AIS-1', roundId: 'r1', dueAt: '2026-12-05T19:00:00+07:00' })
  expect(m.rpc).toHaveBeenCalledWith('workos_set_review_due', { p_round: 'r1', p_actor: 's1', p_due: '2026-12-05T12:00:00.000Z' })
})
it('enforces revision limits before SQL and propagates transactional conflicts', async () => {
  m.find.mockImplementation(async ({ collection }: { collection: string }) => ({ docs: collection === 'orders' ? [{ id: 'o1', code: 'AIS-1', customer: 'c1', version: 1, status: 'active', jobState: 'client_review', includedRevisions: 1, usedRevisions: 1 }] : [] }))
  await expect(decideReviewRound({ code: 'AIS-1', roundId: 'r1', decision: 'changes_requested' })).rejects.toThrow('hết lượt sửa')
  expect(m.rpc).not.toHaveBeenCalled()
  m.rpc.mockResolvedValue({ data: null, error: { message: 'Vòng duyệt đã có quyết định khác.' } })
  await expect(decideReviewRound({ code: 'AIS-1', roundId: 'r1', decision: 'approved' })).rejects.toThrow('quyết định khác')
})
