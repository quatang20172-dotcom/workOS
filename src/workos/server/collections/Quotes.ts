import { effectiveQuoteStatus } from './quote-lifecycle'
import { snapshotPackage } from '@/workos/lib/sme-packages'
import { prepareBrief } from './brief-service.server'
import { quoteBrand } from './brand-service.server'
import { APIError, type Hook, type CollectionConfig } from '@/workos/server/payload-lite'
import { customerOrPermitted, ownerOrPermitted, permitted, permittedField } from '@/workos/server/appAccess'

export const prepareQuoteChange: Hook = async ({ data, operation, originalDoc, req }) => {
  const user = req.user as { collection?: string; id?: string | number; role?: string } | null
  if (operation === 'create' && user?.collection === 'users' && user.role === 'customer') {
    const serviceID = typeof data.service === 'object' ? data.service?.id : data.service
    if (!serviceID) throw new APIError('Dịch vụ không hợp lệ.', 400)
    const service = await req.payload.findByID({ collection: 'services', id: serviceID, depth: 0, overrideAccess: false })
    const settings = await req.payload.findGlobal({ slug: 'studio-settings', depth: 0, user: req.user, overrideAccess: false })
    const requested = new Set((data.options ?? []).map((option: { code?: string }) => option.code))
    const options = (service.options ?? []).filter((option) => requested.has(option.code))
    const subtotal = service.basePrice + options.reduce((sum, option) => sum + option.price, 0)
    const total = subtotal + (data.rush ? service.rushSurcharge : 0)
    data.customer = user.id
    data.code = req.context?.trustedQuoteCode || `BG-${Date.now().toString(36).toUpperCase()}`
    data.options = options
    data.subtotal = subtotal
    data.total = total
    data.depositAmount = total < settings.smallOrder ? total : Math.round(total * settings.depositPct / 100)
    data.includedRevisions = service.includedRevisions
    data.status = 'sent'
    data.expiresAt = new Date(Date.now() + settings.quoteTtlH * 3600_000).toISOString()
  }
  if (operation === 'update' && user?.collection === 'users' && user.role === 'customer') {
    const allowed = originalDoc?.status === 'sent' && (data.status === 'accepted' || data.status === 'rejected')
    if (!allowed) data.status = originalDoc?.status
    if (data.order) {
      const orderID = typeof data.order === 'object' ? data.order.id : data.order
      await req.payload.findByID({ collection: 'orders', id: orderID, user: req.user, overrideAccess: false, depth: 0 })
    }
  }
  if (operation === 'update') {
    data.packageSnapshot = originalDoc?.packageSnapshot ?? null
    data.briefAnswers = originalDoc?.briefAnswers ?? null
    data.briefFormVersion = originalDoc?.briefFormVersion ?? null
    data.briefFormSnapshot = originalDoc?.briefFormSnapshot ?? null
  }
  if (operation === 'create') {
    const serviceID = typeof data.service === 'object' ? data.service.id : data.service
    const service = await req.payload.findByID({ collection: 'services', id: serviceID, depth: 0, overrideAccess: false })
    const packageSnapshot = snapshotPackage(service)
    if (packageSnapshot) {
      if (!service.active) throw new APIError('Gói dịch vụ đã tắt.', 400)
      if (data.rush || data.options?.length) throw new APIError('Gói trọn gói không hỗ trợ giao gấp hoặc tùy chọn thêm.', 400)
      data.subtotal = service.basePrice
      data.total = service.basePrice
      data.includedRevisions = service.includedRevisions
      data.depositAmount = Math.round(service.basePrice * packageSnapshot.depositPct / 100)
    }
    data.packageSnapshot = packageSnapshot
    const customer = String(typeof data.customer === 'object' ? data.customer?.id : data.customer)
    if (req.context?.trustedRequoteFrom) {
      const previous = await req.payload.findByID({ collection: 'quotes', id: String(req.context.trustedRequoteFrom), user: req.user, overrideAccess: false, depth: 0 })
      if (String(previous.customer) !== customer || effectiveQuoteStatus(previous) !== 'expired') throw new APIError('Báo giá nguồn không hợp lệ.', 400)
      data.brief = previous.brief
      data.briefAnswers = previous.briefAnswers ?? null
      data.briefFormVersion = previous.briefFormVersion ?? null
      data.briefFormSnapshot = previous.briefFormSnapshot ?? null
    } else {
      const brief = await prepareBrief(service, customer, data.briefAnswers, data.briefFormVersion)
      if (brief) Object.assign(data, brief)
      else {
        data.briefAnswers = null
        data.briefFormVersion = null
        data.briefFormSnapshot = null
      }
    }
    const kit = await quoteBrand(customer, data.brandKit)
    data.brandKit = kit?.id ?? null
  }
  return data
}

