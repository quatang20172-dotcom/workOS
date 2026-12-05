import { APIError, type CollectionConfig } from '../payload-lite'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import type { User } from '../types'

export const canHandleDataRequests = (user: User | null) =>
  hasStaffPermission(user, 'customers.read') && hasStaffPermission(user, 'settings.manage')

export const DataRequests: CollectionConfig = {
  slug: 'data-requests', versions: false,
  access: {
    read: ({ req }) => canHandleDataRequests(req.user) ? true : req.user?.role === 'customer' && req.user.active !== false ? { customer: { equals: req.user.id } } : false,
    create: () => false, update: () => false, delete: () => false,
  },
  hooks: { beforeChange: [({ data, originalDoc, req, operation }) => {
    if (!req.context.trustedDataRequestWrite) throw new APIError('Vui lòng dùng luồng yêu cầu dữ liệu.', 403)
    if (operation === 'create') {
      if (!['export', 'delete'].includes(data.kind) || data.status !== (data.kind === 'export' ? 'done' : 'open')) throw new APIError('Yêu cầu không hợp lệ.', 400)
      return { customer: data.customer, kind: data.kind, status: data.status, note: '' }
    }
    if (originalDoc?.kind !== 'delete' || originalDoc.status !== 'open' || !['done', 'rejected'].includes(data.status)) throw new APIError('Yêu cầu đã được xử lý hoặc không hợp lệ.', 409)
    if (data.status === 'rejected' && !String(data.note ?? '').trim()) throw new APIError('Vui lòng nhập lý do từ chối.', 400)
    return { status: data.status, handledBy: req.user.id, note: String(data.note ?? '').trim().slice(0, 2000) }
  }] },
  fields: [
    { name: 'customer', type: 'relationship', relationTo: 'users', required: true },
    { name: 'kind', type: 'select', options: ['export', 'delete'], required: true },
    { name: 'status', type: 'select', options: ['open', 'done', 'rejected'], required: true },
    { name: 'handledBy', type: 'relationship', relationTo: 'users' }, { name: 'note', type: 'textarea' },
  ],
}
