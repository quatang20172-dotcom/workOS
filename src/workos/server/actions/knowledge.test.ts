import { beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findByID: vi.fn(), create: vi.fn(), update: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
import { importKnowledgeDocument, listKnowledgeSources, reviewKnowledgeSource, saveKnowledgeSource, testKnowledgeSource } from './knowledge'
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

const b64 = (text: string) => Buffer.from(text, 'utf8').toString('base64')
const upload = { scope: 'customer', ownerId: 'a', fileName: 'Bang-gia.md', dataBase64: b64('# Bảng giá\nLogo 2.000.000đ') }
it('imports a document as a proposed file version with file details', async () => {
  const r = await importKnowledgeDocument(upload)
  expect(r.status).toBe('created')
  expect(r.source).toMatchObject({ kind: 'file', status: 'proposed', version: 1, title: 'Bang-gia', fileName: 'Bang-gia.md', body: '# Bảng giá\nLogo 2.000.000đ', customerId: 'a' })
  expect(r.source.file).toMatchObject({ name: 'Bang-gia.md', format: 'text', size: 30, truncated: false, chars: 26 })
  expect(r.source.file!.sha256).toMatch(/^[0-9a-f]{64}$/)
  expect(r.source.chunks.length).toBe(1)
  expect(r.message).toContain('v1 chờ duyệt')
})
it('versions the same file name in the same scope and skips identical content', async () => {
  const first = (await importKnowledgeDocument(upload)).source
  const same = await importKnowledgeDocument({ ...upload, fileName: 'bang-gia.MD' })
  expect(same.status).toBe('unchanged'); expect(same.message).toContain('không thay đổi'); expect(same.source.id).toBe(first.id)
  expect(docs).toHaveLength(1)
  const next = await importKnowledgeDocument({ ...upload, dataBase64: b64('# Bảng giá\nLogo 2.500.000đ') })
  expect(next.source).toMatchObject({ status: 'proposed', version: 2, rootId: first.id, previousId: first.id })
  m.findByID.mockImplementation(async ({ id }) => ({ id, role: 'customer', customer: 'a' }))
  const brand = await importKnowledgeDocument({ ...upload, scope: 'brand', ownerId: 'kit1' })
  expect(brand.source).toMatchObject({ version: 1, rootId: brand.source.id })
  docs.find(d => d.id === next.source.id)!.status = 'rejected'
  expect((await importKnowledgeDocument({ ...upload, dataBase64: b64('# Bảng giá\nLogo 2.500.000đ') })).source.version).toBe(3)
})
it('rejects oversize, unsupported, unreadable and foreign uploads', async () => {
  await expect(importKnowledgeDocument({ ...upload, fileName: 'a.exe' })).rejects.toThrow('Chỉ nhận PDF')
  await expect(importKnowledgeDocument({ ...upload, dataBase64: 'A'.repeat(12_000_000) })).rejects.toThrow('8 MB')
  await expect(importKnowledgeDocument({ ...upload, fileName: 'a.pdf' })).rejects.toThrow('không phải PDF')
  await expect(importKnowledgeDocument({ ...upload, dataBase64: '!!!' })).rejects.toThrow('chọn lại tệp')
  await expect(importKnowledgeDocument({ ...upload, ownerId: 'b' })).rejects.toThrow()
  await expect(importKnowledgeDocument({ ...upload, scope: 'studio', ownerId: 'studio' })).rejects.toThrow('Khách chỉ được')
  expect(docs).toHaveLength(0)
})
