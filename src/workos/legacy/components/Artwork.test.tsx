import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { Artwork } from './Artwork'
afterEach(cleanup)
it.each(['logo', 'post', 'video', 'landing'])('labels %s as an illustration rather than a real delivery', service => {
  render(<Artwork service={service} brand="" v={1} />)
  expect(screen.getByRole('img').getAttribute('aria-label')).toContain('Hình minh họa')
  expect(screen.getByRole('img').getAttribute('aria-label')).toContain('Thương hiệu')
})
it.each([['custom-service', 1], ['logo', NaN], ['video', 0], ['post', 1.5], ['landing', Infinity]] as const)('shows an honest fallback for %s, version %s', (service, v) => {
  render(<Artwork service={service} brand="Studio" v={v} />)
  expect(screen.queryByRole('img')).toBeNull()
  expect(screen.getByRole('status').textContent).toContain('Chưa có hình minh họa')
})
