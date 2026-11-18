import type { CollectionConfig } from '@/workos/server/payload-lite'
import { permitted } from '@/workos/server/appAccess'

export const Plans: CollectionConfig = {
  slug: 'plans',
  admin: {
    group: 'AI Studio',
    useAsTitle: 'name',
    defaultColumns: ['code', 'name', 'price', 'creditAmount', 'active'],
  },
  access: {
    create: permitted('services.manage'),
    delete: permitted('services.manage'),
    read: () => true,
    update: permitted('services.manage'),
  },
  hooks: {


  },
  fields: [
    { name: 'code', type: 'text', required: true, unique: true, index: true },
    { name: 'name', type: 'text', required: true },
    { name: 'price', type: 'number', required: true, min: 0 },
    { name: 'creditAmount', type: 'number', required: true, min: 0 },
    { name: 'parallelJobs', type: 'number', required: true, min: 1 },
    { name: 'active', type: 'checkbox', defaultValue: true },
    { name: 'perks', type: 'array', required: true, fields: [{ name: 'label', type: 'text', required: true }] },
  ],
  versions: false,
}
