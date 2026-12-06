import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { resolve } from 'node:path'

const disk = vi.hoisted(() => ({ files: new Map<string, string>(), time: 1, renames: 0, failRename: false }))
vi.mock('node:fs', () => {
  const api = {
  existsSync: (path: string) => disk.files.has(path),
  mkdirSync: vi.fn(),
  readFileSync: (path: string) => { const value = disk.files.get(path); if (value === undefined) throw new Error('Missing file'); return value },
  writeFileSync: (path: string, value: string) => { disk.files.set(path, value) },
  statSync: () => ({ mtimeMs: disk.time }),
  renameSync: (from: string, to: string) => {
    if (disk.failRename) throw new Error('Disk unavailable')
    disk.files.set(to, disk.files.get(from)!); disk.files.delete(from); disk.time++; disk.renames++
  },
  }
  return { ...api, default: api }
})
const path = resolve(process.cwd(), '.data/workos-db.json')
const pending = { order: 'o1', version: 1, stage: 'client', status: 'pending', dueAt: null }
const row = (collection: string, id: string, data: Record<string, unknown>) => ({ collection, id, data, created_at: '2026-12-04T00:00:00Z', updated_at: '2026-12-04T00:00:00Z' })
const read = () => JSON.parse(disk.files.get(path)!) as { docs: { collection: string; id: string; data: Record<string, unknown> }[] }
const decision = (value: string, note = '') => ({ p_round: 'r1', p_expected: { id: 'r1', ...pending }, p_actor: 'c1', p_decision: value, p_note: note })
async function backend() { return (await import('./local-backend.server')).getBackendAdmin() }

beforeEach(() => {
  vi.resetModules(); vi.stubEnv('VITEST', ''); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')
  disk.files.clear(); disk.time = 1; disk.renames = 0; disk.failRename = false
  disk.files.set(path, JSON.stringify({ docs: [
    row('orders', 'o1', { version: 1, customer: 'c1', status: 'active', jobState: 'client_review', includedRevisions: 1, extraRevisions: 0, usedRevisions: 0, total: 100, paid: 50, events: [] }),
    row('review-rounds', 'r1', pending),
    row('review-comments', 'legacy', { order: 'o1', version: 1, text: 'Legacy note' }),
  ], globals: [], authUsers: [], secret: 'test-only' }))
})
afterEach(() => { vi.unstubAllEnvs() })

it('saves one complete transaction for concurrent equal decisions', async () => {
  const db = await backend()
  const results = await Promise.all([db.rpc('workos_decide_review_round', decision('changes_requested')), db.rpc('workos_decide_review_round', decision('changes_requested'))])
  expect(results.map(r => r.error)).toEqual([null, null])
  const order = read().docs.find(r => r.collection === 'orders')!.data
  expect(order.usedRevisions).toBe(1)
  expect(order.events).toHaveLength(2)
  expect(order.events).toEqual(expect.arrayContaining([expect.objectContaining({ kind: 'commercial_stage', stage: 'production' })]))
  expect(disk.renames).toBe(1)
})
it('rejects the conflicting concurrent decision and writes one minor comment', async () => {
  const db = await backend()
  const results = await Promise.all([db.rpc('workos_decide_review_round', decision('approved_with_changes', 'Sửa màu')), db.rpc('workos_decide_review_round', decision('changes_requested'))])
  expect(results[0].error).toBeNull()
  expect(results[1].error.message).toContain('quyết định khác')
  const comments = read().docs.filter(r => r.collection === 'review-comments')
  expect(comments).toHaveLength(2)
  expect(comments.find(r => r.id === 'legacy')!.data).not.toHaveProperty('round')
  expect(comments.find(r => r.id !== 'legacy')!.data).toMatchObject({ round: 'r1', text: 'Sửa màu' })
  expect(read().docs.find(r => r.collection === 'orders')!.data.usedRevisions).toBe(0)
  expect(disk.renames).toBe(1)
})
it('keeps both live cache and disk unchanged when atomic publication fails', async () => {
  const db = await backend()
  const before = disk.files.get(path)
  disk.failRename = true
  expect((await db.rpc('workos_decide_review_round', decision('approved_with_changes', 'Sửa màu'))).error.message).toContain('Disk unavailable')
  expect(disk.files.get(path)).toBe(before)
  disk.failRename = false
  expect((await db.rpc('workos_decide_review_round', decision('approved_with_changes', 'Sửa màu'))).error).toBeNull()
  expect(read().docs.filter(r => r.collection === 'review-comments')).toHaveLength(2)
  expect(disk.renames).toBe(1)
})
it('requires QC and current version to open the client stage', async () => {
  const db = await backend()
  expect((await db.rpc('workos_open_review_round', { p_order: 'o1', p_version: 1, p_stage: 'client', p_actor: 's1' })).error.message).toContain('QC chưa duyệt')
  expect(disk.renames).toBe(0)
})
it('rejects a stale expected document without partial writes', async () => {
  const db = await backend()
  const before = disk.files.get(path)
  expect((await db.rpc('workos_decide_review_round', { ...decision('approved'), p_expected: { ...pending, note: 'Stale' } })).error.message).toContain('vừa thay đổi')
  expect(disk.files.get(path)).toBe(before)
  expect(disk.renames).toBe(0)
})
