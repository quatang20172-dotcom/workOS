import { beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findByID: vi.fn(), create: vi.fn(), update: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
import { listKnowledgeSources, reviewKnowledgeSource, saveKnowledgeSource, testKnowledgeSource } from './knowledge'
import type { KnowledgeSource } from '@/workos/lib/knowledge'
let docs: KnowledgeSource[]
beforeEach(() => {
  vi.resetAllMocks(); docs = []
  m.currentUser.mockResolvedValue({ id: 'a', role: 'customer', collection: 'users', active: true })
  m.find.mockImplementation(async ({ collection }) => ({ docs: collection === 'knowledge-sources' ? structuredClone(docs) : [] }))
  m.findByID.mockImplementation(async ({ id, collection }) => ({ id, role: 'customer', ...(collection === 'brand-kits' ? { customer: 'b' } : {}) }))
  m.create.mockImplementation(async ({ data }) => { docs.push(structuredClone(data)); return data })
  m.update.mockImplementation(async ({ id, data }) => { const doc = docs.find(s => s.id === id)!; Object.assign(doc, data); return structuredClone(doc) })
})
const input = { scope: 'customer', ownerId: 'a', kind: 'text', title: 'Giá', body: 'Cà phê giá 30000 đồng' }
it('forces customer proposals and denies foreign owners and approval', async () => {
  const own = await saveKnowledgeSource({ ...input, status: 'approved', approvedBy: 'a' })
  expect(own.status).toBe('proposed'); expect(own.approvedBy).toBeUndefined()
  await expect(saveKnowledgeSource({ ...input, ownerId: 'b' })).rejects.toThrow()
  await expect(saveKnowledgeSource({ ...input, scope: 'brand', ownerId: 'foreign' })).rejects.toThrow()
  await expect(reviewKnowledgeSource({ id: own.id, status: 'approved' })).rejects.toThrow()
  docs.push({ ...own, id: 'foreign', customerId: 'b' })
  expect((await listKnowledgeSources()).sources.map(s => s.id)).toEqual([own.id])
})
it('requires a retrieval test to approve and keeps revision text immutable', async () => {
  const first = await saveKnowledgeSource(input)
  m.currentUser.mockResolvedValue({ id: 'admin', role: 'admin', collection: 'users', active: true })
  await expect(reviewKnowledgeSource({ id: first.id, status: 'approved' })).rejects.toThrow('Thử câu hỏi')
  expect((await testKnowledgeSource({ id: first.id, question: 'cà phê' })).matched).toBe(true)
  await reviewKnowledgeSource({ id: first.id, status: 'approved' })
  const next = await saveKnowledgeSource({ ...input, previousId: first.id, body: 'Giá mới 40000' })
  expect(next).toMatchObject({ rootId: first.id, version: 2, status: 'proposed' })
  expect(docs[0].body).toBe(input.body)
})
it('rejects inactive users, memberships and binary PDFs', async () => {
  await expect(saveKnowledgeSource({ ...input, kind: 'file', fileName: 'a.pdf' })).rejects.toThrow('PDF')
  m.find.mockResolvedValue({ docs: [{ userId: 'a', active: true }] })
  await expect(listKnowledgeSources()).rejects.toThrow('tài khoản khách hàng')
  m.currentUser.mockResolvedValue({ id: 'a', collection: 'users', role: 'customer', active: false })
  await expect(listKnowledgeSources()).rejects.toThrow('đăng nhập')
})
