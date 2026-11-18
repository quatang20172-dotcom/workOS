import { APIError, type CollectionConfig } from '@/workos/server/payload-lite'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import { permitted, permittedField } from '@/workos/server/appAccess'

const couponAccess = ({ req }: { req: { context?: Record<string, unknown>; user?: unknown } }) =>
  req.context?.trustedResourceFulfillment === true ||
  hasStaffPermission(req.user as never, 'services.manage') ||
  hasStaffPermission(req.user as never, 'finance.manage')

export const CouponCodes: CollectionConfig = {
  slug: 'coupon-codes',
  admin: {
    group: 'Kho tài nguyên',
    useAsTitle: 'code',
    defaultColumns: ['code', 'product', 'status', 'expiresAt'],
  },
  access: {
    create: permitted('services.manage'),
    delete: permitted('services.manage'),
    read: couponAccess,
    update: couponAccess,
  },
  hooks: {
    beforeChange: [
      async ({ data, originalDoc, req }) => {
        const next = { ...originalDoc, ...data }
        const productID = typeof next.product === 'object' ? next.product?.id : next.product
        if (!productID) throw new APIError('Mã coupon phải thuộc một sản phẩm.', 400)
        const product = await req.payload.findByID({
          collection: 'digital-products' as never,
          id: productID,
          depth: 0,
          user: req.user,
          overrideAccess: false,
        }) as unknown as { type: string }
        if (product.type !== 'coupon') throw new APIError('Mã chỉ có thể gắn với sản phẩm loại coupon.', 400)
        if (next.status === 'assigned' && !next.purchase) throw new APIError('Mã đã cấp phải gắn với đơn mua.', 400)
        return data
      },
    ],
  },
  fields: [
    { name: 'product', type: 'relationship', relationTo: 'digital-products' as never, required: true, index: true, access: { update: permittedField('services.manage') } },
    { name: 'code', type: 'text', required: true, unique: true, index: true, access: { update: permittedField('services.manage') } },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'available',
      options: ['available', 'assigned', 'expired', 'disabled'],
    },
    { name: 'purchase', type: 'relationship', relationTo: 'digital-purchases' as never },
    { name: 'expiresAt', type: 'date' },
  ],
  versions: false,
}
