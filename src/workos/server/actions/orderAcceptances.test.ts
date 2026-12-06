import { beforeEach, expect, it, vi } from 'vitest'
import { acceptanceHash, type AcceptanceSnapshot } from '../collections/review-acceptance-policy'

const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findByID: vi.fn(), findGlobal: vi.fn(), rpc: vi.fn(), from: vi.fn(), local: true }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
vi.mock('../local-backend.server', () => ({ getBackendAdmin: async () => m, isLocalBackendMode: () => m.local }))
vi.mock('@tanstack/react-start/server', () => ({ getRequestIP: () => undefined }))

import { decideReviewRound, getOrderAcceptance, listOrderAcceptances, verifyOrderAcceptance } from './reviewRounds'

const order = { id: 'order-a', customer: 'customer-a', reviewer: 'staff-a', code: 'AIS-A', status: 'active', jobState: 'client_review', version: 1, includedRevisions: 2 }
const input = { code: order.code, roundId: 'round-a' }
const pending = { id: input.roundId, order: order.id, status: 'pending', stage: 'client', version: 1 }
const evidence: AcceptanceSnapshot = {
  schemaVersion: 2, nonce: 'd248825c-3057-42d6-b663-d8571ba38842', orderId: order.id, orderCode: order.code, roundId: pending.id, roundNumber: 1,
  customer: { name: 'Khách hàng A', brand: 'Nhãn riêng', accountId: order.customer }, studio: { name: 'AI Studio', taxId: null },
  approver: { source: 'review_link', nonce: 'private-link-nonce' }, decision: 'approved', approvedAt: '2026-12-06T12:00:00.000Z',
  timeZone: 'Asia/Ho_Chi_Minh', note: 'Ghi chú riêng tư', scope: 'Phạm vi riêng', deliverables: [], ipHash: 'a'.repeat(64),
}
const approved = { ...pending, status: 'approved', decidedBy: order.customer, acceptance: evidence, acceptanceHash: acceptanceHash(evidence) }
let round: Record<string, unknown>
let failDecision: boolean
let writes: number
const setIdentity = (id: string, role: string, permissions?: string[], active = true) => m.currentUser.mockResolvedValue({ id, role, collection: 'users', active, permissions })

beforeEach(() => {
  vi.resetAllMocks()
  m.local = true
  round = structuredClone(approved)
  writes = 0
  failDecision = false
  setIdentity(order.customer, 'customer')
  m.find.mockImplementation(async ({ collection }: { collection: string }) => ({ docs: collection === 'orders' ? [order] : collection === 'review-rounds' ? [round] : [] }))
  m.findByID.mockImplementation(async () => structuredClone(round))
  m.findGlobal.mockResolvedValue({ studioName: 'AI Studio' })
  m.from.mockImplementation(() => {
    const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data: { id: round.id, data: round }, error: null }) }
    return query
  })
  m.rpc.mockImplementation(async (name, args) => {
    if (name === 'workos_compare_document') {
      if (JSON.stringify(round) !== JSON.stringify(args.p_expected)) return { data: false, error: null }
      round = structuredClone(args.p_next)
      return { data: true, error: null }
    }
    if (round.status === args.p_decision) return { data: round, error: null }
    if (JSON.stringify(round) !== JSON.stringify(args.p_expected) || failDecision) return { error: { message: 'Dữ liệu vừa thay đổi.' } }
    if (round.acceptanceHash) expect(await verifyOrderAcceptance(round.acceptanceHash)).toEqual({ valid: false })
    writes++
    round = { ...round, status: args.p_decision, decidedBy: args.p_actor }
    return { data: round, error: null }
  })
})

it.each([true, false])('returns only a verdict, ignores staged/tampered evidence and rejects malformed hashes (local=%s)', async local => {
  m.local = local
  m.currentUser.mockResolvedValue(null)
  const hash = approved.acceptanceHash
  for (const malformed of [null, {}, '', hash.toUpperCase(), `${hash}\n`, hash.slice(1), 'z'.repeat(64)]) {
    expect(await verifyOrderAcceptance(malformed)).toEqual({ valid: false })
  }
  expect(m.find).not.toHaveBeenCalled()
  expect(m.from).not.toHaveBeenCalled()
  expect(await verifyOrderAcceptance(hash)).toEqual({ valid: true })
  expect(await verifyOrderAcceptance('e'.repeat(64))).toEqual({ valid: false })
  for (const patch of [{ status: 'pending' }, { status: 'changes_requested' }, { stage: 'internal_qc' }, { acceptance: { ...evidence, note: 'modified' } }]) {
    round = { ...approved, ...patch }
    expect(await verifyOrderAcceptance(hash)).toEqual({ valid: false })
  }
  expect(m.currentUser).not.toHaveBeenCalled()
})

