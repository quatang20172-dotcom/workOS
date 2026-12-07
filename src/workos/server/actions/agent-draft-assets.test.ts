import { beforeEach, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findByID: vi.fn(), update: vi.fn(), delete: vi.fn(), signedUrl: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: mocks.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => mocks }))
import { discardAgentDraftAsset, getOrderAssetUrl, listOrderAssets, promoteAgentDraftAsset } from './delivery'

const customer = { id: 'c', collection: 'users', role: 'customer' }
const staff = { id: 's', collection: 'users', role: 'admin' }
const order = { id: 'o', code: 'DH-1', customer: 'c', status: 'active', jobState: 'client_review', version: 2, paid: 100, total: 100 }
const agentDraft = { id: 'ad', order: 'o', kind: 'agent-draft', version: 1, label: 'Agent · out/logo.png', filename: 'logo.png', mimeType: 'image/png', filesize: 3, storagePath: 'order-assets/ad/logo.png', origin: { path: 'out/logo.png' } }
const preview = { id: 'p', order: 'o', kind: 'preview', version: 1, label: 'Bản 1', filename: 'b.png', mimeType: 'image/png', filesize: 3, storagePath: 'x' }
beforeEach(() => {
  vi.clearAllMocks()
  mocks.find.mockImplementation(async ({ collection }: { collection: string }) => ({ docs: collection === 'orders' ? [order] : [agentDraft, preview] }))
  mocks.findByID.mockResolvedValue(agentDraft)
  mocks.signedUrl.mockResolvedValue('https://signed')
})
it('never lists or signs agent drafts for customers, even at an old version', async () => {
  mocks.currentUser.mockResolvedValue(customer)
  expect((await listOrderAssets('DH-1')).map(a => a.id)).toEqual(['p'])
  await expect(getOrderAssetUrl({ code: 'DH-1', asset: 'ad' })).rejects.toThrow('Không tìm thấy tệp')
  expect(mocks.signedUrl).not.toHaveBeenCalled()
})
it('shows agent drafts to staff with their run path', async () => {
  mocks.currentUser.mockResolvedValue(staff)
  expect((await listOrderAssets('DH-1')).find(a => a.id === 'ad')).toMatchObject({ kind: 'agent-draft', source: 'out/logo.png' })
})
it('promotes an agent draft to the next preview only during production, and lets staff discard it', async () => {
  mocks.currentUser.mockResolvedValue(staff)
  await expect(promoteAgentDraftAsset({ code: 'DH-1', asset: 'ad' })).rejects.toThrow('không ở bước sản xuất')
  mocks.find.mockImplementation(async ({ collection }: { collection: string }) => ({ docs: collection === 'orders' ? [{ ...order, jobState: 'running' }] : [] }))
  await promoteAgentDraftAsset({ code: 'DH-1', asset: 'ad' })
  expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ id: 'ad', data: expect.objectContaining({ kind: 'preview', version: 3, label: 'out/logo.png' }) }))
  await discardAgentDraftAsset({ code: 'DH-1', asset: 'ad' })
  expect(mocks.delete).toHaveBeenCalledWith(expect.objectContaining({ collection: 'order-assets', id: 'ad' }))
  mocks.currentUser.mockResolvedValue(customer)
  await expect(promoteAgentDraftAsset({ code: 'DH-1', asset: 'ad' })).rejects.toThrow()
})
