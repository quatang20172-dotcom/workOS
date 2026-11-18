import type { CollectionConfig } from '../payload-lite'
// Only dedicated order actions may issue signed URLs after checking ownership and payment.
export const OrderAssets: CollectionConfig = {
  slug: 'order-assets', access: { read: () => false, create: () => false, update: () => false, delete: () => false },
  fields: [], upload: true, versions: false,
}