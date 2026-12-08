import { expect, it, vi } from 'vitest'
import { isChunkLoadError, loadChunk, reloadForNewBuild } from './chunk-reload'

const memory = () => { const map = new Map<string, string>(); return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => { map.set(k, v) } } }

it('recognises stale-build chunk failures only', () => {
  expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: https://x/assets/JobDetail-abc.js'))).toBe(true)
  expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true)
  expect(isChunkLoadError(new Error('Không tìm thấy đơn hàng.'))).toBe(false)
})

it('reloads at most once a minute', () => {
  const storage = memory(), reload = vi.fn()
  expect(reloadForNewBuild(storage, reload, 1_000_000)).toBe(true)
  expect(reloadForNewBuild(storage, reload, 1_030_000)).toBe(false)
  expect(reloadForNewBuild(storage, reload, 1_070_000)).toBe(true)
  expect(reload).toHaveBeenCalledTimes(2)
})

it('passes through successful loads and non-chunk errors', async () => {
  await expect(loadChunk(async () => 'ok')).resolves.toBe('ok')
  await expect(loadChunk(async () => { throw new Error('boom') })).rejects.toThrow('boom')
})
