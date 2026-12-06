import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { resolve } from 'node:path'
import { seedAcceptance } from './seed'

// Only the filesystem is replaced. Auth, collections, actions and RPC planners are real.
const disk = vi.hoisted(() => ({
  files: new Map<string, string | Uint8Array>(), time: 1, renames: 0, failRename: false,
}))
vi.mock('node:fs', () => {
  const api = {
    existsSync: (path: string) => disk.files.has(path),
    mkdirSync: vi.fn(),
    readFileSync: (path: string) => {
      const value = disk.files.get(path)
      if (value === undefined) throw new Error('Missing acceptance file')
      return value
    },
    writeFileSync: (path: string, value: string | Uint8Array) => { disk.files.set(path, value) },
    statSync: () => ({ mtimeMs: disk.time }),
    renameSync: (from: string, to: string) => {
      if (disk.failRename) throw new Error('Acceptance rename failure')
      const value = disk.files.get(from)
      if (value === undefined) throw new Error('Missing staged database')
      disk.files.set(to, value)
      disk.files.delete(from)
      disk.time++
      disk.renames++
    },
  }
  return { ...api, default: api }
})

type Row = { collection: string; id: string; data: Record<string, unknown> }
let fixture: Awaited<ReturnType<typeof seedAcceptance>>
let dbPath: string
const rows = (collection: string): Row[] => {
  const store = JSON.parse(String(disk.files.get(dbPath))) as { docs: Row[] }
  return store.docs.filter(row => row.collection === collection)
}
const orderRow = () => rows('orders')[0]
const snapshot = () => String(disk.files.get(dbPath))
const png = 'data:image/png;base64,AQID'
const upload = (code: string, kind: 'preview' | 'original', video = false) =>
  fixture.as('staff', () => fixture.actions.delivery.uploadOrderAsset({
    code, kind, label: video ? 'Video preview' : 'Image proof',
    ...(video ? { durationSec: 15 } : {}),
    upload: { name: video ? 'preview.mp4' : 'proof.png', type: video ? 'video/mp4' : 'image/png', dataUrl: video ? 'data:video/mp4;base64,AQID' : png },
  }))

beforeEach(async () => {
  vi.resetModules()
  vi.stubEnv('VITEST', '')
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')
  disk.files.clear()
  disk.time = 1
  disk.renames = 0
  disk.failRename = false
  // The backend's .data directory is private to this test and exists only in the mock.
  const root = resolve(process.cwd(), 'src/test/acceptance/.tmp')
  vi.spyOn(process, 'cwd').mockReturnValue(root)
  dbPath = resolve(root, '.data/workos-db.json')
  fixture = await seedAcceptance()
}, 30000)
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

async function createOrder() {
  const { actions: a, as, ids } = fixture
  const kit = await as('customer', () => a.brand.saveBrandKit({
    customer: ids.customer, name: 'Moc An acceptance', status: 'active', isDefault: true,
    colors: [{ name: 'Coffee', hex: '#664422', role: 'primary' }],
  }))
  await as('admin', () => a.brief.saveServiceBriefForm('logo', {
    version: 2,
    fields: [{ key: 'goal', label: 'Campaign goal', type: 'long_text', required: true }],
  }))
  expect(await as('customer', () => a.commerce.persistQuote({
    code: 'BG-ACCEPTANCE', serviceCode: 'logo', brand: kit.name, brandKit: kit.id,
    brief: '', briefAnswers: { goal: 'Launch a coffee brand' }, briefFormVersion: 2, options: [], rush: false,
  }))).toEqual({ ok: true })
  expect(rows('quotes')[0].data).toMatchObject({
    brandKit: kit.id, briefAnswers: { goal: 'Launch a coffee brand' }, briefFormVersion: 2,
    total: 990000, depositAmount: 495000,
  })
  const accepted = await as('customer', () => a.commerce.acceptManagedQuote('BG-ACCEPTANCE'))
  if (!accepted.ok || !accepted.paymentId) throw new Error('Expected a deposit intent')
  expect(orderRow().data).toMatchObject({ brandKit: kit.id, paid: 0, status: 'awaiting_deposit' })
  const replay = await as('customer', () => a.commerce.acceptManagedQuote('BG-ACCEPTANCE'))
  expect(replay).toEqual(accepted)
  expect(rows('orders')).toHaveLength(1)
  expect(rows('payments')).toHaveLength(1)
  // Internal seed credit settles the intent. No gateway or real funds are involved.
  expect(await as('customer', () => a.payment.payManagedDepositWithCredit(accepted.orderCode))).toMatchObject({ ok: true })
  expect(orderRow().data).toMatchObject({ paid: 495000, status: 'active' })
  return { code: accepted.orderCode, kit }
}

