import type { CollectionConfig } from '@/workos/server/payload-lite'
import { permitted } from '@/workos/server/appAccess'

export const DigitalAssets: CollectionConfig = {
  slug: 'digital-assets',
  admin: {
    group: 'Kho tài nguyên',
    useAsTitle: 'filename',
  },
  access: {
    create: permitted('services.manage'),
    delete: permitted('services.manage'),
    read: permitted('services.manage'),
    update: permitted('services.manage'),
  },
  fields: [
    { name: 'label', type: 'text', required: true },
  ],
  upload: true,
  versions: false,
}
