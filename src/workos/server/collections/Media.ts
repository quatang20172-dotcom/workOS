import type { CollectionConfig } from '@/workos/server/payload-lite'
import { permitted } from '@/workos/server/appAccess'

export const Media: CollectionConfig = {
  slug: 'media',
  access: { create: permitted('services.manage'), delete: permitted('services.manage'), read: () => true, update: permitted('services.manage') },
  fields: [{ name: 'alt', type: 'text' }],
  upload: { mimeTypes: ['image/*'] },
}