export const Quotes: CollectionConfig = {
  slug: 'quotes',
  admin: {
    group: 'AI Studio',
    useAsTitle: 'code',
    defaultColumns: ['code', 'brand', 'status', 'total', 'expiresAt'],
  },
  access: {
    create: customerOrPermitted('work.manage'),
    delete: permitted('work.cancel'),
    read: ownerOrPermitted('work.read'),
    update: ownerOrPermitted('work.manage'),
  },
  hooks: {
    beforeChange: [
      prepareQuoteChange,
    ],
  },
  fields: [
    { name: 'packageSnapshot', type: 'json', access: { update: () => false } },
    { name: 'code', type: 'text', required: true, unique: true, index: true, access: { update: permittedField('work.manage') } },
    { name: 'customer', type: 'relationship', relationTo: 'users', required: true, index: true, access: { update: permittedField('work.manage') } },
    { name: 'service', type: 'relationship', relationTo: 'services', required: true, access: { update: permittedField('work.manage') } },
    { name: 'brandKit', type: 'relationship', relationTo: 'brand-kits', access: { update: () => false } },
    { name: 'brand', type: 'text', required: true, access: { update: permittedField('work.manage') } },
    { name: 'briefAnswers', type: 'json', access: { update: () => false } },
    { name: 'briefFormVersion', type: 'number', access: { update: () => false } },
    { name: 'briefFormSnapshot', type: 'json', access: { update: () => false } },
    { name: 'brief', type: 'textarea', required: true, access: { update: permittedField('work.manage') } },
    {
      name: 'options',
      type: 'array',
      access: { update: permittedField('work.manage') },
      fields: [
        { name: 'code', type: 'text', required: true },
        { name: 'label', type: 'text', required: true },
        { name: 'price', type: 'number', required: true, min: 0 },
      ],
    },
    { name: 'rush', type: 'checkbox', defaultValue: false, access: { update: permittedField('work.manage') } },
    { name: 'subtotal', type: 'number', required: true, min: 0, access: { update: permittedField('work.manage') } },
    { name: 'total', type: 'number', required: true, min: 0, access: { update: permittedField('work.manage') } },
    { name: 'depositAmount', type: 'number', required: true, min: 0, access: { update: permittedField('work.manage') } },
    { name: 'includedRevisions', type: 'number', required: true, min: 0, access: { update: permittedField('work.manage') } },
    // Growth promotions: written only by server/actions/growth.ts (overrideAccess) while the quote is open and unpaid.
    { name: 'promotions', type: 'json', access: { create: () => false, update: () => false } },
    { name: 'discount', type: 'number', min: 0, access: { create: () => false, update: () => false } },
    { name: 'grossTotal', type: 'number', min: 0, access: { create: () => false, update: () => false } },
    { name: 'grossDeposit', type: 'number', min: 0, access: { create: () => false, update: () => false } },
    { name: 'status', type: 'select', required: true, defaultValue: 'sent', options: ['sent', 'accepted', 'expired', 'rejected'] },
    { name: 'expiresAt', type: 'date', required: true, access: { update: permittedField('work.manage') } },
    { name: 'rejectionReason', type: 'textarea' },
    { name: 'order', type: 'relationship', relationTo: 'orders' },
  ],
  versions: false,
}
