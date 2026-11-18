import { expect, it } from 'vitest'
import { selectMemories, memoryContext, type AgentMemory } from './agent-memory'
const base: AgentMemory = { id: 'lesson', agent: 'writer', title: 'Quality', body: 'Use verified facts', status: 'approved', createdBy: 'owner', createdAt: '2026-11-13T00:00:00Z' }
it('only applies approved learning, not proposed, rejected or retired lessons', () => {
  expect(selectMemories(['proposed', 'rejected', 'retired'].map(status => ({ ...base, status: status as AgentMemory['status'] })), 'writer')).toEqual([])
  expect(selectMemories([base], 'writer').map(m => m.id)).toEqual(['lesson'])
})
it('isolates lessons by agent identity', () => { expect(selectMemories([base], 'other')).toEqual([]) })
it('never leaks customer lessons to an unscoped job or another customer', () => {
  const scoped = { ...base, customer: 'shop-a' }
  expect(selectMemories([scoped], 'writer')).toEqual([])
  expect(selectMemories([scoped], 'writer', 'shop-b')).toEqual([])
  expect(selectMemories([scoped], 'writer', 'shop-a')).toEqual([scoped])
})
it('supplies the actual approved correction in the runtime context', () => {
  expect(memoryContext(selectMemories([base], 'writer'))).toContain('Use verified facts')
  expect(memoryContext([])).toBe('')
})
it('ranks relevant reviewed lessons ahead of newer unrelated lessons', () => {
  const relevant = { ...base, id:'logo', title:'Logo brand', body:'Keep logo readable', createdAt:'2026-11-01T00:00:00Z' }
  expect(selectMemories([base,relevant],'writer',undefined,'logo brand')[0]?.id).toBe('logo')
})
import { parseConsolidation, mergeRetirements } from './agent-memory'
it('accepts only merges of two or more lessons from the reviewed scope', () => {
  const scope = [{ ...base, id: 'a' }, { ...base, id: 'b' }]
  const text = JSON.stringify({ merges: [{ sources: ['a', 'b', 'x'], title: 'Gộp', body: 'Dùng dữ kiện đã kiểm chứng', reason: 'trùng' }, { sources: ['a', 'a'], title: 'Một', body: 'Không hợp lệ' }] })
  expect(parseConsolidation(text, scope).map(m => m.sources)).toEqual([['a', 'b']])
  expect(parseConsolidation('not json', scope)).toEqual([])
})
it('retires only approved sources of the same agent and customer when a merge is approved', () => {
  const merged = { ...base, id: 'm', status: 'proposed' as const, mergeOf: ['a', 'b', 'c', 'd'] }
  const all = [{ ...base, id: 'a' }, { ...base, id: 'b', customer: 'shop-x' }, { ...base, id: 'c', agent: 'other' }, { ...base, id: 'd', status: 'rejected' as const }]
  expect(mergeRetirements(merged, all).map(m => m.id)).toEqual(['a'])
})
