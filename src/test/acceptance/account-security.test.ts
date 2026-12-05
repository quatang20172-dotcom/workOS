import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { resolve } from 'node:path'
import { seedAcceptance } from './seed'

// Only the filesystem is replaced. Auth, collections, actions and RPC planners are real.
const disk = vi.hoisted(() => ({
  files: new Map<string, string | Uint8Array>(), time: 1, renames: 0, failRename: false,
}))
vi.mock('node:fs', () => {
  const api = {
    existsSync: (path: string) => disk.files.has(path),
    mkdirSync: vi.fn(),
    readFileSync: (path: string) => {
      const value = disk.files.get(path)
      if (value === undefined) throw new Error('Missing acceptance file')
      return value
    },
    writeFileSync: (path: string, value: string | Uint8Array) => { disk.files.set(path, value) },
    statSync: () => ({ mtimeMs: disk.time }),
    renameSync: (from: string, to: string) => {
      if (disk.failRename) throw new Error('Acceptance rename failure')
      const value = disk.files.get(from)
      if (value === undefined) throw new Error('Missing staged database')
      disk.files.set(to, value)
      disk.files.delete(from)
      disk.time++
      disk.renames++
    },
  }
  return { ...api, default: api }
})

type Row = { collection: string; id: string; data: Record<string, unknown> }
let fixture: Awaited<ReturnType<typeof seedAcceptance>>
let dbPath: string
const rows = (collection: string): Row[] => {
  const store = JSON.parse(String(disk.files.get(dbPath))) as { docs: Row[] }
  return store.docs.filter(row => row.collection === collection)
}
const snapshot = () => String(disk.files.get(dbPath))
beforeEach(async () => {
  vi.resetModules()
  vi.stubEnv('VITEST', '')
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')
  disk.files.clear()
  disk.time = 1
  disk.renames = 0
  disk.failRename = false
  // The backend's .data directory is private to this test and exists only in the mock.
  const root = resolve(process.cwd(), 'src/test/acceptance/.tmp-b13')
  vi.spyOn(process, 'cwd').mockReturnValue(root)
  dbPath = resolve(root, '.data/workos-db.json')
  fixture = await seedAcceptance()
}, 30000)
afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
})

