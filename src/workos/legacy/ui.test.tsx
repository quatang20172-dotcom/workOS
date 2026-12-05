import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { Empty, SettingsLayout, StatRow, day, when } from './ui'

afterEach(cleanup)

it('renders a next action or an explanation for an empty state', () => {
  const { rerender } = render(<Empty text="Chưa có đơn" cta={<a href="#/app/dat-viec">Đặt việc</a>} />)
  expect(screen.getByRole('link', { name: 'Đặt việc' })).toHaveAttribute('href', '#/app/dat-viec')
  rerender(<Empty text="Chưa có dữ liệu" hint="Dữ liệu xuất hiện sau khi thanh toán." />)
  expect(screen.getByText('Dữ liệu xuất hiện sau khi thanh toán.')).toBeInTheDocument()
})

// TypeScript checks this contract when Hark runs tsc; no invalid element is rendered.
const emptyContract = () => {
  // @ts-expect-error Empty requires either a next action or an explanation.
  return <Empty text="Missing action and explanation" />
}
void emptyContract

it('caps a stat row at four labelled values', () => {
  const { container } = render(<StatRow items={Array.from({ length: 5 }, (_, i) => ({ label: `Chỉ số ${i}`, value: i }))} />)
  expect(container.querySelectorAll('dt')).toHaveLength(4)
  expect(container.querySelectorAll('dd')).toHaveLength(4)
  expect(screen.queryByText('Chỉ số 4')).not.toBeInTheDocument()
})

it('shows settings save controls only for changes and explains a disabled save', () => {
  const onSave = vi.fn(), onChange = vi.fn()
  const props = { items: [{ id: 'general', label: 'Chung' }, { id: 'billing', label: 'Thanh toán' }], value: 'general', onChange, onSave }
  const { rerender } = render(<SettingsLayout {...props} dirty={false}>Nội dung</SettingsLayout>)
  expect(screen.queryByRole('region', { name: 'Lưu thay đổi' })).not.toBeInTheDocument()
  rerender(<SettingsLayout {...props} dirty disabledReason="Nhập tên studio">Nội dung</SettingsLayout>)
  const bar = screen.getByRole('region', { name: 'Lưu thay đổi' })
  expect(within(bar).getByText('Nhập tên studio')).toBeInTheDocument()
  expect(within(bar).getByRole('button', { name: 'Lưu thay đổi' })).toBeDisabled()
  fireEvent.change(screen.getByRole('combobox', { name: 'Mục cài đặt' }), { target: { value: 'billing' } })
  expect(onChange).toHaveBeenCalledWith('billing')
  rerender(<SettingsLayout {...props} dirty>Nội dung</SettingsLayout>)
  fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
  expect(onSave).toHaveBeenCalledOnce()
})

it('formats dates in Vietnam time across a UTC date boundary', () => {
  const t = Date.parse('2026-12-05T18:00:00Z')
  expect(day(t)).toBe('06/12/2026')
  expect(when(t)).toContain('06/12/2026')
  expect(when(t)).toContain('01:00')
})
