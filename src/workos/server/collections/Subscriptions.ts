import { APIError, type CollectionConfig } from '@/workos/server/payload-lite'
import { ownerOrAnyPermitted, ownerOrPermitted, permitted, permittedField } from '@/workos/server/appAccess'

export const Subscriptions: CollectionConfig = {
  slug: 'subscriptions',
  admin: {
    group: 'AI Studio',
    useAsTitle: 'customer',
    defaultColumns: ['customer', 'plan', 'status', 'renewAt'],
  },
  access: {
    create: permitted('finance.manage'),
    delete: permitted('finance.manage'),
    read: ownerOrAnyPermitted(['finance.read', 'finance.manage']),
    update: ownerOrPermitted('finance.manage'),
  },
  hooks: {
    beforeChange: [
      ({ data, operation, originalDoc, req }) => {
        const user = req.user as { collection?: string; role?: string } | null
        if (operation === 'update' && user?.collection === 'users' && user.role === 'customer') {
          if (data.status !== 'cancel_at_period_end') throw new APIError('Khách hàng chỉ có thể hủy gia hạn.', 400)
          data.customer = originalDoc.customer
          data.plan = originalDoc.plan
          data.renewAt = originalDoc.renewAt
        }
        return data
      },
    ],
  },
  fields: [
    { name: 'customer', type: 'relationship', relationTo: 'users', required: true, unique: true, index: true, access: { update: permittedField('finance.manage') } },
    { name: 'plan', type: 'relationship', relationTo: 'plans', required: true, access: { update: permittedField('finance.manage') } },
    { name: 'status', type: 'select', required: true, options: ['active', 'cancel_at_period_end', 'canceled'] },
    { name: 'renewAt', type: 'date', required: true, access: { update: permittedField('finance.manage') } },
  ],
  versions: false,
}
