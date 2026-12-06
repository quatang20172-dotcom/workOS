import { beforeEach, expect, it, vi } from 'vitest'
import type { Req, Where } from '../payload-lite'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findByID: vi.fn(), create: vi.fn(), update: vi.fn(), findGlobal: vi.fn(), signedUrl: vi.fn(), rpc: vi.fn(), ai: vi.fn(), compare: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
vi.mock('../local-backend.server', () => ({ getBackendAdmin: async () => ({ rpc: m.rpc }) }))
vi.mock('../document-safety.server', () => ({ compareDocument: m.compare, claimPublicChat: vi.fn() }))
vi.mock('../ai/module-ai.server', () => ({ moduleAI: m.ai, workforceAI: m.ai, defaultStudioAi: () => 'lovable' }))
vi.mock('../ai/workforce-tools.server', () => ({ workforceTools: async () => ({ tools: {}, close: async () => undefined }) }))
import { matches } from '../payload-lite'
import { Quotes } from '../collections/Quotes'
import { Orders } from '../collections/Orders'
import { brandKitInput } from '@/workos/lib/brand-kit'
import { persistQuote, acceptManagedQuote, persistStaffQuote, rejectManagedQuote, requoteManagedQuote } from './commerce'
import { runAgent, getModules, postPartnerOffer } from './modules'
import { runWorkRequest } from './workforce'
import { brandAgentInput } from '../collections/brand-execution.server'

