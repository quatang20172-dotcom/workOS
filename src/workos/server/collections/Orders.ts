import { effectiveQuoteStatus } from './quote-lifecycle'
import { recordCommercialStage } from './pipeline-policy'
import { orderAiCap } from './brand-assistant-policy'
import { feedbackInput } from './post-completion-policy'
import { quoteBrand, digestForKit } from './brand-service.server'
import { APIError, type CollectionConfig } from '@/workos/server/payload-lite'
import { customerOrPermitted, ownerOrAnyPermitted, ownerOrPermitted, permitted, permittedField } from '@/workos/server/appAccess'

const workflowField = ({ req }: { req: { context?: Record<string, unknown>; user?: unknown } }) =>
  Boolean(req.context?.trustedCustomerWorkflow || req.context?.trustedPaymentSettlement) ||
  permittedField('work.manage')({ req } as never) ||
  permittedField('approvals.manage')({ req } as never) ||
  permittedField('work.cancel')({ req } as never)
const financeField = ({ req }: { req: { context?: Record<string, unknown>; user?: unknown } }) =>
  Boolean(req.context?.trustedPaymentSettlement) || permittedField('finance.manage')({ req } as never)

export const Orders: CollectionConfig = {
  slug: 'orders',
  admin: {
    group: 'AI Studio',
    useAsTitle: 'code',
    defaultColumns: ['code', 'brand', 'status', 'jobState', 'updatedAt'],
  },
  access: {
    create: customerOrPermitted('work.manage'),
    delete: permitted('work.cancel'),
    read: ownerOrAnyPermitted(['work.read', 'work.manage', 'work.cancel', 'approvals.manage', 'orders.read', 'finance.manage']),
    update: ownerOrAnyPermitted(['work.manage', 'work.cancel', 'approvals.manage', 'finance.manage']),
  },
  hooks: {
    beforeChange: [
      async ({ data, operation, originalDoc, req }) => {
        if (data.aiCostCapUsd !== undefined) data.aiCostCapUsd = orderAiCap.parse(data.aiCostCapUsd)
        const user = req.user as { collection?: string; id?: string | number; role?: string } | null
        if (operation === 'create' && user?.collection === 'users' && user.role === 'customer') {
          data.customer = user.id
          if (!req.context?.trustedReviewMirror) {
            const quoteID = typeof data.quote === 'object' ? data.quote?.id : data.quote
            if (!quoteID) throw new APIError('Đơn hàng phải được tạo từ báo giá hợp lệ.', 400)
            const quote = await req.payload.findByID({ collection: 'quotes', id: quoteID, user: req.user, overrideAccess: false, depth: 0 })
            if (effectiveQuoteStatus(quote) !== 'sent' && quote.status !== 'accepted') throw new APIError('Báo giá không còn hiệu lực.', 400)
            const serviceID = typeof quote.service === 'object' ? quote.service.id : quote.service
            const service = await req.payload.findByID({ collection: 'services', id: serviceID, overrideAccess: false, depth: 0 })
            data.code = req.context?.trustedOrderCode || `AIS-${Date.now().toString(36).toUpperCase()}`
            data.service = service.id
            data.brand = quote.brand
            data.brief = quote.brief
            data.status = 'awaiting_deposit'
            data.jobState = 'queued'
            data.total = quote.total
            data.paid = 0
            data.version = 0
            data.includedRevisions = quote.includedRevisions
            data.usedRevisions = 0
            data.dueAt = new Date(Date.now() + (quote.rush ? 1 : service.slaDays) * 24 * 3600_000).toISOString()
          }
        }
        if (operation === 'update' && req.context?.trustedOrderCancellation) {
          if (user?.collection === 'users' && user.role === 'customer' && (originalDoc?.status !== 'awaiting_deposit' || originalDoc?.paid > 0)) {
            throw new APIError('Đơn này không thể tự hủy.', 400)
          }
          if (originalDoc?.status === 'completed' || originalDoc?.status === 'canceled') {
            throw new APIError('Đơn đã kết thúc.', 400)
          }
          data.status = 'canceled'
          data.jobState = 'canceled'
        }
        if (operation === 'update' && req.context?.trustedCustomerRevision) {
          if (user?.collection !== 'users' || user.role !== 'customer' || originalDoc?.jobState !== 'client_review') {
            throw new APIError('Đơn không ở trạng thái nhận góp ý.', 400)
          }
          const remaining = (originalDoc.includedRevisions ?? 0) + (originalDoc.extraRevisions ?? 0) - (originalDoc.usedRevisions ?? 0)
          if (remaining <= 0) throw new APIError('Đơn đã hết lượt sửa.', 400)
          data.jobState = 'revision_requested'
          data.usedRevisions = (originalDoc.usedRevisions ?? 0) + 1
        }
        if (operation === 'update' && !originalDoc?.deliveredAt) {
          const merged = { ...originalDoc, ...data }
          if (['accepted','completed'].includes(merged.jobState) && merged.paid >= merged.total && merged.status !== 'canceled') {
            const originals = await req.payload.find({ collection: 'order-assets', where: { and: [{ order: { equals: originalDoc.id } }, { kind: { equals: 'original' } }] }, overrideAccess: true, depth: 0, limit: 1 })
            if (originals.docs.length) data.deliveredAt = new Date().toISOString()
          }
        }
        if (operation === 'create' && data.quote && !req.context?.trustedReviewMirror) {
          const quoteID = typeof data.quote === 'object' ? data.quote.id : data.quote
          const quote = await req.payload.findByID({ collection: 'quotes', id: quoteID, user: req.user, overrideAccess: false, depth: 0 })
          data.packageSnapshot = quote.packageSnapshot ?? null
          if (quote.packageSnapshot) {
            const snapshot = quote.packageSnapshot as import('@/workos/lib/sme-packages').PackageSnapshot
            const serviceID = typeof quote.service === 'object' ? quote.service.id : quote.service
            const service = await req.payload.findByID({ collection: 'services', id: serviceID, overrideAccess: false, depth: 0 })
            if (!service.active) throw new APIError('Gói dịch vụ đã tắt.', 400)
            // A growth discount on the quote carries into the order (quote.total already excludes it).
            data.total = Math.max(0, snapshot.price - (Number(quote.discount) || 0))
            data.includedRevisions = snapshot.includedRevisions
            data.dueAt = new Date(Date.now() + snapshot.slaDays * 86400000).toISOString()
          }
          data.briefAnswers = quote.briefAnswers ?? null
          data.briefFormVersion = quote.briefFormVersion ?? null
          data.briefFormSnapshot = quote.briefFormSnapshot ?? null
          const customer = String(typeof data.customer === 'object' ? data.customer?.id : data.customer)
          // Only the quote's selected kit may enter a new order. Legacy quotes stay unbranded.
          const kit = quote.brandKit ? await quoteBrand(customer, String(quote.brandKit)) : undefined
          data.brandKit = kit?.id ?? null
          data.brandDigest = kit ? await digestForKit(kit, false) : ''
          data.brandSnapshot = kit ?? null
        }
        if (operation === 'create') data.feedback = null
        if (operation === 'update') {
          if (req.context?.trustedOrderFeedback) {
            if (originalDoc?.status !== 'completed' || user?.role !== 'customer' || String(originalDoc.customer) !== String(user.id)) {
              throw new APIError('Chỉ khách hàng của đơn hoàn tất được đánh giá.', 403)
            }
            data.feedback = { ...feedbackInput.parse(data.feedback), submittedAt: new Date().toISOString() }
          } else if (req.context?.trustedFeedbackResolution && permittedField('work.manage')({ req } as never)) {
            if (!originalDoc?.feedback) throw new APIError('Chưa có đánh giá.', 409)
            data.feedback = { ...originalDoc.feedback, resolvedAt: new Date().toISOString(), resolvedBy: String(user?.id) }
          } else data.feedback = originalDoc?.feedback ?? null
          data.packageSnapshot = originalDoc?.packageSnapshot ?? null
          data.briefAnswers = originalDoc?.briefAnswers ?? null
          data.briefFormVersion = originalDoc?.briefFormVersion ?? null
          data.briefFormSnapshot = originalDoc?.briefFormSnapshot ?? null
          data.brandKit = originalDoc?.brandKit ?? null
          data.brandDigest = originalDoc?.brandDigest ?? ''
          data.brandSnapshot = originalDoc?.brandSnapshot ?? null
        }
        data.events = recordCommercialStage(originalDoc, data, new Date().toISOString())
        return data
      },
    ],
  },
  fields: [
    { name: 'feedback', type: 'json', access: { create: () => false, update: ({ req }) => Boolean(req.context?.trustedOrderFeedback || req.context?.trustedFeedbackResolution) } },
    { name: 'packageSnapshot', type: 'json', access: { update: () => false } },
    { name: 'code', type: 'text', required: true, unique: true, index: true, access: { update: permittedField('work.manage') } },
    { name: 'customer', type: 'relationship', relationTo: 'users' as never, required: true, index: true, access: { update: permittedField('work.manage') } },
    { name: 'quote', type: 'relationship', relationTo: 'quotes', access: { update: permittedField('work.manage') } },
    { name: 'service', type: 'relationship', relationTo: 'services' as never, required: true, access: { update: permittedField('work.manage') } },
    { name: 'reviewer', type: 'relationship', relationTo: 'users', access: { create: permittedField('work.manage'), update: permittedField('work.manage') } },
    { name: 'aiCostCapUsd', type: 'number', access: { read: permittedField('work.read'), create: permittedField('work.manage'), update: permittedField('work.manage') } },
    { name: 'brandKit', type: 'relationship', relationTo: 'brand-kits', access: { update: () => false } },
    { name: 'brandDigest', type: 'textarea', access: { update: () => false } },
    { name: 'brandSnapshot', type: 'json', access: { read: () => false, update: () => false } },
    { name: 'brand', type: 'text', required: true, access: { update: permittedField('work.manage') } },
    { name: 'briefAnswers', type: 'json', access: { update: () => false } },
    { name: 'briefFormVersion', type: 'number', access: { update: () => false } },
    { name: 'briefFormSnapshot', type: 'json', access: { update: () => false } },
    { name: 'brief', type: 'textarea', required: true, access: { update: permittedField('work.manage') } },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'awaiting_deposit',
      options: ['awaiting_deposit', 'active', 'awaiting_final', 'completed', 'canceled'],
      access: { create: permittedField('work.manage'), update: workflowField },
    },
    {
      name: 'jobState',
      type: 'select',
      required: true,
      defaultValue: 'queued',
      options: ['queued', 'offered', 'assigned', 'running', 'input_required', 'submitted', 'qc_review', 'pending_approval', 'client_review', 'revision_requested', 'accepted', 'completed', 'on_hold', 'stalled', 'escalated', 'canceled', 'failed'],
      access: { create: permittedField('work.manage'), update: workflowField },
    },
    { name: 'total', type: 'number', required: true, min: 0, access: { update: permittedField('work.manage') } },
    { name: 'paid', type: 'number', required: true, min: 0, defaultValue: 0, access: { create: permittedField('finance.manage'), update: financeField } },
    { name: 'paidRevisionCount', type: 'number', defaultValue: 0, access: { create: financeField, update: financeField } },
    { name: 'completedAt', type: 'date', access: { create: financeField, update: financeField } },
    { name: 'deliveredAt', type: 'date', access: { create: () => false, update: () => false } },
    { name: 'version', type: 'number', required: true, min: 0, defaultValue: 0, access: { create: permittedField('work.manage'), update: permittedField('work.manage') } },
    { name: 'includedRevisions', type: 'number', required: true, min: 0, access: { update: permittedField('work.manage') } },
    { name: 'extraRevisions', type: 'number', required: true, min: 0, defaultValue: 0, access: { create: permittedField('work.manage'), update: workflowField } },
    { name: 'usedRevisions', type: 'number', required: true, min: 0, defaultValue: 0, access: { create: permittedField('work.manage'), update: workflowField } },
    { name: 'dueAt', type: 'date', required: true, access: { update: permittedField('work.manage') } },
    { name: 'internalNote', type: 'textarea', access: { read: permittedField('work.read'), create: permittedField('work.manage'), update: workflowField } },
    { name: 'inputRequest', type: 'json', access: { create: permittedField('work.manage'), update: workflowField } },
    { name: 'events', type: 'json', access: { create: workflowField, update: workflowField } },
  ],
  versions: false,
}
