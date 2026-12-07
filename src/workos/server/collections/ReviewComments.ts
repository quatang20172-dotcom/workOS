import { validateProofAnnotation } from './proof-annotation-policy'
import { validateReviewTimecode } from './review-timecode'
import { APIError, type CollectionConfig } from '@/workos/server/payload-lite'
import { customerOrPermitted, ownerOrAnyPermitted, ownerOrPermitted, permitted, permittedField } from '@/workos/server/appAccess'

export const ReviewComments: CollectionConfig = {
  slug: 'review-comments',
  admin: {
    group: 'AI Studio',
    useAsTitle: 'text',
    defaultColumns: ['order', 'assetLabel', 'status', 'updatedAt'],
  },
  access: {
    create: customerOrPermitted('work.manage'),
    delete: permitted('work.manage'),
    read: ownerOrAnyPermitted(['work.read', 'work.manage']),
    update: ownerOrPermitted('work.manage'),
  },
  hooks: {
    beforeChange: [
      async ({ data, operation, originalDoc, req }) => {
        const user = req.user as { collection?: string; id?: string | number; role?: string } | null
        if (operation === 'create' && user?.collection === 'users' && user.role === 'customer') {
          data.customer = user.id
          data.authorRole = 'client'
          data.status = 'open'
        }
        if (operation === 'update' && user?.collection === 'users' && user.role === 'customer') {
          if (req.context?.trustedReviewReply === true) {
            const before = originalDoc?.replies ?? []
            const after = data.replies ?? []
            const prefixMatches = before.every((reply: { from: string; text: string; sentAt: string }, index: number) =>
              after[index]?.from === reply.from && after[index]?.text === reply.text && after[index]?.sentAt === reply.sentAt)
            const added = after.at(-1)
            if (!prefixMatches || after.length !== before.length + 1 || added?.from !== 'client' || !added.text?.trim() || added.text.length > 1200) {
              throw new APIError('Nội dung trả lời không hợp lệ.', 400)
            }
          } else if (req.context?.trustedCustomerReviewStatus !== true) {
            throw new APIError('Khách hàng chỉ có thể trả lời hoặc xác nhận comment.', 403)
          }
          data.order = originalDoc.order
          data.customer = originalDoc.customer
          data.version = originalDoc.version
          data.round = originalDoc.round
          data.assetKey = originalDoc.assetKey
          data.assetLabel = originalDoc.assetLabel
          data.viewport = originalDoc.viewport
          data.kind = originalDoc.kind
          data.x = originalDoc.x
          data.y = originalDoc.y
          data.timeSec = originalDoc.timeSec
          data.endSec = originalDoc.endSec
          data.page = originalDoc.page
          data.assetId = originalDoc.assetId
          data.region = originalDoc.region
          data.text = originalDoc.text
          data.capture = originalDoc.capture
          data.authorRole = originalDoc.authorRole
        }
        const comment = { ...originalDoc, ...data }
        const asset = comment.assetId
          ? await req.payload.findByID({ collection: 'order-assets', id: comment.assetId, overrideAccess: true, depth: 0 }) : undefined
        validateReviewTimecode(comment, asset, String(comment.order), comment.version)
        validateProofAnnotation(comment, asset, String(comment.order), comment.version)
        return data
      },
    ],
  },
  fields: [
    { name: 'order', type: 'relationship', relationTo: 'orders' as never, required: true, index: true },
    { name: 'customer', type: 'relationship', relationTo: 'users' as never, required: true, index: true },
    { name: 'version', type: 'number', required: true, min: 1 },
    { name: 'round', type: 'relationship', relationTo: 'review-rounds', access: { create: ({ req }) => req.context?.trustedReviewRound === true, update: () => false } },
    { name: 'assetKey', type: 'text', required: true },
    { name: 'assetLabel', type: 'text', required: true },
    { name: 'viewport', type: 'select', required: true, options: ['desktop', 'tablet', 'mobile'] },
    { name: 'kind', type: 'select', required: true, options: ['pin', 'region', 'timecode'] },
    { name: 'assetId', type: 'text' },
    { name: 'timeSec', type: 'number', min: 0 },
    { name: 'endSec', type: 'number', min: 0 },
    { name: 'page', type: 'number', min: 1, max: 10000 },
    { name: 'x', type: 'number', required: true, min: 0, max: 100 },
    { name: 'y', type: 'number', required: true, min: 0, max: 100 },
    {
      name: 'region',
      type: 'group',
      fields: [
        { name: 'width', type: 'number', min: 0, max: 100 },
        { name: 'height', type: 'number', min: 0, max: 100 },
        { name: 'proof', type: 'json' },
        { name: 'metadata', type: 'json', access: { create: () => false, update: () => false, read: () => false } },
      ],
    },
    { name: 'text', type: 'textarea', required: true },
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'open',
      options: ['open', 'in_progress', 'fixed', 'confirming', 'resolved'],
      access: {
        create: permittedField('work.manage'),
        update: ({ req }) => Boolean(req.context?.trustedCustomerReviewStatus) || permittedField('work.manage')({ req } as never),
      },
    },
    { name: 'capture', type: 'upload', relationTo: 'review-media' as never },
    {
      name: 'authorRole',
      type: 'select',
      required: true,
      defaultValue: 'client',
      options: ['client', 'owner'],
      access: { create: permittedField('work.manage'), update: permittedField('work.manage') },
    },
    {
      name: 'replies',
      type: 'array',
      fields: [
        { name: 'from', type: 'select', required: true, options: ['client', 'owner'] },
        { name: 'text', type: 'textarea', required: true },
        { name: 'sentAt', type: 'date', required: true },
        { name: 'mentions', type: 'json' },
        { name: 'attachment', type: 'json' },
      ],
    },
  ],
  versions: false,
}
