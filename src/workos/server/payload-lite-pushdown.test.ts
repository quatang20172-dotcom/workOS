import { beforeEach, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ rows: [] as Array<{ id: string; collection: string; data: Record<string, unknown> }>, filters: [] as Array<Array<[string, string]>> }))
vi.mock('./local-backend.server', () => ({
  isLocalBackendMode: () => false,
  getBackendAdmin: async () => ({
    from: () => {
      const eqs: Array<[string, string]> = []
      const builder = {
        select: () => builder,
        eq: (column: string, value: string) => { eqs.push([column, value]); return builder },
        range: async (from: number, to: number) => {
          m.filters.push([...eqs])
          const rows = m.rows.filter(row => eqs.every(([column, value]) => column === 'collection' ? row.collection === value : column === 'id' ? row.id === value
            : column.startsWith('data->>') ? row.data[column.slice(7)] != null && String(row.data[column.slice(7)]) === value : false))
          return { data: rows.slice(from, to + 1).map(row => ({ id: row.id, data: row.data })), error: null }
        },
      }
      return builder
    },
  }),
}))

import { Payload, pushdownEqualities, type CollectionConfig } from './payload-lite'

const rounds = { slug: 'review-rounds', fields: [
  { name: 'order', type: 'relationship', relationTo: 'orders' }, { name: 'version', type: 'number' },
  { name: 'stage', type: 'select' }, { name: 'tags', type: 'relationship', relationTo: 'tags', hasMany: true }, { name: 'meta', type: 'json' },
] } as unknown as CollectionConfig

beforeEach(() => { m.filters = []; m.rows = [] })

it('pushes only string equalities on declared scalar fields, including inside and', () => {
  expect(pushdownEqualities(rounds, { and: [{ order: { equals: 'o-1' } }, { stage: { equals: 'client' } }, { version: { equals: 2 } }] })).toEqual([['data->>order', 'o-1'], ['data->>stage', 'client']])
  expect(pushdownEqualities(rounds, { or: [{ order: { equals: 'o-1' } }, { stage: { equals: 'client' } }] })).toEqual([])
  expect(pushdownEqualities(rounds, { tags: { equals: 't' }, meta: { equals: 'x' }, 'meta.a': { equals: 'x' }, undeclared: { equals: 'x' }, stage: { not_equals: 'client' } })).toEqual([])
  expect(pushdownEqualities(rounds, { order: { equals: { id: 'o-2' } }, id: { equals: 'r-1' }, stage: { equals: '' } })).toEqual([['data->>order', 'o-2'], ['id', 'r-1']])
})

it('find filters in the database yet keeps the full in-memory where semantics', async () => {
  m.rows = [
    { id: 'r1', collection: 'review-rounds', data: { order: 'o-1', version: 1, stage: 'client' } },
    { id: 'r2', collection: 'review-rounds', data: { order: 'o-1', version: 2, stage: 'client' } },
    { id: 'r3', collection: 'review-rounds', data: { order: 'o-2', version: 2, stage: 'client' } },
  ]
  const payload = new Payload([rounds], [])
  const found = await payload.find({ collection: 'review-rounds', where: { and: [{ order: { equals: 'o-1' } }, { version: { equals: 2 } }] }, overrideAccess: true, depth: 0, limit: 0 })
  expect(found.docs.map((d: { id: string }) => d.id)).toEqual(['r2'])
  expect(m.filters[0]).toEqual([['collection', 'review-rounds'], ['data->>order', 'o-1']])
  const all = await payload.find({ collection: 'review-rounds', overrideAccess: true, depth: 0, limit: 0, sort: 'id' })
  expect(all.docs).toHaveLength(3)
})
