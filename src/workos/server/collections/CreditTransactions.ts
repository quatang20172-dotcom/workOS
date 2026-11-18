import { APIError, type CollectionConfig } from '@/workos/server/payload-lite'
import { ownerOrAnyPermitted } from '@/workos/server/appAccess'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'

export const CreditTransactions: CollectionConfig = {
  slug: 'credit-transactions',
  admin: {
    group: 'AI Studio',
    useAsTitle: 'text',
    defaultColumns: ['customer', 'amount', 'text', 'createdAt'],
  },
  access: {
    create: ({ req }) => {
      const user = req.user as { collection?: string; role?: string } | null
      return user?.collection === 'users' && user.role === 'customer' ||
        hasStaffPermission(user, 'finance.manage') ||
        hasStaffPermission(user, 'customers.credit')
    },
    delete: () => false,
    read: ownerOrAnyPermitted(['finance.read', 'finance.manage', 'customers.credit']),
    update: () => false,
  },
  hooks: {
    beforeChange: [
      async ({ data, operation, req }) => {
        if (operation !== 'create') return data
        const user = req.user as { collection?: string; id?: string | number; role?: string } | null
        if (user?.collection === 'users' && user.role === 'customer') {
          if (req.context?.trustedCreditSpend !== true) throw new APIError('Không thể tự điều chỉnh credit.', 403)
          const paymentID = typeof data.payment === 'object' ? data.payment?.id : data.payment
          if (!paymentID) throw new APIError('Thiếu giao dịch thanh toán.', 400)
          const payment = await req.payload.findByID({ collection: 'payments', id: paymentID, depth: 0, user: req.user, overrideAccess: false })
          const customerID = typeof payment.customer === 'object' ? payment.customer.id : payment.customer
          const orderID = payment.order && typeof payment.order === 'object' ? payment.order.id : payment.order
          const resourcePurchaseID = payment.resourcePurchase && typeof payment.resourcePurchase === 'object' ? payment.resourcePurchase.id : payment.resourcePurchase
          if (String(customerID) !== String(user.id) || payment.method !== 'credit' || payment.status !== 'paid' || (!orderID && !resourcePurchaseID)) {
            throw new APIError('Giao dịch credit không hợp lệ.', 400)
          }
          data.customer = user.id
          data.amount = -payment.amount
          if (resourcePurchaseID) {
            const purchase = await req.payload.findByID({ collection: 'digital-purchases' as never, id: resourcePurchaseID, depth: 1, user: req.user, overrideAccess: false }) as unknown as { id: string | number; product?: { name?: string } }
            data.text = `Mua tài nguyên ${purchase.product?.name ?? ''}`.trim()
            data.resourcePurchase = purchase.id
            data.order = null
          } else {
            if (!orderID) throw new APIError('Giao dịch credit thiếu đơn hàng.', 400)
            const order = await req.payload.findByID({ collection: 'orders', id: orderID, depth: 0, user: req.user, overrideAccess: false })
            data.text = `Thanh toán phần còn lại ${order.code}`
            data.order = order.id
          }
          data.payment = payment.id
        } else if (!hasStaffPermission(user, 'finance.manage') && !hasStaffPermission(user, 'customers.credit')) {
          throw new APIError('Bạn không có quyền điều chỉnh credit.', 403)
        }
        return data
      },
    ],
  },
  fields: [
    { name: 'customer', type: 'relationship', relationTo: 'users', required: true, index: true },
    { name: 'amount', type: 'number', required: true },
    { name: 'text', type: 'text', required: true },
    { name: 'order', type: 'relationship', relationTo: 'orders' },
    { name: 'resourcePurchase', type: 'relationship', relationTo: 'digital-purchases' as never },
    { name: 'payment', type: 'relationship', relationTo: 'payments', unique: true },
  ],
  versions: false,
}