// Full B13 scenario through registry actions and the real local password/document adapters.
it('changes credentials, forces a temporary password change, exports own data and handles deletion', async () => {
  const { actions: a, as, ids, db } = fixture
  const { registry } = await import('@/workos/server/registry')
  const data = registry.dataRequests as unknown as typeof import('@/workos/server/actions/dataRequests')
  const { localSignInWithPassword } = await import('@/workos/server/local-backend.server')
  const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
  expect(await as('customer', () => a.appAuth.changeOwnPassword({ current: 'wrong-password', next: 'Customer@new1' }))).toMatchObject({ ok: false })
  expect(await as('customer', () => a.appAuth.changeOwnPassword({ current: 'Khach@123456', next: 'short' }))).toMatchObject({ ok: false })
  expect(await as('customer', () => a.appAuth.changeOwnPassword({ current: 'Khach@123456', next: 'Khach@123456' }))).toMatchObject({ ok: false })
  expect(await as('customer', () => a.appAuth.changeOwnPassword({ current: 'Khach@123456', next: 'Customer@new1' }))).toEqual({ ok: true })
  expect(localSignInWithPassword({ email: 'khach@mocan.vn', password: 'Khach@123456' }).ok).toBe(false)
  expect(localSignInWithPassword({ email: 'khach@mocan.vn', password: 'Customer@new1' }).ok).toBe(true)
  await expect(as('restricted', () => a.appAuth.resetUserPassword({ userId: ids.customer }))).rejects.toThrow('không có quyền')
  const reset = await as('admin', () => a.appAuth.resetUserPassword({ userId: ids.customer }))
  expect(reset.temporaryPassword.length).toBeGreaterThanOrEqual(24)
  expect(rows('users').find(row => row.id === ids.customer)?.data.mustChangePassword).toBe(true)
  expect(snapshot()).not.toContain(reset.temporaryPassword)
  expect(await a.appAuth.localSignIn({ email: 'khach@mocan.vn', password: reset.temporaryPassword })).toMatchObject({ ok: true, mustChangePassword: true })
  await expect(as('customer', () => a.snapshot.getAppSnapshot())).rejects.toThrow('đổi mật khẩu tạm')
  await expect(as('customer', () => data.exportOwnData())).rejects.toThrow('đổi mật khẩu tạm')
  expect(await as('customer', () => a.appAuth.changeOwnPassword({ current: reset.temporaryPassword, next: 'Customer@final1' }))).toEqual({ ok: true })
  expect(localSignInWithPassword({ email: 'khach@mocan.vn', password: 'Customer@final1' }).ok).toBe(true)
  expect(localSignInWithPassword({ email: 'khach@mocan.vn', password: reset.temporaryPassword }).ok).toBe(false)
  expect(await a.appAuth.localSignIn({ email: 'khach@mocan.vn', password: 'Customer@final1' })).not.toMatchObject({ mustChangePassword: true })
  expect(JSON.stringify(await as('customer', () => a.snapshot.getAppSnapshot()))).not.toContain(reset.temporaryPassword)
  // Deliberately insert extra private fields in own and foreign documents to test projection.
  for (const collection of ['orders', 'quotes', 'brand-kits', 'credit-transactions']) {
    for (const [owner, marker] of [[ids.customer, 'Own record'], [ids.other, 'Foreign private record']]) {
      await db.from('app_docs').upsert({ collection, id: `${collection}-${owner}`, data: {
        customer: owner, code: marker, name: marker, text: marker, internalNote: 'Staff-only private note',
        passwordHash: 'Hidden credential hash', runtimeKey: 'Hidden runtime credential', status: 'active',
      } })
    }
  }
  const exported = await as('customer', () => data.exportOwnData())
  expect((exported.profile as Record<string, unknown>).id).toBe(ids.customer)
  expect(exported.orders).toHaveLength(1)
  expect(exported.quotes).toHaveLength(1)
  expect(exported.brandKits).toHaveLength(1)
  expect(JSON.stringify(exported)).not.toMatch(/Foreign private|Staff-only|Hidden|passwordHash|runtimeKey|mustChangePassword|permissions/)
  expect((await as('customer', () => data.listOwnDataRequests()))[0]).toMatchObject({ kind: 'export', status: 'done' })
  await expect(as('customer', () => data.requestAccountDeletion({ confirmation: 'yes' }))).rejects.toThrow('XÓA')
  const deletion = await as('customer', () => data.requestAccountDeletion({ confirmation: 'XÓA' }))
  expect(await as('customer', () => data.requestAccountDeletion({ confirmation: 'XÓA' }))).toEqual(deletion)
  expect(await as('other', () => data.listOwnDataRequests())).toEqual([])
  expect((await as('other', () => a.pendingWork.listPendingWork())).items.some(item => item.kind === 'data-request')).toBe(false)
  expect((await as('admin', () => a.pendingWork.listPendingWork())).items).toEqual(expect.arrayContaining([expect.objectContaining({ id: `data-request:${deletion.id}`, kind: 'data-request', customer: ids.customer })]))
  await expect(as('other', () => data.handleDataRequest({ id: deletion.id, status: 'done' }))).rejects.toThrow('không có quyền')
  await expect(as('admin', () => data.handleDataRequest({ id: deletion.id, status: 'rejected' }))).rejects.toThrow('lý do')
  await as('admin', () => data.handleDataRequest({ id: deletion.id, status: 'done', note: 'Reviewed retention obligations' }))
  expect((await as('admin', () => a.pendingWork.listPendingWork())).items.some(item => item.id === `data-request:${deletion.id}`)).toBe(false)
  expect((await as('customer', () => data.listOwnDataRequests())).find(row => row.id === deletion.id)?.status).toBe('done')
  await expect(as('admin', () => data.handleDataRequest({ id: deletion.id, status: 'rejected', note: 'Late response' }))).rejects.toThrow('đã được xử lý')
  expect(rows('users').some(row => row.id === ids.customer)).toBe(true)
  expect(rows('security-audit')).toEqual(expect.arrayContaining([expect.objectContaining({ data: expect.objectContaining({ actor: ids.admin, target: ids.customer, event: 'password-reset', outcome: 'succeeded' }) })]))
  expect(snapshot()).not.toMatch(/Customer@new1|Customer@final1/)
  expect(JSON.stringify(log.mock.calls)).not.toContain(reset.temporaryPassword)
}, 30000)

