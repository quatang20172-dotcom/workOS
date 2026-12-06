import { beforeEach, expect, it, vi } from 'vitest'
import { defaultWorkflow } from '@/workos/lib/workflow'
import { createWorkflowRun } from '../collections/workflow-policy'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), read: vi.fn(), write: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
vi.mock('../collections/workflow-storage.server', () => ({
  readWorkflowDocument: m.read, writeWorkflowDocument: m.write, serializeWorkflow: (work: () => Promise<unknown>) => work(),
}))
import { getWorkflowTemplates, getOrderWorkflow, saveWorkflowTemplate } from './workflow'

beforeEach(() => {
  vi.resetAllMocks()
  m.currentUser.mockResolvedValue({ id: 'u', collection: 'users', role: 'specialist', permissions: ['work.read'] })
  m.read.mockResolvedValue(null)
  m.find.mockImplementation(async ({ collection }) => ({ docs: collection === 'orders' ? [{ id: 'o', code: 'AIS-1', customer: 'c' }] : [] }))
})
it('allows a work reader to inspect templates and denies template writes', async () => {
  expect((await getWorkflowTemplates()).canConfigure).toBe(false)
  await expect(saveWorkflowTemplate({ template: defaultWorkflow(), expectedVersion: 0 })).rejects.toThrow('quyền')
  expect(m.write).not.toHaveBeenCalled()
})
it('allows settings.manage without requiring services.manage', async () => {
  m.currentUser.mockResolvedValue({ id: 'u', collection: 'users', role: 'specialist', permissions: ['settings.manage'] })
  expect((await getWorkflowTemplates()).canConfigure).toBe(true)
  await saveWorkflowTemplate({ template: defaultWorkflow(), expectedVersion: 0 })
  expect(m.write).toHaveBeenCalledWith('templates', null, expect.objectContaining({ versions: expect.any(Array) }))
})
it('projects only safe customer step names and strips internal execution evidence', async () => {
  m.currentUser.mockResolvedValue({ id: 'c', collection: 'users', role: 'customer' })
  const template = defaultWorkflow(); template.name = 'private-template'
  template.steps = template.steps.map(step => ({ ...step, name: 'private-step', instructions: 'private-instructions' }))
  const run = createWorkflowRun(template)
  Object.assign(run.stepRuns[0], { status: 'done', actor: 'private-actor', cost: 900, error: 'private-error', outputRef: 'private-output', rejectionReason: 'private-reason' })
  m.read.mockResolvedValue({ run })
  const result = await getOrderWorkflow('AIS-1')
  expect(result.run?.steps[0].name).toBe('Studio kiểm tra')
  expect(result.run?.templateName).toBe('Tiến độ của bạn')
  expect(JSON.stringify(result)).not.toContain('private-')
  expect(result.run?.stepRuns[0].cost).toBeUndefined()
  expect(m.find).not.toHaveBeenCalledWith(expect.objectContaining({ collection: 'agent-runs' }))
})
it('keeps customer order ownership checks on the server', async () => {
  m.currentUser.mockResolvedValue({ id: 'other', collection: 'users', role: 'customer' })
  await expect(getOrderWorkflow('AIS-1')).rejects.toThrow('Không tìm thấy')
  expect(m.read).not.toHaveBeenCalled()
})

it('appends template versions and rejects a stale save without overwriting history', async () => {
  m.currentUser.mockResolvedValue({ id: 'u', collection: 'users', role: 'specialist', permissions: ['settings.manage'] })
  let document: Record<string, unknown> | null = null
  m.read.mockImplementation(async () => structuredClone(document))
  m.write.mockImplementation(async (_id, _expected, next) => { document = structuredClone(next) })
  const template = defaultWorkflow()
  await saveWorkflowTemplate({ template, expectedVersion: 0 })
  await saveWorkflowTemplate({ template: { ...template, name: 'Updated', versionNote: 'Rename' }, expectedVersion: 1 })
  expect(document).toMatchObject({ versions: [expect.objectContaining({ version: 1, name: template.name }), expect.objectContaining({ version: 2, name: 'Updated' })] })
  m.write.mockClear()
  await expect(saveWorkflowTemplate({ template, expectedVersion: 1 })).rejects.toThrow('thay đổi')
  expect(m.write).not.toHaveBeenCalled()
})
