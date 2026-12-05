import type { CollectionConfig } from '../payload-lite'

// Dedicated knowledge actions own authorization and immutable version transitions.
export const KnowledgeSources: CollectionConfig = {
  slug: 'knowledge-sources', versions: false,
  access: { read: () => false, create: () => false, update: () => false, delete: () => false },
  fields: [],
}

export const KnowledgeAnswers: CollectionConfig = {
  slug: 'knowledge-answers', versions: false,
  access: { read: () => false, create: () => false, update: () => false, delete: () => false },
  fields: [],
}
