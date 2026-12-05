import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { CountBadge, HubPage } from './ui'

afterEach(cleanup)
describe('Hub navigation', () => {
  it('hides zero counts', () => {
    const { container } = render(<CountBadge count={0} />)
    expect(container.textContent).toBe('')
  })
  it('links tabs to the URL and exposes the active tab and positive count', () => {
    render(<HubPage title="Cần xử lý" hasPageHeading={false} base="#/admin/hop-thu" value="duyet" tabs={[
      { slug: 'viec-cho', label: 'Việc chờ', count: 0 },
      { slug: 'duyet', label: 'Duyệt QC', count: 2 },
    ]}><p>Nội dung màn hiện có</p></HubPage>)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Cần xử lý')
    const active = screen.getByRole('link', { name: 'Duyệt QC 2' })
    expect(active.getAttribute('href')).toBe('#/admin/hop-thu/duyet')
    expect(active.getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'Việc chờ' }).textContent).not.toContain('0')
  })
})
