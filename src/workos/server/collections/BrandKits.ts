import { APIError, type CollectionConfig } from '../payload-lite'
import { ownerOrPermitted, customerOrPermitted } from '../appAccess'
import { brandKitInput } from '@/workos/lib/brand-kit'

export const BrandKits: CollectionConfig = {
  slug: 'brand-kits', versions: false,
  access: { read: ownerOrPermitted('work.read'), create: customerOrPermitted('work.manage'), update: ownerOrPermitted('work.manage'), delete: () => false },
  hooks: { beforeChange: [({ data, originalDoc, req }) => {
    if (!req.context.trustedBrandWrite) throw new APIError('Vui lòng dùng trình sửa thương hiệu.', 403)
    const merged = { ...originalDoc, ...data }
    const input = Object.fromEntries(Object.keys(brandKitInput.shape).map(key => [key, merged[key]]))
    const parsed = brandKitInput.parse(input)
    if (originalDoc && String(originalDoc.customer) !== parsed.customer) throw new APIError('Không thể đổi chủ thương hiệu.', 400)
    return { ...data, ...parsed, updatedBy: req.user.id }
  }] },
  fields: [
    { name: 'customer', type: 'relationship', relationTo: 'users', required: true, index: true },
    { name: 'name', type: 'text', required: true }, { name: 'isDefault', type: 'checkbox', defaultValue: false },
    { name: 'logos', type: 'array', fields: [{ name: 'media', type: 'upload', relationTo: 'brand-media' }, { name: 'variant', type: 'select', options: ['primary','secondary','icon','mono'] }, { name: 'onDark', type: 'checkbox' }] },
    { name: 'colors', type: 'array', fields: [{ name: 'name', type: 'text' }, { name: 'hex', type: 'text' }, { name: 'role', type: 'select', options: ['primary','secondary','accent','background','text'] }] },
    { name: 'fonts', type: 'array', fields: [{ name: 'family', type: 'text' }, { name: 'usage', type: 'select', options: ['heading','body'] }, { name: 'fallback', type: 'text' }] },
    { name: 'voice', type: 'group', fields: [{ name: 'tone', type: 'textarea' }, { name: 'audience', type: 'textarea' }, ...['doWords','avoidWords','samplePhrases'].map(name => ({ name, type: 'array', fields: [{ name: 'text', type: 'text' }] }))] },
    { name: 'rules', type: 'array', fields: [{ name: 'kind', type: 'select', options: ['do','dont'] }, { name: 'text', type: 'textarea' }] },
    { name: 'references', type: 'array', fields: [{ name: 'media', type: 'upload', relationTo: 'brand-media' }, { name: 'url', type: 'text' }, { name: 'note', type: 'text' }] },
    { name: 'industry', type: 'text' }, { name: 'market', type: 'text' }, { name: 'status', type: 'select', options: ['draft','active'] },
    { name: 'updatedBy', type: 'relationship', relationTo: 'users' }, { name: 'archived', type: 'checkbox', defaultValue: false },
  ],
}
// Dedicated actions authorize ownership before signing private uploads.
export const BrandMedia: CollectionConfig = {
  slug: 'brand-media', versions: false, upload: true,
  access: { read: () => false, create: () => false, update: () => false, delete: () => false },
  fields: [{ name: 'customer', type: 'relationship', relationTo: 'users', required: true }],
}
// One last-writer-wins pointer per customer avoids multi-document default toggles.
export const BrandDefaults: CollectionConfig = {
  slug: 'brand-defaults', versions: false,
  access: { read: () => false, create: () => false, update: () => false, delete: () => false },
  fields: [{ name: 'customer', type: 'relationship', relationTo: 'users' }, { name: 'kit', type: 'relationship', relationTo: 'brand-kits' }],
}
