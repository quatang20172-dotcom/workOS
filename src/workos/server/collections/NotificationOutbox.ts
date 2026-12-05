import type { CollectionConfig } from '../payload-lite'

// Only dedicated, authenticated actions and the server worker may access this collection.
export const NotificationOutbox: CollectionConfig = {
  slug: 'notification-outbox', versions: false,
  access: { read: () => false, create: () => false, update: () => false, delete: () => false },
  fields: ['event', 'job', 'recipient', 'channel', 'status', 'attempts', 'lastError', 'nextAttemptAt', 'providerId', 'test', 'retryable', 'firstAttemptAt'].map(name => ({ name, type: 'json' })).concat([{ name: 'payload', type: 'json' }]),
}
