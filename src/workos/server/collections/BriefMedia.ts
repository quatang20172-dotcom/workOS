import type { CollectionConfig } from '../payload-lite'

// Only dedicated actions can create or sign customer brief uploads.
export const BriefMedia: CollectionConfig = {
  slug: 'brief-media', versions: false, upload: true,
  access: { read: () => false, create: () => false, update: () => false, delete: () => false },
  fields: [{ name: 'customer', type: 'relationship', relationTo: 'users', required: true }],
}
