import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useChatViewport } from './useChatViewport'
afterEach(() => { cleanup(); vi.unstubAllGlobals() })
it('resizes the mobile chat with the keyboard viewport and removes listeners on unmount', () => {
  const viewport = new EventTarget() as EventTarget & { height: number }
  viewport.height = 700
  const remove = vi.spyOn(viewport, 'removeEventListener')
  vi.stubGlobal('visualViewport', viewport)
  vi.stubGlobal('innerWidth', 360)
  const hook = renderHook(useChatViewport)
  expect(hook.result.current).toEqual({ height: 584 })
  act(() => { viewport.height = 400; viewport.dispatchEvent(new Event('resize')) })
  expect(hook.result.current).toEqual({ height: 284 })
  act(() => { vi.stubGlobal('innerWidth', 1200); window.dispatchEvent(new Event('resize')) })
  expect(hook.result.current).toBeUndefined()
  hook.unmount()
  expect(remove).toHaveBeenCalledWith('resize', expect.any(Function))
  expect(remove).toHaveBeenCalledWith('scroll', expect.any(Function))
})
