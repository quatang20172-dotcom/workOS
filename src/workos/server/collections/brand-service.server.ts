import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import { brandKitInput, formatBrandDigest, partnerBrandView, type BrandKit } from '@/workos/lib/brand-kit'
import { APIError } from '../payload-lite'

export async function brandActor(customer?: string, write = false) {
  const user = await appAuth.currentUser()
  if (!user || user.active === false || user.collection !== 'users') throw new APIError('Vui lòng đăng nhập.', 401)
  const permission = write ? 'work.manage' : 'work.read'
  if (hasStaffPermission(user, permission)) return { user, customer }
  if (user.role !== 'customer' || (customer && customer !== user.id)) throw new APIError('Bạn không có quyền truy cập thương hiệu.', 403)
  const payload = await getPayloadClient()
  for (const collection of ['partner-memberships', 'shop-memberships']) {
    const memberships = await payload.find({ collection, where: { userId: { equals: user.id }, active: { equals: true } }, overrideAccess: true, depth: 0, limit: 1 })
    if (memberships.docs.length) throw new APIError('Dùng tài khoản khách hàng để quản lý thương hiệu.', 403)
  }
  return { user, customer: user.id as string }
}

export async function customerKits(customer: string): Promise<BrandKit[]> {
  const payload = await getPayloadClient()
  const result = await payload.find({ collection: 'brand-kits', where: { customer: { equals: customer }, archived: { not_equals: true } }, sort: 'createdAt,id', limit: 0, depth: 0, overrideAccess: true })
  const kits = result.docs as BrandKit[]
  const pointers = await payload.find({ collection: 'brand-defaults', where: { id: { equals: customer } }, limit: 1, depth: 0, overrideAccess: true })
  const preferred = pointers.docs[0]?.kit as string | undefined
  const selected = kits.find(k => k.id === preferred && k.status === 'active') ?? kits.find(k => k.status === 'active')
  return kits.map(k => ({ ...k, isDefault: k.id === selected?.id }))
}

export async function authorizedKit(id: string, write = false) {
  const { user } = await brandActor(undefined, write)
  const payload = await getPayloadClient()
  // Access filtering happens before any private assets are signed.
  const kit = await payload.findByID({ collection: 'brand-kits', id, user, overrideAccess: false, depth: 0 }) as BrandKit
  await brandActor(kit.customer, write)
  if (kit.archived) throw new APIError('Thương hiệu đã được lưu trữ.', 404)
  return { kit, user, payload }
}

export async function validateBrandAssets(kit: BrandKit) {
  const payload = await getPayloadClient()
  const ids = [...kit.logos.map(l => l.media), ...kit.references.flatMap(r => r.media ? [r.media] : [])]
  for (const id of new Set(ids)) {
    const asset = await payload.findByID({ collection: 'brand-media', id, depth: 0, overrideAccess: true }) as { customer: string }
    if (asset.customer !== kit.customer) throw new APIError('Tệp không thuộc thương hiệu của khách hàng này.', 403)
  }
}

export async function digestForKit(kit: BrandKit, signed = true, full = false) {
  const parsed = brandKitInput.parse(Object.fromEntries(Object.keys(brandKitInput.shape).map(key => [key, kit[key as keyof BrandKit]])))
  const urls: string[] = []
  if (signed) {
    const payload = await getPayloadClient()
    for (const logo of kit.logos.slice(0, 1)) {
      const asset = await payload.findByID({ collection: 'brand-media', id: logo.media, overrideAccess: true, depth: 0 }) as { customer: string; storagePath?: string }
      if (asset.customer === kit.customer && asset.storagePath) urls.push(await payload.signedUrl(asset.storagePath, 300))
    }
  }
  return formatBrandDigest(parsed, urls, full ? 40000 : 1500)
}

export async function quoteBrand(customer: string, requested?: string | null) {
  const kits = await customerKits(customer)
  const kit = requested ? kits.find(k => k.id === requested && k.status === 'active') : kits.find(k => k.isDefault)
  if (requested && !kit) throw new APIError('Thương hiệu không thuộc khách hàng hoặc chưa hoạt động.', 400)
  return kit
}

export async function partnerSnapshotView(kit: BrandKit) {
  const payload = await getPayloadClient()
  const logos: { variant: BrandKit['logos'][number]['variant']; onDark: boolean; url: string }[] = []
  for (const logo of kit.logos) {
    const asset = await payload.findByID({ collection: 'brand-media', id: logo.media, overrideAccess: true, depth: 0 }) as { customer: string; storagePath?: string }
    if (asset.customer === kit.customer && asset.storagePath) logos.push({ variant: logo.variant, onDark: logo.onDark, url: await payload.signedUrl(asset.storagePath, 300) })
  }
  return partnerBrandView(kit, logos)
}
