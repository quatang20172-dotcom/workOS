import { APIError, type CollectionConfig } from '@/workos/server/payload-lite'
import { isStudioUser, permitted, studioFieldOnly } from '@/workos/server/appAccess'

const signedInField = ({ req }: { req: { user?: unknown } }) => {
  const user = req.user as { collection?: string } | null
  return user?.collection === 'users' || user?.collection === 'admins'
}


export const DigitalProducts: CollectionConfig = {
  slug: 'digital-products',
  admin: {
    group: 'Kho tài nguyên',
    useAsTitle: 'name',
    defaultColumns: ['name', 'type', 'price', 'active', 'featured'],
  },
  access: {
    create: permitted('services.manage'),
    delete: permitted('services.manage'),
    read: ({ req }) => isStudioUser(req.user) ? true : { active: { equals: true } },
    update: permitted('services.manage'),
  },
  hooks: {
    beforeChange: [
      ({ data, originalDoc }) => {
        const next = { ...originalDoc, ...data }
        if (next.price < 0) throw new APIError('Giá sản phẩm không hợp lệ.', 400)
        if (next.compareAtPrice != null && next.compareAtPrice < next.price) {
          throw new APIError('Giá gốc phải lớn hơn hoặc bằng giá bán.', 400)
        }
        if (next.active && next.type === 'file' && !next.deliveryFile) {
          throw new APIError('Sản phẩm tệp đang mở bán phải có tệp giao hàng.', 400)
        }
        if (next.active && next.type === 'deal') {
          try {
            const url = new URL(next.redemptionUrl)
            if (url.protocol !== 'https:') throw new Error()
          } catch {
            throw new APIError('Deal đang mở bán phải có liên kết HTTPS hợp lệ.', 400)
          }
        }
        if (next.active && next.type === 'coupon') {
          const services = Array.isArray(next.appliesToServices) ? next.appliesToServices : []
          if (!services.length || !next.discountType || !next.discountValue || !next.durationDays) {
            throw new APIError('Coupon đang mở bán phải có dịch vụ áp dụng, mức giảm và thời hạn.', 400)
          }
          if (next.discountType === 'percent' && next.discountValue > 100) {
            throw new APIError('Mức giảm phần trăm không được vượt quá 100%.', 400)
          }
        }
        return data
      },
    ],


  },
  fields: [
    { name: 'name', type: 'text', required: true },
    {
      name: 'slug',
      type: 'text',
      required: true,
      unique: true,
      index: true,
      validate: (value: unknown) => typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) || 'Slug chỉ gồm chữ thường, số và dấu gạch ngang.',
    },
    { name: 'summary', type: 'textarea', required: true },
    { name: 'description', type: 'textarea', required: true },
    {
      name: 'type',
      type: 'select',
      required: true,
      options: [
        { label: 'Tệp tải xuống', value: 'file' },
        { label: 'Coupon / mã ưu đãi', value: 'coupon' },
        { label: 'Deal / liên kết nhận ưu đãi', value: 'deal' },
      ],
    },
    { name: 'cover', type: 'upload', relationTo: 'media' },
    { name: 'price', type: 'number', required: true, min: 0 },
    { name: 'compareAtPrice', type: 'number', min: 0 },
    { name: 'active', type: 'checkbox', defaultValue: true },
    { name: 'featured', type: 'checkbox', defaultValue: false },
    { name: 'partnerName', type: 'text' },
    { name: 'validUntil', type: 'date' },
    {
      name: 'appliesToServices',
      type: 'relationship',
      relationTo: 'services',
      hasMany: true,
      admin: { condition: (_, siblingData) => siblingData.type === 'coupon' },
    },
    {
      name: 'discountType',
      type: 'select',
      options: [
        { label: 'Phần trăm', value: 'percent' },
        { label: 'Số tiền cố định', value: 'fixed' },
      ],
      admin: { condition: (_, siblingData) => siblingData.type === 'coupon' },
    },
    {
      name: 'discountValue',
      type: 'number',
      min: 0,
      admin: { condition: (_, siblingData) => siblingData.type === 'coupon' },
    },
    {
      name: 'durationDays',
      type: 'number',
      min: 1,
      admin: {
        condition: (_, siblingData) => siblingData.type === 'coupon',
        description: 'Ví dụ 30 ngày cho ưu đãi một tháng.',
      },
    },
    {
      name: 'couponTerms',
      type: 'textarea',
      admin: { condition: (_, siblingData) => siblingData.type === 'coupon' },
    },
    {
      name: 'tags',
      type: 'array',
      fields: [{ name: 'label', type: 'text', required: true }],
    },
    {
      name: 'deliveryFile',
      type: 'upload',
      relationTo: 'digital-assets' as never,
      admin: { condition: (_, siblingData) => siblingData.type === 'file' },
      access: {
        create: studioFieldOnly,
        read: signedInField,
        update: studioFieldOnly,
      },
    },
    {
      name: 'redemptionUrl',
      type: 'text',
      admin: { condition: (_, siblingData) => siblingData.type === 'deal' },
      access: {
        create: studioFieldOnly,
        read: signedInField,
        update: studioFieldOnly,
      },
    },
    {
      name: 'redemptionInstructions',
      type: 'textarea',
      access: {
        create: studioFieldOnly,
        read: signedInField,
        update: studioFieldOnly,
      },
    },
  ],
  versions: false,
}
