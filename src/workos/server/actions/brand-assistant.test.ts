import { beforeEach, expect, it, vi } from 'vitest'
import { brandKitInput } from '@/workos/lib/brand-kit'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findByID: vi.fn(), update: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
import { getOrderBrandAssistant, checkOrderBrandDraft, setOrderAiCostCap } from './brand'
import { Orders } from '../collections/Orders'
import { orderExecutionBrand, brandAgentInput } from '../collections/brand-execution.server'
import type { Req } from '../payload-lite'
const snapshot = () => ({ ...brandKitInput.parse({ customer: 'c', name: 'Frozen brand', voice: { tone: 'Chuyên nghiệp', avoidWords: [{ text: 'cheap' }] }, rules: [{ kind: 'do', text: 'Bắt buộc: Hotline' }] }), id: 'kit' })
beforeEach(() => {
  vi.resetAllMocks()
  m.currentUser.mockResolvedValue({ id: 'staff', collection: 'users', active: true, role: 'manager', permissions: ['work.read', 'work.manage'] })
  m.find.mockImplementation(async ({ collection }: { collection: string }) => ({ docs: collection === 'orders' ? [{ id: 'o', code: 'ORD' }] : [{ id: 'r', order: 'o', remoteCostUsd: .4 }, { id: 'foreign', order: 'other', remoteCostUsd: 100 }] }))
  m.findByID.mockResolvedValue({ id: 'o', code: 'ORD', aiCostCapUsd: 2, brandSnapshot: snapshot() })
  m.update.mockResolvedValue({ id: 'o' })
})
it('returns only a scoped brand summary and order cost ledger without reading current kits', async () => {
  const result = await getOrderBrandAssistant('ORD')
  expect(result).toMatchObject({ missing: false, ledger: { usedUsd: .4, capUsd: 2 } })
  expect(result.digest).toContain('Frozen brand')
  expect(m.find).toHaveBeenCalledWith(expect.objectContaining({ collection: 'orders', overrideAccess: false }))
  expect(m.find).toHaveBeenCalledWith(expect.objectContaining({ collection: 'agent-runs', limit: 0, where: { order: { equals: 'o' } } }))
  expect(result).not.toHaveProperty('brandSnapshot')
  expect(m.update).not.toHaveBeenCalled()
})
it('builds the execution prompt from the same frozen kit including late rules', async () => {
  const kit = snapshot(); kit.rules = Array.from({ length: 30 }, (_, i) => ({ kind: 'do', text: `Bắt buộc: ${i} ${'x'.repeat(100)}` }))
  m.findByID.mockResolvedValue({ brandSnapshot: kit })
  const prompt = brandAgentInput('Draft brief', await orderExecutionBrand('o'))
  expect(prompt).toContain('Thương hiệu:\nFrozen brand')
  expect(prompt).toContain('Bắt buộc: 29')
  expect(prompt).toContain('Draft brief')
})
it('checks drafts as advisory without writing order state and reports missing kits', async () => {
  const result = await checkOrderBrandDraft('ORD', 'CHEAP haha')
  expect(result.advisoryOnly).toBe(true)
  expect(result.issues.map(i => i.kind)).toEqual(expect.arrayContaining(['forbidden', 'required', 'tone']))
  m.findByID.mockResolvedValue({ id: 'o', brandDigest: 'Legacy text' })
  expect((await getOrderBrandAssistant('ORD')).missing).toBe(true)
  expect((await checkOrderBrandDraft('ORD', 'Draft')).issues[0].kind).toBe('missing')
  await expect(checkOrderBrandDraft('ORD', ' ')).rejects.toThrow()
  await expect(checkOrderBrandDraft('ORD', 'x'.repeat(30001))).rejects.toThrow()
  expect(m.update).not.toHaveBeenCalled()
})
it('denies customers, inactive users and unreadable orders before any privileged read', async () => {
  for (const user of [null, { id: 'c', collection: 'users', role: 'customer' }, { id: 's', collection: 'users', role: 'admin', active: false }]) {
    m.currentUser.mockResolvedValue(user)
    await expect(getOrderBrandAssistant('ORD')).rejects.toThrow()
    await expect(checkOrderBrandDraft('ORD', 'Draft')).rejects.toThrow()
    await expect(setOrderAiCostCap('ORD', 2)).rejects.toThrow()
  }
  expect(m.findByID).not.toHaveBeenCalled()
  m.currentUser.mockResolvedValue({ id: 's', collection: 'users', role: 'admin' })
  m.find.mockResolvedValue({ docs: [] })
  await expect(getOrderBrandAssistant('ORD')).rejects.toThrow('Không tìm thấy')
  expect(m.findByID).not.toHaveBeenCalled()
})
it('requires work.manage to save caps and validates caps at the action and collection boundary', async () => {
  await setOrderAiCostCap('ORD', 3)
  expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ collection: 'orders', id: 'o', data: { aiCostCapUsd: 3 }, overrideAccess: false }))
  await setOrderAiCostCap('ORD', null)
  await expect(setOrderAiCostCap('ORD', -1)).rejects.toThrow()
  m.currentUser.mockResolvedValue({ id: 's', collection: 'users', role: 'specialist', permissions: ['work.read'] })
  await expect(setOrderAiCostCap('ORD', 3)).rejects.toThrow('không có quyền')
  await expect(Orders.hooks!.beforeChange![0]({ data: { aiCostCapUsd: -1 }, operation: 'update', originalDoc: {}, req: { user: null } as unknown as Req })).rejects.toThrow()
})
