import { beforeEach, expect, it, vi } from 'vitest'
import { resolve } from 'node:path'

const disk = vi.hoisted(() => ({ files: new Map<string, string>() }))
vi.mock('node:fs', () => {
  const api = {
    existsSync: (path: string) => disk.files.has(path),
    mkdirSync: vi.fn(),
    readFileSync: (path: string) => { const value = disk.files.get(path); if (value === undefined) throw new Error('Missing file'); return value },
    writeFileSync: (path: string, value: string) => { disk.files.set(path, value) },
    statSync: () => ({ mtimeMs: 1 }),
    renameSync: (from: string, to: string) => { disk.files.set(to, disk.files.get(from)!); disk.files.delete(from) },
  }
  return { ...api, default: api }
})
const path = resolve(process.cwd(), '.data/workos-db.json')
const row = (collection: string, id: string, data: Record<string, unknown>) => ({ collection, id, data, created_at: 'x', updated_at: 'x' })

beforeEach(() => {
  vi.resetModules(); vi.stubEnv('VITEST', ''); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')
  disk.files.clear()
  disk.files.set(path, JSON.stringify({ docs: [row('orders', 'a', { code: 'AIS-1', version: 2 }), row('orders', 'b', { code: 'AIS-2' })], globals: [], authUsers: [], secret: 's' }))
})

it('local app_docs filters understand data->> like PostgREST', async () => {
  const db = await (await import('./local-backend.server')).getBackendAdmin()
  const byCode = await db.from('app_docs').select('id,data').eq('collection', 'orders').eq('data->>code', 'AIS-1').range(0, 999)
  expect(byCode.data.map((r: { id: string }) => r.id)).toEqual(['a'])
  const byNumber = await db.from('app_docs').select('id,data').eq('collection', 'orders').eq('data->>version', '2').range(0, 999)
  expect(byNumber.data.map((r: { id: string }) => r.id)).toEqual(['a'])
  const missing = await db.from('app_docs').select('id,data').eq('collection', 'orders').eq('data->>version', '').range(0, 999)
  expect(missing.data).toEqual([])
})
