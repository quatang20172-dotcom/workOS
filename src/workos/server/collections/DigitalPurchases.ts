import { APIError, type CollectionConfig } from '@/workos/server/payload-lite'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import { ownerOrAnyPermitted, permitted, permittedField } from '@/workos/server/appAccess'

const trustedFulfillment = ({ req }: { req: { context?: Record<string, unknown>; user?: unknown } }) =>
  req.context?.trustedResourceFulfillment === true || permittedField('finance.manage')({ req } as never)

export const DigitalPurchases: CollectionConfig = {
  slug: 'digital-purchases',
  admin: {
    group: 'Kho tài nguyên',
    useAsTitle: 'code',
    defaultColumns: ['code', 'customer', 'product', 'amount', 'status', 'updatedAt'],
  },
  access: {
    create: ({ req }) => {
      const user = req.user as { collection?: string; role?: string } | null
      return user?.collection === 'users' && user.role === 'customer' || hasStaffPermission(user, 'finance.manage')
    },
    delete: permitted('finance.manage'),
    read: ownerOrAnyPermitted(['finance.read', 'finance.manage']),
    update: ({ req }) => trustedFulfillment({ req } as never),
  },
  hooks: {
    beforeChange: [
      async ({ data, operation, req }) => {
        const user = req.user as { collection?: string; id?: string | number; role?: string } | null
        if (operation === 'create' && user?.collection === 'users' && user.role === 'customer') {
          if (req.context?.trustedResourcePurchase !== true) throw new APIError('Yêu cầu mua tài nguyên không hợp lệ.', 403)
          const productID = typeof data.product === 'object' ? data.product?.id : data.product
          if (!productID) throw new APIError('Thiếu sản phẩm.', 400)
          const product = await req.payload.findByID({
            collection: 'digital-products' as never,
            id: productID,
            depth: 0,
            user: req.user,
            overrideAccess: false,
          }) as unknown as { id: string | number; active?: boolean; price: number }
          if (!product.active) throw new APIError('Sản phẩm không còn mở bán.', 400)
          data.code = `RES-${Date.now().toString(36).toUpperCase()}`
          data.customer = user.id
          data.product = product.id
          data.amount = product.price
          data.status = 'pending'
        }
        return data
      },
    ],
  },
  fields: [
    { name: 'code', type: 'text', required: true, unique: true, index: true, access: { update: permittedField('finance.manage') } },
    { name: 'customer', type: 'relationship', relationTo: 'users', required: true, index: true, access: { update: permittedField('finance.manage') } },
    { name: 'product', type: 'relationship', relationTo: 'digital-products' as never, required: true, index: true, access: { update: permittedField('finance.manage') } },
    { name: 'payment', type: 'relationship', relationTo: 'payments', access: { create: trustedFulfillment, update: trustedFulfillment } },
    { name: 'amount', type: 'number', required: true, min: 0, access: { update: permittedField('finance.manage') } },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'pending',
      options: ['pending', 'fulfilled', 'canceled', 'refunded'],
      access: { create: permittedField('finance.manage'), update: trustedFulfillment },
    },
    { name: 'fulfilledAt', type: 'date', access: { create: trustedFulfillment, update: trustedFulfillment } },
    { name: 'deliveredCode', type: 'text', access: { create: trustedFulfillment, update: trustedFulfillment } },
    { name: 'downloadCount', type: 'number', required: true, min: 0, defaultValue: 0, access: { create: trustedFulfillment, update: trustedFulfillment } },
  ],
  versions: false,
}