type Doc = Record<string, unknown> & { id: string }
let docs: Record<string, Doc[]>
let actor: { id: string; role: string; collection: string; active: boolean }
const context = (extra: Record<string, unknown> = {}) => ({ user: actor, payload: m, context: extra }) as unknown as Req
beforeEach(() => {
  vi.resetAllMocks()
  actor = { id: 'customer', role: 'customer', collection: 'users', active: true }
  docs = {
    'brand-kits': [{ ...brandKitInput.parse({ customer: 'customer', name: 'Original identity', status: 'active', colors: [{ name: 'Green', hex: '#123456', role: 'primary' }], voice: { avoidWords: [{ text: 'cheap' }] } }), id: 'kit' }],
    'brand-defaults': [{ id: 'customer', kit: 'kit' }],
    services: [{ id: 'service', code: 'post', name: 'Social', active: true, options: [], basePrice: 100000, slaDays: 2, includedRevisions: 2 }],
    'agent-configs': [{ id: 'lan', name: 'Lan', role: 'QC', enabled: true, runtime: 'rt', instructions: 'Review draft', skills: [] }],
    'runtime-configs': [{ id: 'rt', name: 'AI', kind: 'lovable', status: 'connected' }],
    'agent-runs': [], users: [{ id: 'customer', role: 'customer' }], conversations: [{ id: 'chat', customer: 'customer' }],
  }
  m.currentUser.mockImplementation(async () => actor)
  m.find.mockImplementation(async (o: { collection: string; where?: Where }) => ({ docs: structuredClone((docs[o.collection] ?? []).filter(d => matches(d, o.where))) }))
  m.findByID.mockImplementation(async (o: { collection: string; id: string }) => {
    const doc = docs[o.collection]?.find(d => d.id === o.id)
    if (!doc) throw new Error('Not Found')
    return structuredClone(doc)
  })
  m.findGlobal.mockResolvedValue({ smallOrder: 200000, depositPct: 50, quoteTtlH: 24, aiEnabled: true })
  m.create.mockImplementation(async (o: { collection: string; data: Record<string, unknown>; context?: Record<string, unknown> }) => {
    let data = structuredClone(o.data)
    const collection = o.collection === 'quotes' ? Quotes : o.collection === 'orders' ? Orders : undefined
    for (const hook of collection?.hooks?.beforeChange ?? []) data = await hook({ data, operation: 'create', req: context(o.context) })
    const doc = { ...data, id: String(data.id ?? `${o.collection}-${(docs[o.collection] ?? []).length}`) }
    docs[o.collection] = [...(docs[o.collection] ?? []), doc]
    return structuredClone(doc)
  })
  m.update.mockImplementation(async (o: { collection: string; id: string; data: Record<string, unknown> }) => {
    const doc = docs[o.collection].find(d => d.id === o.id)!
    Object.assign(doc, structuredClone(o.data)); return structuredClone(doc)
  })
  m.rpc.mockImplementation(async (_name: string, args: { p_run: Doc }) => { docs['agent-runs'].push(args.p_run); return { data: true } })
  m.ai.mockResolvedValue({ text: 'Màu: CHƯA KIỂM CHỨNG. Logo: CHƯA KIỂM CHỨNG. Từ cấm: ĐẠT.', runId: 'ai' })
})
const quoteInput = { code: 'BG-TEST', serviceCode: 'post', brand: 'Brand', brief: 'Create a social post', briefAnswers: { goal: 'Launch campaign', audience: 'Local customers', message: 'Opening soon' }, briefFormVersion: 1, options: [], rush: false }
it('defaults a quote, freezes the order snapshot and runs Lan with the original identity', async () => {
  expect(await persistQuote(quoteInput)).toEqual({ ok: true })
  expect(docs.quotes[0].brandKit).toBe('kit')
  const accepted = await acceptManagedQuote('BG-TEST')
  expect(accepted.ok).toBe(true)
  const order = docs.orders[0]
  expect(order.brandDigest).toContain('Original identity')
  docs['brand-kits'][0].name = 'Changed identity'
  actor = { id: 'admin', role: 'admin', collection: 'users', active: true }
  const run = await runAgent({ agent: 'lan', input: 'Check this draft', orderCode: order.code })
  expect(run.status).toBe('completed')
  expect(m.ai.mock.calls[0][0].prompt).toContain('Thương hiệu:\nOriginal identity')
  expect(m.ai.mock.calls[0][0].prompt).not.toContain('Changed identity')
  expect(m.ai.mock.calls[0][0].prompt).toContain('Checklist QC thương hiệu')
  expect(docs.orders[0].brandDigest).toBe(order.brandDigest)
  expect(docs.orders[0].events).toEqual(expect.arrayContaining([expect.objectContaining({ actor: 'qc', internal: true, text: expect.stringContaining('QC thương hiệu · Lan') })]))
})
it('keeps existing snapshots immutable through collection updates', async () => {
  const originalDoc = { id: 'o', brandKit: 'kit', brandDigest: 'Frozen', brandSnapshot: { name: 'Frozen' }, deliveredAt: '2026-12-01' }
  const result = await Orders.hooks!.beforeChange![0]({ data: { brandKit: 'other', brandDigest: 'Forged', brandSnapshot: null }, operation: 'update', originalDoc, req: context() })
  expect(result).toMatchObject({ brandKit: 'kit', brandDigest: 'Frozen', brandSnapshot: { name: 'Frozen' } })
})
it('does not accept another customer kit when creating a quote', async () => {
  await expect(persistQuote({ ...quoteInput, brandKit: 'foreign' })).rejects.toThrow('không thuộc khách hàng')
  expect(docs.quotes).toBeUndefined()
})
it('also defaults staff quotes and retains the selected kit on requote', async () => {
  actor = { id: 'admin', role: 'admin', collection: 'users', active: true }
  const created = await persistStaffQuote({ ...quoteInput, customerID: 'customer' })
  expect(created.ok).toBe(true)
  expect(docs.quotes[0].brandKit).toBe('kit')
  docs.quotes[0].status = 'expired'
  actor = { id: 'customer', role: 'customer', collection: 'users', active: true }
  const result = await requoteManagedQuote('BG-TEST')
  expect(result.ok).toBe(true)
  expect(docs.quotes[1].brandKit).toBe('kit')
})
it('adds customer default brand guidance before a workforce brief', async () => {
  actor = { id: 'admin', role: 'admin', collection: 'users', active: true }
  docs['work-requests'] = [{ id: 'task', customer: 'customer', conversation: 'chat', agent: 'lan', status: 'assigned', title: 'Task title', brief: 'Task brief', guidance: [], createdAt: '2026-12-04' }]
  await runWorkRequest('task')
  // Work requests run in the background; wait for the AI call to be issued.
  await vi.waitFor(() => expect(m.ai).toHaveBeenCalled())
  expect(m.ai.mock.calls[0][0].prompt).toContain('Thương hiệu:\nOriginal identity')
  expect(m.ai.mock.calls[0][0].prompt.indexOf('Thương hiệu:')).toBeLessThan(m.ai.mock.calls[0][0].prompt.indexOf('Task brief'))
})
it('links partner offers to readable orders and exposes guidance only after assignment', async () => {
  actor = { id: 'admin', role: 'admin', collection: 'users', active: true }
  docs.orders = [{ id: 'order', code: 'ORDER', brandSnapshot: { ...docs['brand-kits'][0], voice: { tone: 'Contact private@example.com 0901234567', avoidWords: [] } } }]
  await postPartnerOffer({ orderCode: 'ORDER', title: 'Design task', brief: 'Create a social post', service: 'post', budget: 100000, dueAt: '2099-12-05T00:00:00.000Z' })
  const offer = docs['partner-offers'][0]
  actor = { id: 'partner-user', role: 'customer', collection: 'users', active: true }
  docs['partner-memberships'] = [{ id: 'm', userId: actor.id, active: true }]
  docs['partner-profiles'] = [{ id: 'p', userId: actor.id, status: 'active', skills: ['post'] }]
  expect((await getModules()).offers[0].brand).toBeUndefined()
  offer.partner = 'p'; offer.status = 'assigned'
  const view = (await getModules()).offers[0].brand
  expect(view?.colors[0].hex).toBe('#123456')
  expect(JSON.stringify(view)).not.toContain('private@example.com')
  expect(JSON.stringify(view)).not.toContain('0901234567')
  expect(view).not.toHaveProperty('customer')
})
it('preserves plain inputs for legacy orders with no brand', () => {
  expect(brandAgentInput('Legacy brief')).toBe('Legacy brief')
})

it('does not create an order or reject a sent quote past its deadline and can requote it', async () => {
  await persistQuote(quoteInput)
  docs.quotes[0].expiresAt = new Date(Date.now() - 1000).toISOString()
  expect(await acceptManagedQuote(quoteInput.code)).toMatchObject({ ok: false })
  expect(docs.orders).toBeUndefined()
  expect(await rejectManagedQuote(quoteInput.code, 'No')).toMatchObject({ ok: false })
  expect(docs.quotes[0].status).toBe('sent')
  expect(await requoteManagedQuote(quoteInput.code)).toMatchObject({ ok: true })
  expect(docs.quotes[1]).toMatchObject({ status: 'sent', briefAnswers: docs.quotes[0].briefAnswers })
})