it('limits concurrent attempts to five per fifteen minutes and persists only counters', async () => {
  const { actions: a, as, ids } = fixture
  const responses = await Promise.allSettled(Array.from({ length: 6 }, () => as('customer', () => a.appAuth.changeOwnPassword({ current: 'wrong-password', next: 'Valid-new-password' }))))
  expect(responses.filter(result => result.status === 'fulfilled')).toHaveLength(5)
  const rejected = responses.find(result => result.status === 'rejected') as PromiseRejectedResult
  expect(String(rejected.reason)).toContain('5 lần')
  const counter = rows('password-attempts').find(row => row.id === ids.customer)!
  expect(counter.data.count).toBe(5)
  expect(snapshot()).not.toMatch(/wrong-password|Valid-new-password/)
  vi.spyOn(Date, 'now').mockReturnValue(Number(counter.data.startedAt) + 15 * 60_000 + 1)
  expect(await as('customer', () => a.appAuth.changeOwnPassword({ current: 'Khach@123456', next: 'Customer@after-window' }))).toEqual({ ok: true })
}, 30000)

it('protects admin targets and requires both customer data permissions', async () => {
  const { actions: a, as, ids, db } = fixture
  const profile = await db.from('app_docs').select('*').eq('collection', 'users').eq('id', ids.restricted).maybeSingle()
  await db.from('app_docs').upsert({ ...profile.data, data: { ...profile.data.data, permissions: ['team.manage'] } })
  await expect(as('restricted', () => a.appAuth.resetUserPassword({ userId: ids.admin }))).rejects.toThrow('không có quyền')
  await expect(as('restricted', () => a.appAuth.resetUserPassword({ userId: ids.customer }))).rejects.toThrow('không có quyền')
  const { registry } = await import('@/workos/server/registry')
  const data = registry.dataRequests as unknown as typeof import('@/workos/server/actions/dataRequests')
  const request = await as('customer', () => data.requestAccountDeletion({ confirmation: 'XÓA' }))
  for (const permissions of [['customers.read'], ['settings.manage'], ['customers.read', 'settings.manage']]) {
    await db.from('app_docs').upsert({ ...profile.data, data: { ...profile.data.data, permissions } })
    const pending = await as('restricted', () => a.pendingWork.listPendingWork())
    expect(pending.items.some(item => item.id === `data-request:${request.id}`)).toBe(permissions.length === 2)
  }
  await as('restricted', () => data.handleDataRequest({ id: request.id, status: 'rejected', note: 'Required financial retention' }))
  expect((await as('customer', () => data.listOwnDataRequests()))[0]).toMatchObject({ status: 'rejected', note: 'Required financial retention' })
}, 30000)

it('returns only configured support contact and preserves notification preferences in snapshots', async () => {
  const { actions: a, as, ids } = fixture
  const { getPayloadClient } = await import('@/workos/lib/payload')
  const payload = await getPayloadClient()
  expect(await a.appAuth.getPasswordSupport()).toEqual({ contact: '' })
  await payload.updateGlobal({ slug: 'studio-settings', data: { supportContact: 'Configured support channel' }, overrideAccess: true })
  expect(await a.appAuth.getPasswordSupport()).toEqual({ contact: 'Configured support channel' })
  expect(await as('customer', () => a.appAuth.getAccountSecurity())).toEqual({ authenticated: true, mustChangePassword: false })
  expect(await as('customer', () => a.appAuth.updateAppProfile({ businessName: 'Moc An', contact: 'Customer', notifications: { draft: false, payment: false, marketing: true } }))).toEqual({ ok: true })
  const result = await as('customer', () => a.snapshot.getAppSnapshot())
  expect(result).toMatchObject({ customer: { notifications: { draft: false, payment: false, marketing: true } } })
  // Generic profile writes cannot clear the password restriction.
  await as('admin', () => a.appAuth.resetUserPassword({ userId: ids.customer }))
  await payload.update({ collection: 'users', id: ids.customer, data: { mustChangePassword: false }, overrideAccess: true })
  expect(await as('customer', () => a.appAuth.getAccountSecurity())).toEqual({ authenticated: true, mustChangePassword: true })
}, 30000)
