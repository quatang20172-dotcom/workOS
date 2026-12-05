import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { CountBadge, FileInput, HubPage, PageHead } from './ui'

afterEach(cleanup)
describe('Hub navigation', () => {
  it('hides zero counts', () => {
    const { container } = render(<CountBadge count={0} />)
    expect(container.textContent).toBe('')
  })
  it('links tabs to the URL and exposes the active tab and positive count', () => {
    render(<HubPage title="Cần xử lý" base="#/admin/hop-thu" value="duyet" tabs={[
      { slug: 'viec-cho', label: 'Việc chờ', count: 0 },
      { slug: 'duyet', label: 'Duyệt QC', count: 2 },
    ]}><p>Nội dung màn hiện có</p></HubPage>)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Cần xử lý')
    const active = screen.getByRole('link', { name: 'Duyệt QC 2' })
    expect(active.getAttribute('href')).toBe('#/admin/hop-thu/duyet')
    expect(active.getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'Việc chờ' }).textContent).not.toContain('0')
  })
  it('makes the hub name the h1 and screen titles inside it h2', () => {
    render(<HubPage title="Studio AI" base="#/admin/agent" value="agent" tabs={[{ slug: 'agent', label: 'Agent' }]}><PageHead title="Trung tâm agent" /></HubPage>)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Studio AI')
    expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Trung tâm agent')
  })
  it('keeps PageHead as h1 outside a hub', () => {
    render(<PageHead title="Chào bạn" />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Chào bạn')
  })
  it('labels file inputs in Vietnamese', () => {
    const { container } = render(<label>Logo<FileInput accept="image/png" /></label>)
    expect(container.textContent).toContain('Chọn tệp')
    expect(container.textContent).toContain('Chưa chọn tệp')
    expect(screen.getByLabelText(/Logo/).getAttribute('type')).toBe('file')
  })
})
