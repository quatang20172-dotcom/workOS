import type { CollectionConfig } from '../payload-lite'
export const AgentImprovements: CollectionConfig = {
  slug: 'agent-improvements',
  access: { read: () => false, create: () => false, update: () => false, delete: () => false },
  fields: [{ name: 'state', type: 'json' }],
}
