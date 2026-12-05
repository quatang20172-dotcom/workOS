import type { CollectionConfig } from '../payload-lite'

// Internal JSONB documents; only dedicated server actions may read or write them.
const closed = { read: () => false, create: () => false, update: () => false, delete: () => false }
export const PasswordAttempts: CollectionConfig = {
  slug: 'password-attempts', access: closed, versions: false,
  fields: [{ name: 'startedAt', type: 'number' }, { name: 'count', type: 'number' }],
}
export const SecurityAudit: CollectionConfig = {
  slug: 'security-audit', access: closed, versions: false,
  fields: [
    { name: 'actor', type: 'text' }, { name: 'target', type: 'text' },
    { name: 'event', type: 'text' }, { name: 'outcome', type: 'text' },
  ],
}
