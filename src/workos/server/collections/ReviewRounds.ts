import type { CollectionConfig } from '../payload-lite'

// Dedicated actions must authorize the order and stage before accessing rounds.
export const ReviewRounds: CollectionConfig = {
  slug: 'review-rounds',
  versions: false,
  access: {
    read: () => false,
    create: () => false,
    update: () => false,
    delete: () => false,
  },
  fields: [
    { name: 'acceptance', type: 'json', access: { read: () => false, create: () => false, update: () => false } },
    { name: 'acceptanceHash', type: 'text', access: { read: () => false, create: () => false, update: () => false } },
    { name: 'reviewLink', type: 'json', access: { read: () => false, create: () => false, update: () => false } },
    { name: 'guestDecisionNonce', type: 'text', access: { read: () => false, create: () => false, update: () => false } },
    { name: 'order', type: 'relationship', relationTo: 'orders', required: true, index: true },
    { name: 'version', type: 'number', required: true, min: 1 },
    { name: 'stage', type: 'select', required: true, options: ['internal_qc', 'client'] },
    { name: 'status', type: 'select', required: true, defaultValue: 'pending', options: ['pending', 'approved', 'approved_with_changes', 'changes_requested'] },
    { name: 'decidedBy', type: 'relationship', relationTo: 'users' },
    { name: 'decidedAt', type: 'date' },
    { name: 'note', type: 'textarea' },
    { name: 'dueAt', type: 'date' },
    { name: 'minorChangesStatus', type: 'select', options: ['pending_studio', 'accepted'] },
    { name: 'remindedAt', type: 'date' },
  ],
}