it('scopes both list and print to the customer, assigned and permitted staff, and Studio admin', async () => {
  for (const [id, role, perms] of [
    [order.customer, 'customer', undefined], ['staff-a', 'specialist', ['work.read']], ['studio-owner', 'admin', []],
  ] as const) {
    setIdentity(id, role, perms ? [...perms] : undefined)
    expect(await listOrderAcceptances(order.code)).toEqual([{ roundId: pending.id, roundNumber: 1, approvedAt: evidence.approvedAt }])
    const document = await getOrderAcceptance(input)
    expect(document).toMatchObject({ hash: approved.acceptanceHash, snapshot: { approver: 'review_link', ipHash: evidence.ipHash } })
    expect(JSON.stringify(document)).not.toContain('private-link-nonce')
  }
  for (const [id, role, perms] of [
    ['customer-b', 'customer', undefined], ['staff-b', 'manager', ['orders.read']], ['staff-a', 'specialist', []],
  ] as const) {
    setIdentity(id, role, perms ? [...perms] : undefined)
    await expect(listOrderAcceptances(order.code)).rejects.toThrow()
    await expect(getOrderAcceptance(input)).rejects.toThrow()
  }
  setIdentity('staff-a', 'specialist', ['orders.read'])
  round = { ...approved, order: 'order-b' }
  expect(await listOrderAcceptances(order.code)).toEqual([])
  await expect(getOrderAcceptance(input)).rejects.toThrow()
  setIdentity('studio-owner', 'admin', [], false)
  await expect(getOrderAcceptance(input)).rejects.toThrow('đăng nhập')
})

it('keeps legacy hashes verifiable without returning raw legacy request metadata', async () => {
  const { ipHash, ...rest } = evidence
  const legacy = { ...rest, schemaVersion: 1 as const, ip: '192.0.2.123', userAgent: 'Private user agent' }
  const hash = acceptanceHash(legacy)
  round = { ...approved, acceptance: legacy, acceptanceHash: hash }
  expect(await verifyOrderAcceptance(hash)).toEqual({ valid: true })
  const document = await getOrderAcceptance(input)
  expect(document.snapshot.ipHash).toBeNull()
  expect(JSON.stringify(document)).not.toMatch(/192\.0\.2\.123|Private user agent|private-link-nonce/)
})

it('stages one production approval via CAS, hides it while pending and preserves the winning hash on replay', async () => {
  m.local = false
  round = structuredClone(pending)
  const decide = () => decideReviewRound({ ...input, decision: 'approved' })
  const results = await Promise.allSettled([decide(), decide()])
  expect(results.some(result => result.status === 'fulfilled')).toBe(true)
  const saved = structuredClone(round)
  expect(await decide()).not.toHaveProperty('acceptance')
  expect(writes).toBe(1)
  expect(round).toEqual(saved)
  expect(await verifyOrderAcceptance(saved.acceptanceHash)).toEqual({ valid: true })
  expect(m.rpc.mock.calls.filter(([name]) => name === 'workos_decide_review_round').every(([, args]) => !('p_acceptance' in args))).toBe(true)
})

it('cleans up its failed production staging and never finalizes evidence on request changes', async () => {
  m.local = false
  round = structuredClone(pending)
  failDecision = true
  await expect(decideReviewRound({ ...input, decision: 'approved' })).rejects.toThrow('vừa thay đổi')
  expect(round.status).toBe('pending')
  expect(round).not.toHaveProperty('acceptanceHash')
  failDecision = false
  round = { ...pending, acceptance: evidence, acceptanceHash: approved.acceptanceHash }
  await decideReviewRound({ ...input, decision: 'changes_requested' })
  expect(writes).toBe(1)
  expect(round).not.toHaveProperty('acceptance')
  expect(await verifyOrderAcceptance(approved.acceptanceHash)).toEqual({ valid: false })
})
