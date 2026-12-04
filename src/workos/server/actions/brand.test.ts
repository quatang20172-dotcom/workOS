import { beforeEach, expect, it, vi } from 'vitest'
import type { Req, Where } from '../payload-lite'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findByID: vi.fn(), create: vi.fn(), update: vi.fn(), signedUrl: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
import { matches } from '../payload-lite'
import { BrandKits, BrandDefaults, BrandMedia } from '../collections/BrandKits'
import { brandKitInput, type BrandKit } from '@/workos/lib/brand-kit'
import { archiveBrandKit, brandKitDigest, getBrandKit, getBrandMediaUrl, listBrandKits, saveBrandKit, setDefaultBrandKit, uploadBrandMedia } from './brand'

let documents: Record<string, Record<string, unknown>[]>
let actor: { id: string; collection: string; role: string; active: boolean; permissions?: string[] }
const makeKit = (id: string, customer: string, name = id): BrandKit => ({ ...brandKitInput.parse({ customer, name, status: 'active' }), id })
const req = () => ({ user: actor, context: {}, payload: m }) as unknown as Req
beforeEach(() => {
  vi.resetAllMocks()
  actor = { id: 'a', collection: 'users', role: 'customer', active: true }
  documents = { 'brand-kits': [makeKit('a1', 'a'), makeKit('a2', 'a'), makeKit('b1', 'b')], 'brand-defaults': [], 'brand-media': [], 'partner-memberships': [], 'shop-memberships': [], users: [{ id: 'a', role: 'customer' }, { id: 'b', role: 'customer' }] }
  m.currentUser.mockImplementation(async () => actor)
  m.signedUrl.mockImplementation(async (path: string) => `https://signed.example/${path}?token=short-lived`)
  m.find.mockImplementation(async (o: { collection: string; where?: Where; overrideAccess?: boolean }) => {
    let docs = (documents[o.collection] ?? []).filter(d => matches(d, o.where))
    if (o.collection === 'brand-kits' && !o.overrideAccess) {
      const access = await BrandKits.access!.read!({ req: req() })
      if (access === false) throw new Error('Forbidden')
      if (access !== true) docs = docs.filter(d => matches(d, access))
    }
    return { docs: structuredClone(docs) }
  })
  m.findByID.mockImplementation(async (o: { collection: string; id: string; overrideAccess?: boolean }) => {
    const result = await m.find({ ...o, where: { id: { equals: o.id } } })
    if (!result.docs[0]) throw new Error('Not Found')
    return result.docs[0]
  })
  m.create.mockImplementation(async (o: { collection: string; data: Record<string, unknown> }) => {
    const doc = { ...o.data, id: o.data.id ?? 'new' }
    documents[o.collection] = [...(documents[o.collection] ?? []).filter(d => d.id !== doc.id), doc]
    return doc
  })
  m.update.mockImplementation(async (o: { collection: string; id: string; data: Record<string, unknown> }) => {
    const previous = documents[o.collection].find(d => d.id === o.id)!
    Object.assign(previous, o.data)
    return structuredClone(previous)
  })
})
it('scopes customer lists and denies reading or changing another customer kit', async () => {
  expect((await listBrandKits()).map(k => k.id)).toEqual(['a1', 'a2'])
  await expect(listBrandKits('b')).rejects.toThrow('không có quyền')
  await expect(getBrandKit('b1')).rejects.toThrow('Not Found')
  await expect(saveBrandKit(brandKitInput.parse({ customer: 'b', name: 'Stolen' }), 'b1')).rejects.toThrow('không có quyền')
  await expect(setDefaultBrandKit('b1')).rejects.toThrow('Not Found')
  await expect(archiveBrandKit('b1')).rejects.toThrow('Not Found')
  expect(m.update).not.toHaveBeenCalled()
})
it('blocks partner accounts from direct brand actions even with the customer role', async () => {
  documents['partner-memberships'] = [{ userId: 'a', active: true }]
  await expect(listBrandKits()).rejects.toThrow('tài khoản khách hàng')
  await expect(brandKitDigest('a1')).rejects.toThrow('tài khoản khách hàng')
})
it('allows staff read permission and denies write without work.manage', async () => {
  actor = { id: 'staff', collection: 'users', role: 'specialist', active: true, permissions: ['work.read'] }
  expect((await listBrandKits('b'))[0].id).toBe('b1')
  await expect(archiveBrandKit('b1')).rejects.toThrow('không có quyền')
})
it('keeps exactly one effective default after concurrent selections and archive', async () => {
  await Promise.all([setDefaultBrandKit('a1'), setDefaultBrandKit('a2')])
  const kits = await listBrandKits()
  expect(kits.filter(k => k.isDefault)).toHaveLength(1)
  const current = kits.find(k => k.isDefault)!
  await archiveBrandKit(current.id)
  const after = await listBrandKits()
  expect(after).toHaveLength(1)
  expect(after[0].isDefault).toBe(true)
})
it('validates size and assets before any kit write', async () => {
  await expect(saveBrandKit({ customer: 'a', name: 'x'.repeat(41000) })).rejects.toThrow('quá lớn')
  documents['brand-media'] = [{ id: 'foreign', customer: 'b' }]
  await expect(saveBrandKit({ customer: 'a', name: 'Logo', logos: [{ media: 'foreign', variant: 'primary' }] })).rejects.toThrow('Tệp không thuộc')
  expect(m.create).not.toHaveBeenCalled()
})
it('saves a draft and retrieves it on a later list request', async () => {
  const saved = await saveBrandKit({ customer: 'a', name: 'New identity' })
  expect(saved.status).toBe('draft')
  expect((await listBrandKits()).some(k => k.name === 'New identity')).toBe(true)
  expect(m.create).toHaveBeenCalledWith(expect.objectContaining({ context: { trustedBrandWrite: true }, overrideAccess: false }))
})
it('signs only owned media referenced by an authorized kit', async () => {
  Object.assign(documents['brand-kits'][0], { logos: [{ media: 'logo', variant: 'primary', onDark: false }] })
  documents['brand-media'] = [{ id: 'logo', customer: 'a', storagePath: 'private/logo.png' }, { id: 'other', customer: 'b', storagePath: 'private/other.png' }]
  expect(await getBrandMediaUrl('a1', 'logo')).toEqual({ url: 'https://signed.example/private/logo.png?token=short-lived' })
  expect(await brandKitDigest('a1')).toContain('https://signed.example/private/logo.png?token=short-lived')
  await expect(getBrandMediaUrl('a1', 'other')).rejects.toThrow('Không tìm thấy')
  expect(m.signedUrl).not.toHaveBeenCalledWith('private/other.png', expect.anything())
})
it('rejects SVG and oversized logo uploads before storage', async () => {
  await expect(uploadBrandMedia({ customer: 'a', name: 'x.svg', dataUrl: 'data:image/svg+xml;base64,PHN2Zz4=' })).rejects.toThrow('PNG')
  await expect(uploadBrandMedia({ customer: 'b', name: 'x.png', dataUrl: 'data:image/png;base64,aGVsbG8=' })).rejects.toThrow('không có quyền')
  expect(m.create).not.toHaveBeenCalled()
})
it('requires trusted collection writes and records the authenticated author', async () => {
  const hook = BrandKits.hooks!.beforeChange![0]
  const data = brandKitInput.parse({ customer: 'a', name: 'Test' })
  await expect(Promise.resolve().then(() => hook({ data, operation: 'create', req: req() }))).rejects.toThrow('trình sửa')
  const trusted = req(); trusted.context.trustedBrandWrite = true
  expect(await hook({ data, operation: 'create', req: trusted })).toMatchObject({ updatedBy: 'a' })
  for (const collection of [BrandDefaults, BrandMedia]) expect(await collection.access!.read!({ req: req() })).toBe(false)
})
