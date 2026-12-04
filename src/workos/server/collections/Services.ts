import type { CollectionConfig } from '@/workos/server/payload-lite'
import { serviceBriefForm } from '@/workos/lib/brief-templates'
import { briefFormSchema, briefFieldTypes } from '@/workos/lib/brief-form'
import { APIError } from '@/workos/server/payload-lite'
import { permitted } from '@/workos/server/appAccess'

export const Services: CollectionConfig = {
  slug: 'services',
  admin: {
    group: 'AI Studio',
    useAsTitle: 'name',
  },
  access: {
    create: permitted('services.manage'),
    delete: permitted('services.manage'),
    read: () => true,
    update: permitted('services.manage'),
  },
  hooks: { beforeChange: [({ data, originalDoc }) => {
    if (data.briefForm && Object.keys(data.briefForm).length === 0 && !originalDoc) delete data.briefForm
    if (data.briefForm !== undefined) {
      const parsed = briefFormSchema.safeParse(data.briefForm)
      if (!parsed.success) throw new APIError(parsed.error.issues.map(i => i.message).join(' '), 400)
      if (originalDoc && parsed.data.version <= (serviceBriefForm(originalDoc.code, originalDoc.briefForm)?.version ?? 0)) throw new APIError('Phiên bản form phải tăng sau mỗi lần lưu.', 400)
      data.briefForm = parsed.data
    }
    return data
  }] },
  fields: [
    { name: 'briefForm', type: 'group', fields: [
      { name: 'version', type: 'number' },
      { name: 'fields', type: 'array', fields: [
        { name: 'key', type: 'text' }, { name: 'label', type: 'text' }, { name: 'help', type: 'textarea' },
        { name: 'type', type: 'select', options: [...briefFieldTypes] }, { name: 'required', type: 'checkbox' },
        { name: 'options', type: 'array', fields: [{ name: 'label', type: 'text' }, { name: 'value', type: 'text' }] },
        { name: 'min', type: 'number' }, { name: 'max', type: 'number' }, { name: 'accept', type: 'text' },
        { name: 'showIf', type: 'group', fields: [{ name: 'field', type: 'text' }, { name: 'operator', type: 'select', options: ['equals', 'not_equals', 'includes'] }, { name: 'value', type: 'json' }] },
      ] },
    ] },
    { name: 'code', type: 'text', required: true, unique: true, index: true },
    { name: 'name', type: 'text', required: true },
    { name: 'shortName', type: 'text', required: true },
    { name: 'description', type: 'textarea', required: true },
    { name: 'basePrice', type: 'number', required: true, min: 0 },
    { name: 'rushSurcharge', type: 'number', required: true, min: 0 },
    { name: 'includedRevisions', type: 'number', required: true, min: 0 },
    { name: 'slaDays', type: 'number', required: true, min: 1 },
    { name: 'active', type: 'checkbox', defaultValue: true },
    {
      name: 'deliverables',
      type: 'array',
      required: true,
      fields: [{ name: 'label', type: 'text', required: true }],
    },
    {
      name: 'options',
      type: 'array',
      fields: [
        { name: 'code', type: 'text', required: true },
        { name: 'label', type: 'text', required: true },
        { name: 'price', type: 'number', required: true, min: 0 },
      ],
    },
  ],
  versions: false,
}
