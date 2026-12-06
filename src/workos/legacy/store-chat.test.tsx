import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ persist: vi.fn(), snapshot: vi.fn() }))
vi.mock('@/workos/actions/snapshot', () => ({ getAppSnapshot: mocks.snapshot }))
vi.mock('@/workos/actions/conversation', () => ({ persistConversationTurn: mocks.persist }))
vi.mock('@/workos/actions/resources', () => ({ recommendResourcesForChat: async () => [] }))
import { StoreProvider, useStore } from './store'

afterEach(cleanup)

it('applies a handoff and its notification once after retrying a saved chat turn', async () => {
  mocks.snapshot.mockResolvedValue({ authenticated: false })
  mocks.persist.mockRejectedValueOnce(new Error('Response lost'))
    .mockResolvedValue({ ok: true, message: { id: 'saved-message', text: 'Cho tôi nói chuyện với người thật' }, assistantId: 'saved-reply' })
  const { result } = renderHook(() => useStore(), { wrapper: StoreProvider })
  await waitFor(() => expect(result.current.appLoading).toBe(false))
  act(() => result.current.reset())
  const send = () => result.current.send('Cho tôi nói chuyện với người thật', 'same-draft')
  const countNotifications = () => result.current.db.notifs.filter(row => row.id === 'chat:saved-message').length
  await act(async () => { await expect(send()).rejects.toThrow('Response lost') })
  expect(countNotifications()).toBe(0)
  await act(async () => { await Promise.all([send(), send()]) })
  expect(mocks.persist).toHaveBeenCalledTimes(2)
  expect(mocks.persist.mock.calls[0]).toEqual(mocks.persist.mock.calls[1])
  expect(result.current.db.threads.flatMap(thread => thread.messages).filter(message => message.id === 'saved-message')).toHaveLength(1)
  expect(countNotifications()).toBe(1)
})
