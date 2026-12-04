import { expect, it, vi } from 'vitest'
vi.mock('@/workos/actions/brief', () => ({ uploadBriefMedia: vi.fn(), getBriefMediaUrl: vi.fn() }))
import { renderToStaticMarkup } from 'react-dom/server'
import { BriefSummary } from './BriefFields'

it('renders legacy quotes and orders without structured answers', () => {
  const html = renderToStaticMarkup(<BriefSummary fallback="Legacy brief content" />)
  expect(html).toContain('Legacy brief content')
})
it('renders frozen labels and choice labels from the submitted form', () => {
  const html = renderToStaticMarkup(<BriefSummary fallback="Old text" form={{ version: 1, fields: [{ key: 'style', label: 'Phong cách', type: 'single_choice', required: true, options: [{ value: 'minimal', label: 'Tối giản' }] }] }} answers={{ style: 'minimal' }} />)
  expect(html).toContain('Phong cách')
  expect(html).toContain('Tối giản')
  expect(html).not.toContain('Old text')
})
