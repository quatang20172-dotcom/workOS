import { beforeEach, expect, it, vi } from 'vitest'
import { defaultBriefForm } from '@/workos/lib/brief-templates'
import type { Req } from '../payload-lite'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findByID: vi.fn(), update: vi.fn(), create: vi.fn(), signedUrl: vi.fn(), quoteBrand: vi.fn(), brandActor: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
vi.mock('../collections/brand-service.server', () => ({ quoteBrand: m.quoteBrand, brandActor: m.brandActor }))
import { prepareBrief, executionBrief } from '../collections/brief-service.server'
import { saveServiceBriefForm, uploadBriefMedia, getBriefMediaUrl } from './brief'
import { Services } from '../collections/Services'
import { Orders } from '../collections/Orders'
import { Quotes } from '../collections/Quotes'

const answers = { goal: 'New video', audience: 'Local customers', source: 'own', footage: 'asset', message: 'Visit us' }
beforeEach(() => {
  vi.resetAllMocks()
  m.currentUser.mockResolvedValue({ id: 'admin', role: 'admin', collection: 'users', active: true })
  m.find.mockResolvedValue({ docs: [{ id: 'service', code: 'video' }] })
  m.findByID.mockResolvedValue({ customer: 'customer', mimeType: 'video/mp4', storagePath: 'private/path' })
  m.quoteBrand.mockResolvedValue({ id: 'kit' })
  m.signedUrl.mockResolvedValue('https://example.com/signed')
})
it('rejects missing answers, required visible fields and stale versions on the server', async () => {
  await expect(prepareBrief({ code: 'video' }, 'customer', undefined, 1)).rejects.toThrow('form brief')
  await expect(prepareBrief({ code: 'video' }, 'customer', { ...answers, footage: undefined }, 1)).rejects.toThrow('footage')
  await expect(prepareBrief({ code: 'video' }, 'customer', answers, 2)).rejects.toThrow('thay đổi')
})
it('removes hidden payloads and validates private asset ownership and MIME', async () => {
  const hidden = await prepareBrief({ code: 'video' }, 'customer', { ...answers, source: 'studio', footage: 'foreign', unknown: 'drop' }, 1)
  expect(hidden?.briefAnswers).not.toHaveProperty('footage')
  expect(hidden?.briefAnswers).not.toHaveProperty('unknown')
  expect(m.findByID).not.toHaveBeenCalled()
  m.findByID.mockResolvedValueOnce({ customer: 'other', mimeType: 'video/mp4' })
  await expect(prepareBrief({ code: 'video' }, 'customer', answers, 1)).rejects.toThrow('không thuộc')
  m.findByID.mockResolvedValueOnce({ customer: 'customer', mimeType: 'application/pdf' })
  await expect(prepareBrief({ code: 'video' }, 'customer', answers, 1)).rejects.toThrow('định dạng')
})
it('selects the authorized kit and gives the agent structured answers with signed assets', async () => {
  const prepared = await prepareBrief({ code: 'video' }, 'customer', { ...answers, brand_kit: 'kit' }, 1)
  expect(prepared?.brandKit).toBe('kit')
  expect(prepared?.brief).toContain('Thông điệp và lời kêu gọi hành động: Visit us')
  const text = await executionBrief({ customer: 'customer', ...prepared! })
  expect(text).toContain('"footage":"asset"')
  expect(text).toContain('https://example.com/signed')
  expect(m.signedUrl).toHaveBeenCalledWith('private/path', 300)
  expect(await executionBrief({ customer: 'customer' })).toBe('')
})
it('requires services.manage before saving and blocks bad schema or stale versions in the collection', async () => {
  m.currentUser.mockResolvedValueOnce({ id: 'customer', role: 'customer', collection: 'users' })
  await expect(saveServiceBriefForm('video', defaultBriefForm('video'))).rejects.toThrow('không có quyền')
  const hook = Services.hooks!.beforeChange![0]
  const req = { context: {} } as Req
  expect(() => hook({ data: { briefForm: { version: 2, fields: [defaultBriefForm('video')!.fields[0], defaultBriefForm('video')!.fields[0]] } }, operation: 'update', originalDoc: { code: 'video' }, req })).toThrow()
  expect(() => hook({ data: { briefForm: defaultBriefForm('video') }, operation: 'update', originalDoc: { code: 'video' }, req })).toThrow('Phiên bản')
  await saveServiceBriefForm('video', { ...defaultBriefForm('video'), version: 2 })
  expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ overrideAccess: false, data: expect.objectContaining({ briefForm: expect.objectContaining({ version: 2 }) }) }))
})
it('blocks unsupported uploads and refuses signing a foreign asset', async () => {
  await expect(uploadBriefMedia({ customer: 'customer', dataUrl: 'data:text/html;base64,SGk=' })).rejects.toThrow('Chọn PNG')
  expect(m.create).not.toHaveBeenCalled()
  m.find.mockResolvedValue({ docs: [{ id: 'order', customer: 'customer', briefAnswers: { footage: 'asset' } }] })
  m.findByID.mockResolvedValueOnce({ customer: 'other', storagePath: 'private/other' })
  await expect(getBriefMediaUrl('ORDER', 'asset')).rejects.toThrow('Không tìm thấy')
  expect(m.signedUrl).not.toHaveBeenCalled()
})
it('keeps immutable structured order answers on updates', async () => {
  const originalDoc = { briefAnswers: answers, briefFormVersion: 1, briefFormSnapshot: defaultBriefForm('video'), deliveredAt: '2026-12-04' }
  const result = await Orders.hooks!.beforeChange![0]({ data: { briefAnswers: { forged: 'yes' } }, originalDoc, operation: 'update', req: { context: {}, user: { role: 'admin' } } as Req })
  expect(result.briefAnswers).toEqual(answers)
})

it('enforces required answers through the quote collection hook, not only the client validator', async () => {
  m.findByID.mockResolvedValueOnce({ id: 'service', code: 'video' })
  const req = { context: {}, user: { id: 'admin', collection: 'users', role: 'admin' }, payload: m } as unknown as Req
  await expect(Quotes.hooks!.beforeChange![0]({ data: { service: 'service', customer: 'customer', brief: 'Forged plain text' }, operation: 'create', req })).rejects.toThrow('form brief')
})
it('keeps legacy expired quotes readable when requoting from the authorized original', async () => {
  m.findByID.mockResolvedValueOnce({ id: 'service', code: 'video' }).mockResolvedValueOnce({ id: 'old', customer: 'customer', status: 'expired', brief: 'Legacy brief' })
  const req = { context: { trustedRequoteFrom: 'old' }, user: { id: 'admin', collection: 'users', role: 'admin' }, payload: m } as unknown as Req
  const next = await Quotes.hooks!.beforeChange![0]({ data: { service: 'service', customer: 'customer' }, operation: 'create', req })
  expect(next.brief).toBe('Legacy brief')
  expect(next.briefAnswers).toBeNull()
})
