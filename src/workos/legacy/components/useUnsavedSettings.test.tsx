import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useUnsavedSettings } from './useUnsavedSettings'
function Form({ dirty }: { dirty: boolean }) { useUnsavedSettings(dirty); return <a href="#/admin/other">Rời trang</a> }
afterEach(() => { cleanup(); vi.restoreAllMocks() })
it('warns before unload and cancels link navigation only while dirty', () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  const view = render(<Form dirty />)
  expect(fireEvent.click(view.getByText('Rời trang'))).toBe(false)
  expect(confirm).toHaveBeenCalledTimes(1)
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  expect(event.defaultPrevented).toBe(true)
  view.rerender(<Form dirty={false} />)
  const clean = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(clean)
  expect(clean.defaultPrevented).toBe(false)
})
it('guards browser hash changes and preserves the current draft route when canceled', () => {
  window.history.replaceState(null, '', '#/admin/cai-dat/bao-gia')
  vi.spyOn(window, 'confirm').mockReturnValue(false)
  render(<Form dirty />)
  window.history.replaceState(null, '', '#/admin/other')
  window.dispatchEvent(new HashChangeEvent('hashchange'))
  expect(window.location.hash).toBe('#/admin/cai-dat/bao-gia')
})
