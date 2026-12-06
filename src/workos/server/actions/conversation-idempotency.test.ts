import { beforeEach, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findByID: vi.fn(), create: vi.fn(), update: vi.fn(), notify: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: mocks.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => mocks }))
vi.mock('@/workos/actions/resources', () => ({ recommendResourcesForChat: async () => [] }))
vi.mock('../notification-action-hooks.server', () => ({ recordNotificationEvents: mocks.notify }))
import { APIError } from '../payload-lite'
import { persistConversationTurn, persistStaffMessage } from './conversation'

type Row = { id: string; sender?: string; code?: string } & Record<string, unknown>
const rows: Record<string, Row[]> = {}
let lostResponseFor: string | undefined

beforeEach(() => {
  vi.resetAllMocks()
  Object.assign(rows, { conversations: [{ id: 'conversation', customer: 'customer' }], messages: [], quotes: [], services: [{ id: 'logo' }] })
  lostResponseFor = undefined
  mocks.currentUser.mockResolvedValue({ id: 'customer', collection: 'users', role: 'customer' })
  mocks.find.mockImplementation(async ({ collection, where }: { collection: string; where?: { code?: { equals: string } } }) => ({ docs: (rows[collection] ?? []).filter(row => !where?.code || collection === 'services' || row.code === where.code.equals) }))
  mocks.findByID.mockImplementation(async ({ collection, id }: { collection: string; id: string }) => {
    const row = rows[collection].find(item => item.id === id)
    if (!row) throw new APIError('Not Found', 404)
    return row
  })
  mocks.create.mockImplementation(async ({ collection, data }: { collection: string; data: Row }) => {
    const row = { ...data, id: data.id ?? `${collection}-${rows[collection].length}` }
    rows[collection].push(row)
    if (lostResponseFor && row.sender === lostResponseFor) {
      lostResponseFor = undefined
      throw new Error('Response lost after write')
    }
    return row
  })
})

it('returns the saved turn on retry without creating a second quote, message or notification', async () => {
  const turn = { clientText: 'Gửi báo giá', assistantText: 'Báo giá đã sẵn sàng', clientMessageId: 'same-draft', quote: { serviceCode: 'logo', brand: 'Studio', brief: 'Logo', options: [], rush: false } }
  lostResponseFor = 'client'
  await expect(persistConversationTurn(turn)).rejects.toThrow('Response lost')
  await expect(persistConversationTurn(turn)).resolves.toMatchObject({ ok: true, message: { id: rows.messages.find(row => row.sender === 'client')?.id, text: turn.clientText } })
  expect(rows.messages.filter(row => row.sender === 'client')).toHaveLength(1)
  expect(rows.messages.filter(row => row.sender === 'assistant')).toHaveLength(1)
  expect(rows.quotes).toHaveLength(1)
  expect(mocks.notify).toHaveBeenCalledTimes(1)
  expect(mocks.update).toHaveBeenCalledTimes(1)
})

it('recovers a partial assistant write without creating the reply twice', async () => {
  const turn = { clientText: 'Xin chào', assistantText: 'Studio chào bạn', clientMessageId: 'partial' }
  lostResponseFor = 'assistant'
  await expect(persistConversationTurn(turn)).rejects.toThrow('Response lost')
  await expect(persistConversationTurn(turn)).resolves.toMatchObject({ ok: true, assistantId: rows.messages[0].id })
  expect(rows.messages.map(row => row.sender)).toEqual(['assistant', 'client'])
})

it('serializes concurrent customer and staff replays within one server process', async () => {
  const turn = { clientText: 'Xin chào', clientMessageId: 'double-submit' }
  const [first, second] = await Promise.all([persistConversationTurn(turn), persistConversationTurn(turn)])
  expect(first).toEqual(second)
  expect(rows.messages).toHaveLength(1)
  mocks.currentUser.mockResolvedValue({ id: 'staff', collection: 'users', role: 'admin' })
  const send = () => persistStaffMessage('customer', 'Studio chào bạn', undefined, 'double-submit')
  const [staffFirst, staffSecond] = await Promise.all([send(), send()])
  expect(staffFirst).toEqual(staffSecond)
  expect(rows.messages).toHaveLength(2)
  expect(rows.messages.map(row => row.sender)).toEqual(['client', 'owner'])
  expect(mocks.update).toHaveBeenCalledTimes(2)
})

it('returns the saved staff message after a response is lost', async () => {
  mocks.currentUser.mockResolvedValue({ id: 'staff', collection: 'users', role: 'admin' })
  lostResponseFor = 'owner'
  const send = () => persistStaffMessage('customer', 'Studio chào bạn', undefined, 'retry-staff')
  await expect(send()).rejects.toThrow('Response lost')
  await expect(send()).resolves.toMatchObject({ ok: true, message: { id: rows.messages[0].id } })
  expect(rows.messages).toHaveLength(1)
  expect(mocks.update).toHaveBeenCalledTimes(1)
})
