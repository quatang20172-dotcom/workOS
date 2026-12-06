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
const stored = () => JSON.parse(disk.files.get(path)!) as { docs: { collection: string; id: string; data: Record<string, unknown> }[] }
async function payload() {
  const [{ Payload }, { Orders }] = await Promise.all([import('./payload-lite'), import('./collections/Orders')])
  return new Payload([Orders, { slug: 'order-assets', fields: [] }], [])
}
beforeEach(() => {
  vi.resetModules(); vi.stubEnv('VITEST', ''); vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')
  disk.files.clear(); disk.time = 1; disk.renames = 0; disk.failRename = false
  disk.files.set(path, JSON.stringify({ docs: [], globals: [], authUsers: [], secret: 'test-only' }))
})
afterEach(() => { vi.unstubAllEnvs() })

it('persists stage history through real collection hooks and local storage across reloads', async () => {
  let client = await payload()
  const created = await client.create({ collection: 'orders', overrideAccess: true, depth: 0, data: {
    id: 'q1-order', code: 'AIS-Q1', customer: 'c', service: 's', brand: 'Studio', brief: 'Brief',
    status: 'awaiting_deposit', jobState: 'queued', total: 100, paid: 0, includedRevisions: 1,
    dueAt: '2026-12-10T00:00:00.000Z',
  } })
  const stages = (events: unknown) => (events as { kind?: string; stage?: string }[]).filter(e => e.kind === 'commercial_stage').map(e => e.stage)
  expect(stages(created.events)).toEqual(['deposit'])
  for (const data of [
    { status: 'active', jobState: 'running' },
    { jobState: 'client_review' },
    { jobState: 'revision_requested' },
    { status: 'awaiting_final', jobState: 'accepted' },
    { status: 'completed', jobState: 'completed' },
  ]) await client.update({ collection: 'orders', id: created.id, data, overrideAccess: true, depth: 0 })
  const history = ['deposit', 'production', 'review', 'production', 'final', 'delivered']
  expect(stages(stored().docs.find(row => row.collection === 'orders')!.data.events)).toEqual(history)
  vi.resetModules()
  client = await payload()
  const reloaded = await client.findByID({ collection: 'orders', id: created.id, overrideAccess: true, depth: 0 })
  expect(stages(reloaded.events)).toEqual(history)
  const updated = await client.update({ collection: 'orders', id: created.id, data: {
    internalNote: 'Unrelated update', events: [{ kind: 'commercial_stage', stage: 'new', enteredAt: '2020-01-01T00:00:00Z' }],
  }, overrideAccess: true, depth: 0 })
  expect(stages(updated.events)).toEqual(history)
})
