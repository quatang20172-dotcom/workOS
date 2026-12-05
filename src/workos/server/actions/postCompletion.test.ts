import { beforeEach, describe, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findByID: vi.fn(), update: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
import { getFeedbackReport, getPostCompletion, listDeliveryLibrary, resolveOrderFeedback, saveOrderFeedback } from './postCompletion'
import { listPendingWork } from './pendingWork'
import { Orders } from '../collections/Orders'
import type { Hook } from '../payload-lite'

const customer = { id: 'c1', collection: 'users', role: 'customer', active: true }
let orders: Record<string, any>[]
let assets: Record<string, any>[]
const services = [{ id: 's1', code: 'logo', name: 'Logo', active: true }, { id: 's2', code: 'sme-weekly', name: 'Live weekly', basePrice: 345, active: true }]
beforeEach(() => {
  vi.clearAllMocks()
  m.currentUser.mockResolvedValue(customer)
  orders = [{ id: 'o1', code: 'AIS-1', customer: 'c1', brand: 'Brand', brandKit: 'kit1', brief: 'Copied brief', briefAnswers: { goal: 'Grow' }, service: 's1', reviewer: 'r1', status: 'completed', jobState: 'accepted', total: 100, paid: 100, version: 2 }]
  assets = [{ id: 'a1', order: 'o1', kind: 'original', version: 2, label: 'Final', filename: 'final.zip' }]
  m.find.mockImplementation(async ({ collection }) => ({ docs: collection === 'orders' ? orders : collection === 'order-assets' ? assets : collection === 'services' ? services : [] }))
  m.findByID.mockImplementation(async ({ id }) => services.find(s => s.id === id))
  m.update.mockImplementation(async ({ data }) => ({ ...orders[0], ...data }))
})

describe('post-completion actions', () => {
  it('saves customer feedback through the trusted collection workflow', async () => {
    const input = { rating: 2, comment: ' Needs care ', portfolioConsent: false }
    expect(await saveOrderFeedback('AIS-1', input)).toEqual({ ...input, comment: 'Needs care' })
    expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ collection: 'orders', id: 'o1', user: customer, overrideAccess: false, context: { trustedOrderFeedback: true } }))
  })
  it('rejects unfinished, foreign, inactive, anonymous, and operator customer identities', async () => {
    orders[0].status = 'active'
    await expect(saveOrderFeedback('AIS-1', { rating: 5, comment: '', portfolioConsent: true })).rejects.toThrow('chưa hoàn tất')
    orders[0].status = 'completed'; orders[0].customer = 'c2'
    await expect(getPostCompletion('AIS-1')).rejects.toThrow('Không tìm thấy')
    m.currentUser.mockResolvedValue({ ...customer, active: false })
    await expect(listDeliveryLibrary()).rejects.toThrow()
    m.currentUser.mockResolvedValue(null)
    await expect(getPostCompletion('AIS-1')).rejects.toThrow()
    m.currentUser.mockResolvedValue(customer)
    m.find.mockResolvedValue({ docs: [{ userId: 'c1', active: true }] })
    await expect(getPostCompletion('AIS-1')).rejects.toThrow('khách hàng')
    expect(m.update).not.toHaveBeenCalled()
  })
  it('loads an editable copied brief and recommends only actual active packages', async () => {
    const result = await getPostCompletion('AIS-1')
    expect(result.draft).toEqual({ serviceCode: 'logo', brand: 'Brand', brandKit: 'kit1', brief: 'Copied brief', briefAnswers: { goal: 'Grow' } })
    expect(result.packages).toEqual([{ code: 'sme-weekly', name: 'Live weekly', price: 345 }])
    expect(m.update).not.toHaveBeenCalled()
  })
  it('filters library scope and approval even if the adapter returns unrelated rows', async () => {
    orders.push({ ...orders[0], id: 'foreign', customer: 'c2' }, { ...orders[0], id: 'pending', jobState: 'qc_review' })
    assets.push({ ...assets[0], id: 'preview', kind: 'preview' }, { ...assets[0], id: 'old', version: 1 }, { ...assets[0], id: 'foreign', order: 'foreign' })
    expect(await listDeliveryLibrary()).toEqual([{ brand: 'Brand', brandKey: 'kit1', code: 'AIS-1', id: 'a1', label: 'Final', filename: 'final.zip', version: 2 }])
  })
  it('projects low scores into pending work, hides them from customers and removes resolved feedback', async () => {
    orders[0].feedback = { rating: 3, comment: 'Private comment', portfolioConsent: false, submittedAt: '2026-12-05T00:00:00Z' }
    m.currentUser.mockResolvedValue({ id: 'admin', collection: 'users', role: 'admin', active: true })
    const result = await listPendingWork()
    expect(result.items).toContainEqual(expect.objectContaining({ id: 'feedback:o1', title: 'Đánh giá thấp cần xử lý', href: '#/admin/hop-thu/viec-cho' }))
    expect(JSON.stringify(result)).not.toContain('Private comment')
    orders[0].feedback.resolvedAt = '2026-12-05T01:00:00Z'
    expect((await listPendingWork()).items.some(i => i.id === 'feedback:o1')).toBe(false)
    delete orders[0].feedback.resolvedAt
    m.currentUser.mockResolvedValue(customer)
    expect((await listPendingWork()).items.some(i => i.id === 'feedback:o1')).toBe(false)
  })
  it('guards staff reporting and resolution, and reports real averages', async () => {
    await expect(getFeedbackReport()).rejects.toThrow('không có quyền')
    await expect(resolveOrderFeedback('AIS-1')).rejects.toThrow('không có quyền')
    m.currentUser.mockResolvedValue({ id: 'admin', role: 'admin', collection: 'users', active: true })
    orders[0].feedback = { rating: 2, comment: 'Fix', portfolioConsent: false, submittedAt: '2026-12-05T00:00:00Z' }
    expect((await getFeedbackReport()).services).toEqual([{ key: 's1', label: 'Logo', count: 1, average: 2 }])
    expect((await getFeedbackReport(Date.parse('2026-12-06T00:00:00Z'))).low).toEqual([])
    await resolveOrderFeedback('AIS-1')
    expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ context: { trustedFeedbackResolution: true }, overrideAccess: false }))
  })
})

