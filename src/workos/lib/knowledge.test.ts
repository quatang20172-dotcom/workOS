import { expect, it } from 'vitest'
import { chunkKnowledge, citedKnowledgeIds, retrieveKnowledge, type KnowledgeSource } from './knowledge'
const source = (id: string, extra: Partial<KnowledgeSource> = {}): KnowledgeSource => ({ id, rootId: id, version: 1, scope: 'studio', ownerId: 'studio', agentIds: [], kind: 'text', title: 'Giá cà phê', body: 'Cà phê giá 30000 đồng', status: 'approved', createdBy: 'admin', updatedAt: '2026-12-05', chunks: chunkKnowledge(id, 'Cà phê giá 30000 đồng'), ...extra })
it('chunks with bounded size, overlap and stable indexes', () => {
  const chunks = chunkKnowledge('s', 'a'.repeat(1700))
  expect(chunks.map(c => c.text.length)).toEqual([800, 800, 340])
  expect(chunks[1]).toMatchObject({ sourceId: 's', idx: 1, tokensApprox: 200 })
  expect(chunkKnowledge('s', ' ')).toEqual([])
})
it('filters customer, brand and agent before scoring even with identical keywords', () => {
  const docs = [source('studio'), source('own', { scope: 'customer', ownerId: 'a', customerId: 'a' }), source('foreign', { scope: 'customer', ownerId: 'b', customerId: 'b' }), source('brand', { scope: 'brand', ownerId: 'ba', customerId: 'a' }), source('other-brand', { scope: 'brand', ownerId: 'bb', customerId: 'a' }), source('attached', { agentIds: ['writer'] }), source('pending', { status: 'proposed' })]
  expect(retrieveKnowledge(docs, 'ca phe', { customerId: 'a', brandId: 'ba', agentId: 'writer' }, 10).map(h => h.sourceId).sort()).toEqual(['attached', 'brand', 'own', 'studio'])
  expect(retrieveKnowledge(docs, 'ca phe', {}, 10).map(h => h.sourceId)).toEqual(['studio'])
})
it('uses latest approved version and never resurrects archived heads', () => {
  const first = source('v1', { rootId: 'r' })
  const second = source('v2', { rootId: 'r', version: 2 })
  expect(retrieveKnowledge([first, second], 'giá', {}).map(h => h.sourceId)).toEqual(['v2'])
  expect(retrieveKnowledge([first, { ...second, status: 'archived' }], 'giá', {})).toEqual([])
  expect(retrieveKnowledge([first, { ...second, status: 'proposed' }], 'giá', {}).map(h => h.sourceId)).toEqual(['v1'])
})
it('bounds results, returns no irrelevant chunks and accepts only retrieved citations', () => {
  const hits = retrieveKnowledge([source('s')], 'cà phê', {})
  expect(citedKnowledgeIds('[source:s] [source:foreign] [source:s]', hits)).toEqual(['s'])
  expect(retrieveKnowledge([source('s')], 'xyz', {})).toEqual([])
  expect(retrieveKnowledge([source('s')], 'giá', {}, 0)).toEqual([])
})
