import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ save: vi.fn() }))
vi.mock('@/workos/actions/brief', () => ({ saveServiceBriefForm: m.save, uploadBriefMedia: vi.fn(), getBriefMediaUrl: vi.fn() }))
import BriefFormBuilder from './BriefFormBuilder'
const initial = { version: 1, fields: [{ key: 'goal', label: 'Mục tiêu', type: 'short_text' as const, required: true }] }
beforeEach(() => { vi.resetAllMocks(); m.save.mockImplementation(async (_code, form) => form) })
afterEach(cleanup)
it('keeps machine keys under Advanced and saves the edited question as a new version', async () => {
  const onSaved = vi.fn(async () => undefined)
  const { container } = render(<BriefFormBuilder code="logo" initial={initial} onSaved={onSaved} />)
  expect(screen.queryByRole('region', { name: 'Lưu thay đổi' })).toBeNull()
  const details = container.querySelector('details')!
  expect(details.open).toBe(false)
  expect(details.textContent).toContain('Nâng cao')
  expect(screen.getByLabelText('Key (a-z, 0-9, _)').closest('details')).toBe(details)
  fireEvent.change(screen.getByLabelText('Nhãn'), { target: { value: 'Mục tiêu mới' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
  await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(1))
  expect(m.save).toHaveBeenCalledTimes(1)
  expect(m.save).toHaveBeenCalledWith('logo', { version: 2, fields: [{ ...initial.fields[0], label: 'Mục tiêu mới' }] })
  expect(screen.queryByRole('region', { name: 'Lưu thay đổi' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Xem trước như khách' }))
  expect(screen.getByRole('textbox', { name: /Mục tiêu mới/ })).toBeInTheDocument()
})
