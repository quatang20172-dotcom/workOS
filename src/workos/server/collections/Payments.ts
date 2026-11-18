import { APIError, type CollectionConfig } from '@/workos/server/payload-lite'
import { customerOrPermitted, ownerOrAnyPermitted, permitted, permittedField } from '@/workos/server/appAccess'

export const Payments: CollectionConfig = {
  slug: 'payments',
  admin: {
    group: 'AI Studio',
    useAsTitle: 'reference',
    defaultColumns: ['reference', 'kind', 'amount', 'status', 'updatedAt'],
  },
  access: {
    create: customerOrPermitted('finance.manage'),
    delete: permitted('finance.manage'),
    read: ownerOrAnyPermitted(['finance.read', 'finance.manage']),
    update: permitted('finance.manage'),
  },
  hooks: {
    beforeChange: [
      async ({ data, operation, req }) => {
        if (operation !== 'create') return data
        const user = req.user as { collection?: string; id?: string | number; role?: string } | null
        if (user?.collection === 'users' && user.role === 'customer') {
          const settings = await req.payload.findGlobal({ slug: 'studio-settings', depth: 0, user: req.user, overrideAccess: false })
          const resourcePurchaseID = typeof data.resourcePurchase === 'object' ? data.resourcePurchase?.id : data.resourcePurchase
          if (req.context?.trustedResourceIntent === true) {
            if (!resourcePurchaseID) throw new APIError('Thiếu giao dịch tài nguyên.', 400)
            const purchase = await req.payload.findByID({
              collection: 'digital-purchases' as never,
              id: resourcePurchaseID,
              user: req.user,
              overrideAccess: false,
              depth: 0,
            }) as unknown as { id: string | number; amount: number; status: string }
            if (purchase.status !== 'pending') throw new APIError('Giao dịch tài nguyên đã được xử lý.', 400)
            data.customer = user.id
            data.reference = `AISRES${Date.now().toString().slice(-8)}`
            data.kind = 'resource'
            data.amount = purchase.amount
            data.order = null
            data.quote = null
            data.plan = null
            if (req.context?.trustedResourceCredit === true) {
              data.method = 'credit'
              data.status = 'paid'
              data.paidAt = new Date().toISOString()
              data.expiresAt = new Date().toISOString()
            } else {
              data.method = 'qr'
              data.status = 'pending'
              data.expiresAt = new Date(Date.now() + settings.qrTtlMin * 60_000).toISOString()
            }
            return data
          }
          const planID = typeof data.plan === 'object' ? data.plan?.id : data.plan
          const planIntent = req.context?.trustedPlanIntent === true
          if (planIntent) {
            if (!planID) throw new APIError('Thiếu gói dịch vụ.', 400)
            const plan = await req.payload.findByID({ collection: 'plans', id: planID, user: req.user, overrideAccess: false, depth: 0 })
            if (!plan.active) throw new APIError('Gói dịch vụ không còn mở bán.', 400)
            data.customer = user.id
            data.reference = `AISG${Date.now().toString().slice(-8)}`
            data.kind = 'plan'
            data.method = 'qr'
            data.amount = plan.price
            data.status = 'pending'
            data.expiresAt = new Date(Date.now() + settings.qrTtlMin * 60_000).toISOString()
            data.order = null
            data.quote = null
            return data
          }
          const orderID = typeof data.order === 'object' ? data.order?.id : data.order
          if (!orderID) throw new APIError('Thiếu đơn hàng.', 400)
          const order = await req.payload.findByID({ collection: 'orders', id: orderID, user: req.user, overrideAccess: false, depth: 0 })
          if (req.context?.trustedCreditIntent === true) {
            const credits = await req.payload.find({
              collection: 'credit-transactions',
              where: { customer: { equals: user.id } },
              limit: 500,
              depth: 0,
              user: req.user,
              overrideAccess: false,
            })
            const balance = credits.docs.reduce((sum, entry) => sum + entry.amount, 0)
            const amount = Math.max(0, order.total - order.paid)
            if (!amount) throw new APIError('Đơn đã được thanh toán đủ.', 400)
            if (balance < amount) throw new APIError('Số dư credit không đủ.', 400)
            data.customer = user.id
            data.reference = `CREDIT-${order.id}`
            data.kind = 'final'
            data.method = 'credit'
            data.amount = amount
            data.status = 'paid'
            data.paidAt = new Date().toISOString()
            data.expiresAt = new Date().toISOString()
            data.quote = null
            data.plan = null
            return data
          }
          const trusted = req.context?.trustedPaymentIntent as { kind?: 'deposit' | 'final' | 'revision'; amount?: number } | undefined
          data.customer = user.id
          data.reference = `AIS${order.code.replace(/\D/g, '')}${Date.now().toString().slice(-6)}`
          data.method = 'qr'
          data.status = 'pending'
          data.expiresAt = new Date(Date.now() + settings.qrTtlMin * 60_000).toISOString()
          if (trusted?.kind === 'final' || trusted?.kind === 'revision') {
            if (!trusted.amount || trusted.amount <= 0) throw new APIError('Số tiền thanh toán không hợp lệ.', 400)
            data.kind = trusted.kind
            data.amount = Math.round(trusted.amount)
          } else {
            const quoteID = typeof data.quote === 'object' ? data.quote?.id : data.quote
            if (!quoteID) throw new APIError('Thiếu báo giá.', 400)
            const quote = await req.payload.findByID({ collection: 'quotes', id: quoteID, user: req.user, overrideAccess: false, depth: 0 })
            data.kind = 'deposit'
            data.amount = quote.depositAmount
          }
        }
        return data
      },
    ],
  },
  fields: [
    { name: 'reference', type: 'text', required: true, unique: true, index: true, access: { update: permittedField('finance.manage') } },
    { name: 'customer', type: 'relationship', relationTo: 'users', required: true, index: true, access: { update: permittedField('finance.manage') } },
    { name: 'order', type: 'relationship', relationTo: 'orders', index: true, access: { update: permittedField('finance.manage') } },
    { name: 'quote', type: 'relationship', relationTo: 'quotes', access: { update: permittedField('finance.manage') } },
    { name: 'plan', type: 'relationship', relationTo: 'plans', access: { update: permittedField('finance.manage') } },
    { name: 'resourcePurchase', type: 'relationship', relationTo: 'digital-purchases' as never, access: { update: permittedField('finance.manage') } },
    { name: 'kind', type: 'select', required: true, options: ['deposit', 'final', 'revision', 'plan', 'resource'], access: { update: permittedField('finance.manage') } },
    { name: 'method', type: 'select', required: true, options: ['qr', 'credit', 'mixed'], access: { update: permittedField('finance.manage') } },
    { name: 'amount', type: 'number', required: true, min: 0, access: { update: permittedField('finance.manage') } },
    { name: 'status', type: 'select', required: true, defaultValue: 'pending', options: ['pending', 'paid', 'expired', 'failed'], access: { create: permittedField('finance.manage'), update: permittedField('finance.manage') } },
    { name: 'expiresAt', type: 'date', required: true, access: { update: permittedField('finance.manage') } },
    { name: 'paidAt', type: 'date', access: { create: permittedField('finance.manage'), update: permittedField('finance.manage') } },
    { name: 'gatewayReference', type: 'text', access: { create: permittedField('finance.manage'), update: permittedField('finance.manage') } },
  ],
  versions: false,
}
