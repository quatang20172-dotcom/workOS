import { afterEach, expect, it, vi } from 'vitest'
import { resolve } from 'node:path'
import { seedAcceptance } from './seed'

const disk = vi.hoisted(() => ({ files: new Map<string, string | Uint8Array>(), time: 1 }))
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
      const value = disk.files.get(from)
      if (value === undefined) throw new Error('Missing staged database')
      disk.files.set(to, value)
      disk.files.delete(from)
      disk.time++
    },
  }
  return { ...api, default: api }
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

it('blocks new workforce runs after the admin saves the agent and Studio USD caps', async () => {
  vi.resetModules()
  vi.stubEnv('VITEST', '')
  vi.stubEnv('SUPABASE_SERVICE_ROLE_KEY', '')
  vi.stubEnv('AGENTRUN_MAX_COST_USD', '1')
  disk.files.clear()
  disk.time = 1
  const root = resolve(process.cwd(), 'src/test/acceptance/.tmp-ra1b')
  vi.spyOn(process, 'cwd').mockReturnValue(root)
  const { actions, as, db } = await seedAcceptance()
  const { registry } = await import('@/workos/server/registry')
  const adminSettings = registry.adminSettings as unknown as typeof import('@/workos/server/actions/adminSettings')
  const runtime = { id: 'ra1b-cloud', name: 'AgentRun acceptance', kind: 'agentrun', status: 'connected', createdAt: new Date().toISOString() }
  expect((await db.from('app_docs').upsert({ collection: 'runtime-configs', id: runtime.id, data: runtime })).error).toBeNull()
  const send = vi.fn().mockRejectedValue(new Error('Unexpected provider call'))
  vi.stubGlobal('fetch', send)

  const expected = (await as('admin', () => adminSettings.getAdminSettings())).sections['ai-chi-phi']
  const values = { ...expected, monthlyAiBudgetUsd: .5, aiHardStop: true }
  expect(await as('admin', () => adminSettings.saveAdminSettings({ section: 'ai-chi-phi', expected, values })))
    .toMatchObject({ sections: { 'ai-chi-phi': { monthlyAiBudgetUsd: .5, aiHardStop: true } } })
  const agentInput = { name: 'RA1B Agent', instructions: 'Draft a brief', runtime: runtime.id, remoteAgentId: 'ra1b-agent' }
  const agent = await as('admin', () => actions.modules.saveAgentConfig({ ...agentInput, monthlyCostLimitUsd: .75 }))
  const run = { agent: agent.id, input: 'Draft a launch brief.' }
  await expect(as('admin', () => actions.modules.runAgent(run))).rejects.toMatchObject({ status: 429, message: expect.stringContaining('hạn mức chi phí USD') })

  await as('admin', () => actions.modules.saveAgentConfig({ ...agentInput, id: agent.id, monthlyCostLimitUsd: 0 }))
  await expect(as('admin', () => actions.modules.runAgent(run))).rejects.toMatchObject({ status: 429, message: expect.stringContaining('trần Studio') })
  expect((await db.from('app_docs').select('id').eq('collection', 'agent-runs')).data).toEqual([])
  expect(send).not.toHaveBeenCalled()
}, 30_000)
