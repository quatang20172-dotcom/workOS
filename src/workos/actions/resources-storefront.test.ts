import { beforeEach, expect, it, vi } from 'vitest'

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }))
vi.mock('../rpc.functions', () => ({ rpc }))

import { getResourceStorefront } from './resources'

beforeEach(() => { rpc.mockReset() })

it('shares a concurrent public storefront request but does not retain its result', async () => {
  rpc.mockResolvedValue([])
  const first = getResourceStorefront()
  expect(getResourceStorefront()).toBe(first)
  expect(rpc).toHaveBeenCalledExactlyOnceWith('resources', 'getResourceStorefront', [])
  await first
  await getResourceStorefront()
  expect(rpc).toHaveBeenCalledTimes(2)
})

it('retries the storefront request after a rejection', async () => {
  rpc.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce([])
  await expect(getResourceStorefront()).rejects.toThrow('offline')
  await expect(getResourceStorefront()).resolves.toEqual([])
  expect(rpc).toHaveBeenCalledTimes(2)
})