async function submit(code: string) {
  expect(await fixture.as('staff', () => fixture.actions.delivery.assignOrderReviewer({ code, reviewer: fixture.ids.staff }))).toEqual({ ok: true })
  const image = await upload(code, 'preview')
  const video = await upload(code, 'preview', true)
  expect(await fixture.as('staff', () => fixture.actions.delivery.submitOrderDraft(code))).toEqual({ ok: true })
  return { image, video }
}

async function releaseQC(code: string) {
  const { actions: a, as } = fixture
  expect(await as('staff', () => a.staff.updateManagedOrder(code, { type: 'approve' }))).toEqual({ ok: true })
  const rounds = await as('customer', () => a.reviewRounds.listReviewRounds(code))
  const client = rounds.find(r => r.version === orderRow().data.version && r.stage === 'client')
  if (!client) throw new Error('Expected current client round')
  return client
}

describe('cross-role acceptance on the local backend through the registry', () => {
  it('persists new-customer onboarding before creating the first package quote', async () => {
    const { actions: a, as, ids } = fixture
    expect(await as('customer', () => a.snapshot.getAppSnapshot())).toMatchObject({ user: { onboarded: false } })
    expect(await as('customer', () => a.appAuth.updateAppProfile({
      businessName: 'Moc An', contact: 'Alice', industry: 'Cà phê · F&B', phone: '0901234567', goal7Days: 'Prepare next week content',
    }))).toEqual({ ok: true })
    expect(await as('customer', () => a.snapshot.getAppSnapshot())).toMatchObject({ user: { onboarded: true }, customer: { industry: 'Cà phê · F&B' } })
    // Skipping onboarding persists independently for the other customer.
    expect(await as('other', () => a.appAuth.completeAppOnboarding())).toEqual({ ok: true })
    expect(await as('other', () => a.snapshot.getAppSnapshot())).toMatchObject({ user: { onboarded: true } })
    expect(await as('admin', () => a.appAuth.completeAppOnboarding())).toMatchObject({ ok: false })
    expect(await a.appAuth.completeAppOnboarding()).toMatchObject({ ok: false })
    expect(await as('admin', () => a.staff.initializeSmePackages())).toEqual({ ok: true })
    expect(await as('customer', () => a.commerce.persistQuote({
      code: 'BG-FIRST-PACKAGE', serviceCode: 'sme-weekly', brand: 'Moc An', brief: '', briefFormVersion: 1,
      briefAnswers: { goal: 'Prepare next week content', audience: 'Local coffee lovers', message: 'Introduce our new coffee' }, options: [], rush: false,
    }))).toEqual({ ok: true })
    expect(rows('quotes')[0].data).toMatchObject({ customer: ids.customer, packageSnapshot: { code: 'sme-weekly', price: 1490000, depositPct: 50 } })
    expect(await as('customer', () => a.snapshot.getAppSnapshot())).toMatchObject({ quotes: [{ code: 'BG-FIRST-PACKAGE', packageSnapshot: { code: 'sme-weekly' } }] })
  })

  it('selects a package, submits its brief and preserves quote terms in the order', async () => {
    const { actions: a, as } = fixture
    expect(await as('customer', () => a.staff.initializeSmePackages())).toMatchObject({ ok: false })
    expect(await as('admin', () => a.staff.initializeSmePackages())).toEqual({ ok: true })
    expect(await as('admin', () => a.staff.initializeSmePackages())).toEqual({ ok: true })
    expect(rows('services').filter(r => String(r.data.code).startsWith('sme-'))).toHaveLength(3)
    const pricing = { code: 'sme-weekly', basePrice: 2200000, includedRevisions: 4, rushSurcharge: 0, active: true, options: [] }
    expect(await as('customer', () => a.staff.updateManagedService(pricing))).toMatchObject({ ok: false })
    expect(await as('admin', () => a.staff.updateManagedService(pricing))).toEqual({ ok: true })
    const input = { total: 1, includedRevisions: 99, packageSnapshot: { price: 1 }, code: 'BG-PACKAGE', serviceCode: 'sme-weekly', brand: 'Moc An', brief: '', briefFormVersion: 1,
      briefAnswers: { goal: 'Prepare next week content', audience: 'Local coffee lovers', message: 'Introduce our new coffee' }, options: [], rush: false }
    expect(await as('customer', () => a.commerce.persistQuote(input))).toEqual({ ok: true })
    expect(rows('quotes')[0].data).toMatchObject({ total: 2200000, depositAmount: 1100000, includedRevisions: 4,
      packageSnapshot: { name: 'Lịch nội dung tuần', price: 2200000, includedRevisions: 4, slaDays: 4 }, briefFormVersion: 1 })
    // Changing the catalog must not change a previously issued quote or its eventual order.
    expect(await as('admin', () => a.staff.updateManagedService({ ...pricing, basePrice: 3300000, includedRevisions: 1 }))).toEqual({ ok: true })
    const accepted = await as('customer', () => a.commerce.acceptManagedQuote(input.code))
    expect(accepted.ok).toBe(true)
    expect(orderRow().data).toMatchObject({ total: 2200000, includedRevisions: 4,
      packageSnapshot: { price: 2200000, includedRevisions: 4, deliverables: ['Lịch đăng 7 ngày', '6 bài viết kèm 6 ảnh PNG', 'File nội dung chỉnh sửa được'] } })
    const view = await as('customer', () => a.snapshot.getAppSnapshot())
    expect(view).toMatchObject({ quotes: [{ packageSnapshot: { price: 2200000 }, price: { items: [{ unitPrice: 2200000, label: 'Lịch nội dung tuần', amount: 2200000, quantity: 1 }] } }],
      orders: [{ includedRevisions: 4, packageSnapshot: { price: 2200000 } }] })
    expect(await as('admin', () => a.staff.updateManagedService({ ...pricing, active: false }))).toEqual({ ok: true })
    expect(await as('customer', () => a.commerce.persistQuote({ ...input, code: 'BG-DISABLED' }))).toMatchObject({ ok: false })
    // Quote creation and order creation both enforce the switch.
    expect(await as('admin', () => a.staff.updateManagedService(pricing))).toEqual({ ok: true })
    expect(await as('customer', () => a.commerce.persistQuote({ ...input, code: 'BG-BEFORE-OFF' }))).toEqual({ ok: true })
    expect(await as('admin', () => a.staff.updateManagedService({ ...pricing, active: false }))).toEqual({ ok: true })
    expect(await as('customer', () => a.commerce.acceptManagedQuote('BG-BEFORE-OFF'))).toMatchObject({ ok: false })
    expect(rows('orders')).toHaveLength(1)
  })

  it('finishes brief, deposit, QC, image/video review, minor changes and paid original delivery', async () => {
    const { actions: a, as } = fixture
    const { code } = await createOrder()
    const { image, video } = await submit(code)
    expect((await as('customer', () => a.pendingWork.listPendingWork())).items).toEqual([])
    await expect(as('customer', () => a.delivery.getOrderAssetUrl({ code, asset: image.id }))).rejects.toThrow()
    const first = await releaseQC(code)
    expect((await as('customer', () => a.pendingWork.listPendingWork())).items).toEqual([
      expect.objectContaining({ id: `review:${first.id}`, kind: 'review', orderCode: code }),
    ])
    expect(await as('customer', () => a.delivery.getOrderAssetUrl({ code, asset: image.id }))).toHaveProperty('url')
    const review = {
      order: { code, serviceCode: 'logo', brand: 'Moc An acceptance', brief: 'Launch a coffee brand',
        total: 990000, includedRevisions: 3, dueAt: String(orderRow().data.dueAt), version: 1 },
      annotations: [
        { id: 1, x: 25, y: 40, text: 'Move the logo', kind: 'pin' as const, assetLabel: 'Image proof' },
        { id: 2, x: 0, y: 0, text: 'Shorten this shot', kind: 'timecode' as const, assetId: video.id, timeSec: 3, endSec: 5 },
      ],
      capture: png,
    }
    expect(await as('customer', () => a.review.persistReviewBatch(review))).toEqual({ ok: true })
    expect(await as('customer', () => a.review.persistReviewBatch(review))).toEqual({ ok: true })
    expect(orderRow().data.usedRevisions).toBe(1)
    expect(rows('review-rounds').find(row => row.id === first.id)?.data).not.toHaveProperty('acceptance')
    expect(await as('customer', () => a.reviewRounds.listOrderAcceptances(code))).toEqual([])
    const customerSnapshot = await as('customer', () => a.snapshot.getAppSnapshot())
    expect(customerSnapshot).toMatchObject({
      authenticated: true, kind: 'customer',
      orders: [expect.objectContaining({ code, revisionsUsed: 1, revisions: expect.any(Array) })],
    })
    expect(rows('review-comments')).toHaveLength(2)
    expect(rows('review-comments').map(r => r.data)).toEqual(expect.arrayContaining([
      expect.objectContaining({ round: first.id, kind: 'pin', text: 'Move the logo', capture: expect.any(String) }),
      expect.objectContaining({ round: first.id, kind: 'timecode', timeSec: 3, endSec: 5, assetId: video.id }),
    ]))
    expect((await as('customer', () => a.pendingWork.listPendingWork())).items).toEqual([])
    await submit(code)
    expect(orderRow().data.version).toBe(2)
    const second = await releaseQC(code)
    const decision = { code, roundId: second.id, decision: 'approved_with_changes', note: 'Warm the background slightly' }
    const results = await Promise.all([1, 2].map(() => as('customer', () => a.reviewRounds.decideReviewRound(decision))))
    expect(results.every(result => result.status === 'approved_with_changes' && !('acceptanceHash' in result))).toBe(true)
    const acceptedRounds = rows('review-rounds').filter(row => typeof row.data.acceptanceHash === 'string')
    expect(acceptedRounds).toEqual([expect.objectContaining({ id: second.id, data: expect.objectContaining({
      acceptance: expect.objectContaining({ customer: expect.objectContaining({ name: 'Moc An' }), approver: { source: 'account' } }),
    }) })])
    const record = await as('customer', () => a.reviewRounds.getOrderAcceptance({ code, roundId: second.id }))
    expect(record.hash).toBe(acceptedRounds[0].data.acceptanceHash)
    expect(await a.reviewRounds.verifyOrderAcceptance(record.hash)).toEqual({ valid: true })
    const afterApproval = snapshot()
    await as('customer', () => a.reviewRounds.decideReviewRound(decision))
    expect(snapshot()).toBe(afterApproval)
    expect(rows('payments').filter(r => r.data.kind === 'final')).toHaveLength(1)
    expect(orderRow().data).toMatchObject({ usedRevisions: 1, status: 'awaiting_final' })
    await as('staff', () => a.reviewRounds.acceptReviewMinorChanges({ code, roundId: second.id }))
    const afterMinor = snapshot()
    await as('staff', () => a.reviewRounds.acceptReviewMinorChanges({ code, roundId: second.id }))
    expect(snapshot()).toBe(afterMinor)
    expect(rows('review-rounds').find(r => r.id === second.id)?.data.minorChangesStatus).toBe('accepted')
    const original = await upload(code, 'original')
    await expect(as('customer', () => a.delivery.getOrderAssetUrl({ code, asset: original.id }))).rejects.toThrow()
    expect((await as('customer', () => a.delivery.listOrderAssets(code))).some(r => r.id === original.id)).toBe(false)
    expect(await as('customer', () => a.payment.payManagedFinalWithCredit(code))).toMatchObject({ ok: true })
    expect(orderRow().data).toMatchObject({ status: 'completed', paid: 990000, usedRevisions: 1 })
    expect(await as('customer', () => a.delivery.getOrderAssetUrl({ code, asset: original.id }))).toHaveProperty('url')
    expect((await as('customer', () => a.delivery.listOrderAssets(code))).some(r => r.id === original.id)).toBe(true)
  })

  it('isolates customer B and restricts QC decisions without the approval permission', async () => {
    const { actions: a, as } = fixture
    const { code, kit } = await createOrder()
    await submit(code)
    const qc = (await as('staff', () => a.reviewRounds.listReviewRounds(code)))[0]
    await expect(as('restricted', () => a.reviewRounds.decideReviewRound({ code, roundId: qc.id, decision: 'approved' }))).rejects.toThrow()
    await expect(as('customer', () => a.reviewRounds.decideReviewRound({ code, roundId: qc.id, decision: 'approved' }))).rejects.toThrow()
    await expect(as('staff', () => a.reviewRounds.openReviewRound({ code, version: 1, stage: 'client' }))).rejects.toThrow('QC')
    await releaseQC(code)
    await expect(as('other', () => a.brand.getBrandKit(kit.id))).rejects.toThrow()
    expect(await as('other', () => a.brand.listBrandKits())).toEqual([])
    const otherSnapshot = await as('other', () => a.snapshot.getAppSnapshot())
    expect(otherSnapshot).toMatchObject({ authenticated: true, kind: 'customer', orders: [], quotes: [], payments: [] })
    await expect(as('other', () => a.reviewRounds.listReviewRounds(code))).rejects.toThrow()
    await expect(as('other', () => a.delivery.listOrderAssets(code))).rejects.toThrow()
    expect((await as('other', () => a.pendingWork.listPendingWork())).items).toEqual([])
    expect((await as('customer', () => a.pendingWork.listPendingWork())).items).toHaveLength(1)
  })

  it('replays unconditional approval without another intent, event or revision debit', async () => {
    const { actions: a, as } = fixture
    const { code } = await createOrder()
    await submit(code)
    await releaseQC(code)
    const approve = () => as('customer', () => a.payment.approveManagedDraft(code))
    const first = await approve()
    expect(first).toMatchObject({ ok: true, paymentId: expect.any(String) })
    const before = snapshot()
    expect(await approve()).toEqual(first)
    expect(snapshot()).toBe(before)
    expect(orderRow().data.usedRevisions).toBe(0)
    expect(rows('payments').filter(r => r.data.kind === 'final')).toHaveLength(1)
  })

  it('only projects brand guidance to a partner after assignment', async () => {
    const { actions: a, as, ids } = fixture
    const { code, kit } = await createOrder()
    const offer = await as('staff', () => a.modules.postPartnerOffer({
      orderCode: code, title: 'Coffee brand design', brief: 'Design a coffee brand logo',
      service: 'logo', budget: 200000, dueAt: new Date(Date.now() + 86400000).toISOString(),
    }))
    const before = await as('partner', () => a.modules.getModules())
    expect(before.offers.find(o => o.id === offer.id)).toBeDefined()
    expect(before.offers.find(o => o.id === offer.id)?.brand).toBeUndefined()
    await expect(as('partner', () => a.brand.getBrandKit(kit.id))).rejects.toThrow()
    await as('partner', () => a.modules.changePartnerOffer({ id: offer.id, action: 'bid', text: 'I can deliver the brand design', days: 2 }))
    await as('staff', () => a.modules.changePartnerOffer({ id: offer.id, action: 'assign', partner: ids.partner }))
    const after = await as('partner', () => a.modules.getModules())
    expect(after.offers.find(o => o.id === offer.id)?.brand).toMatchObject({ colors: [{ hex: '#664422', role: 'primary' }] })
    expect(after.offers.find(o => o.id === offer.id)?.brand).not.toHaveProperty('customer')
    await expect(as('partner', () => a.brand.getBrandKit(kit.id))).rejects.toThrow()
    expect((await as('partner', () => a.pendingWork.listPendingWork())).items).toEqual([])
  })

  it('rejects a stale expected round without partial writes and rejects old order versions', async () => {
    const { actions: a, as, db, ids } = fixture
    const { code } = await createOrder()
    await submit(code)
    const round = await releaseQC(code)
    // Capture the full persisted document, as the action does before the atomic RPC.
    const previous = rows('review-rounds').find(r => r.id === round.id)!
    const expected = { ...previous.data, id: previous.id }
    await as('staff', () => a.reviewRounds.setReviewDue({ code, roundId: round.id, dueAt: new Date(Date.now() + 86400000).toISOString() }))
    const before = snapshot()
    const renames = disk.renames
    const result = await db.rpc('workos_decide_review_round', {
      p_round: round.id, p_expected: expected, p_actor: ids.customer,
      p_decision: 'approved_with_changes', p_note: 'Must not be written',
    })
    expect(result.error?.message).toContain('vừa thay đổi')
    expect(snapshot()).toBe(before)
    expect(disk.renames).toBe(renames)
    expect(await as('customer', () => a.reviewRounds.listReviewRounds(code))).toEqual([
      expect.objectContaining({ status: 'pending' }),
    ])
    await expect(as('staff', () => a.reviewRounds.openReviewRound({ code, version: 2, stage: 'client' }))).rejects.toThrow()
    expect(snapshot()).toBe(before)
  })

  it('preserves the live cache and disk on rename failure and retries exactly once', async () => {
    const { actions: a, as } = fixture
    const { code } = await createOrder()
    await submit(code)
    const round = await releaseQC(code)
    const before = snapshot()
    const liveBefore = await fixture.db.from('app_docs').select('*')
    const renames = disk.renames
    const decide = () => as('customer', () => a.reviewRounds.decideReviewRound({
      code, roundId: round.id, decision: 'approved_with_changes', note: 'Small color adjustment',
    }))
    disk.failRename = true
    await expect(decide()).rejects.toThrow('Acceptance rename failure')
    expect(snapshot()).toBe(before)
    expect(disk.renames).toBe(renames)
    expect((await fixture.db.from('app_docs').select('*')).data).toEqual(liveBefore.data)
    // Same mtime forces this read to use the existing live cache.
    expect(await as('customer', () => a.reviewRounds.listReviewRounds(code))).toEqual([
      expect.objectContaining({ status: 'pending' }),
    ])
    expect(rows('review-comments')).toHaveLength(0)
    expect(await as('customer', () => a.reviewRounds.listOrderAcceptances(code))).toEqual([])
    expect(rows('payments').filter(r => r.data.kind === 'final')).toHaveLength(0)
    disk.failRename = false
    await decide()
    const published = snapshot()
    await decide()
    expect(snapshot()).toBe(published)
    expect(disk.renames).toBe(renames + 1)
    expect(await as('customer', () => a.reviewRounds.listOrderAcceptances(code))).toEqual([expect.objectContaining({ roundId: round.id })])
    expect(rows('review-comments')).toHaveLength(1)
    expect(rows('payments').filter(r => r.data.kind === 'final')).toHaveLength(1)
  })
})
