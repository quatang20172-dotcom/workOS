import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { readReviewDraft, useReviewDraft } from './useReviewDraft'
afterEach(() => { cleanup(); sessionStorage.clear(); vi.useRealTimers() })
it('debounces edits, survives reload and does not resurrect drafts after sending', () => {
  vi.useFakeTimers()
  const { result, rerender, unmount } = renderHook(({ text }) => useReviewDraft('review:test', text), { initialProps: { text: 'one' } })
  rerender({ text: 'two' })
  expect(sessionStorage.getItem('review:test')).toBeNull()
  act(() => { vi.advanceTimersByTime(500) })
  expect(readReviewDraft('review:test')).toBe('two')
  expect(result.current.status).toBe('saved')
  act(() => result.current.clear())
  unmount()
  expect(readReviewDraft('review:test')).toBeUndefined()
})
