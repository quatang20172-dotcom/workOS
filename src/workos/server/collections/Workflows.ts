import type { CollectionConfig } from '../payload-lite'

// Dedicated actions authorize every read/write; no generic client access.
export const Workflows: CollectionConfig = {
  slug: 'workflows',
  access: { read: () => false, create: () => false, update: () => false, delete: () => false },
  fields: [{ name: 'value', type: 'json' }],
}
