import { afterEach, expect, it, vi } from 'vitest'
import { RPC_TIMEOUT_MESSAGE, withReadTimeout } from './rpc.functions'

afterEach(() => { vi.useRealTimers() })

it('ends a hanging read with a retryable error and leaves writes untouched', async () => {
  vi.useFakeTimers()
  const hanging = new Promise<never>(() => undefined)
  const read = withReadTimeout('getOrderWorkflow', hanging, 1000)
  const write = withReadTimeout('runAgent', hanging, 1000)
  expect(write).toBe(hanging)
  const assertion = expect(read).rejects.toThrow(RPC_TIMEOUT_MESSAGE)
  await vi.advanceTimersByTimeAsync(1001)
  await assertion
  await expect(withReadTimeout('listKnowledgeSources', Promise.resolve(3), 1000)).resolves.toBe(3)
})