describe('order feedback collection protection', () => {
  const hook = Orders.hooks!.beforeChange![0] as Hook
  const invoke = (data: Record<string, unknown>, originalDoc: Record<string, unknown>, user: unknown, context: Record<string, unknown> = {}) => hook({ data, originalDoc, operation: 'update', req: { user, context, payload: m } } as unknown as Parameters<Hook>[0])
  it('stamps feedback, ignores client resolution metadata and reopens edited low ratings', async () => {
    const result = await invoke({ feedback: { rating: 3, comment: ' Bad ', portfolioConsent: false, resolvedAt: 'spoof' } }, { ...orders[0], deliveredAt: 'already' }, customer, { trustedOrderFeedback: true })
    expect(result.feedback).toEqual({ rating: 3, comment: 'Bad', portfolioConsent: false, submittedAt: expect.any(String) })
  })
  it('preserves feedback for ordinary updates and denies nonowners or unfinished orders', async () => {
    const original = { ...orders[0], deliveredAt: 'already', feedback: { rating: 5 } }
    expect((await invoke({ feedback: { rating: 1 } }, original, customer)).feedback).toEqual({ rating: 5 })
    await expect(invoke({ feedback: {} }, { ...original, customer: 'other' }, customer, { trustedOrderFeedback: true })).rejects.toThrow()
    await expect(invoke({ feedback: {} }, { ...original, status: 'active' }, customer, { trustedOrderFeedback: true })).rejects.toThrow()
  })
  it('only lets staff with work.manage mark an existing rating handled', async () => {
    const original = { ...orders[0], deliveredAt: 'already', feedback: { rating: 2, comment: 'Fix', portfolioConsent: false } }
    expect((await invoke({}, original, customer, { trustedFeedbackResolution: true })).feedback).toEqual(original.feedback)
    const result = await invoke({}, original, { id: 'admin', collection: 'users', role: 'admin', active: true }, { trustedFeedbackResolution: true })
    expect(result.feedback).toEqual({ ...original.feedback, resolvedAt: expect.any(String), resolvedBy: 'admin' })
  })
})
