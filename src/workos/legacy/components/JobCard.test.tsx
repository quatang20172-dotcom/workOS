import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { BoardColumn, JobCard } from './JobCard'
import { JobStepper } from './JobStepper'
import { ActionMenu } from '../ui/ActionMenu'

afterEach(cleanup)

it('renders one card with status, badges, a distinct AI owner and a card-wide link', () => {
  render(<JobCard code="AIS-1" title="Mộc An" subtitle="Logo · Khách A" href="#/admin/viec/AIS-1" status={{ label: 'Xếp hàng', tone: 'neutral' }}
    badges={[{ label: 'Trễ 3 giờ', tone: 'danger' }, null]} owner={{ kind: 'ai', name: 'Mai' }} value={990000} />)
  expect(screen.getByRole('link', { name: 'AIS-1 · Mộc An' })).toHaveAttribute('href', '#/admin/viec/AIS-1')
  expect(screen.getByText('Trễ 3 giờ').closest('[data-tone]')).toHaveAttribute('data-tone', 'danger')
  expect(screen.getByText('AI')).toBeInTheDocument()
  expect(screen.getByText('990.000đ')).toBeInTheDocument()
  expect(screen.queryByText(/giờ\.\d/)).toBeNull()
})

it('shows a human owner with initials and an unassigned owner as a warning', () => {
  const { rerender } = render(<JobCard code="A" title="T" owner={{ kind: 'human', name: 'Lan Anh' }} />)
  expect(screen.getByText('LA')).toBeInTheDocument()
  rerender(<JobCard code="A" title="T" owner={{ kind: 'none', name: 'Chưa phân công' }} />)
  expect(screen.getByText('Chưa phân công')).toHaveClass('text-warn-ink')
})

it('collapses empty board columns to a narrow header with 0', () => {
  render(<><BoardColumn title="Kiểm tra" count={0} empty /><BoardColumn title="Sản xuất" count={1} empty={false}><p>card</p></BoardColumn></>)
  expect(screen.getByRole('region', { name: 'Kiểm tra: không có việc' })).toHaveClass('w-40')
  expect(screen.queryByText('Chưa có mục ở giai đoạn này.')).toBeNull()
  expect(screen.getByText('card')).toBeInTheDocument()
})

it('marks done and current steps in the stepper', () => {
  render(<JobStepper steps={['Xếp hàng', 'Sản xuất', 'Hoàn tất']} current={1} />)
  const current = screen.getByText('Sản xuất', { selector: 'span' }).closest('li')
  expect(current).toHaveAttribute('aria-current', 'step')
  expect(screen.getByText('(xong)')).toBeInTheDocument()
})

it('opens the action menu, runs an item, keeps danger last and closes on Escape', () => {
  const pause = vi.fn(), cancel = vi.fn()
  render(<ActionMenu label="Thao tác khác" items={[{ id: 'p', label: 'Tạm dừng', onSelect: pause }, { id: 'x', label: 'Hủy việc…', danger: true, onSelect: cancel }, { id: 'd', label: 'Khóa', disabled: true, onSelect: pause }]} />)
  const trigger = screen.getByRole('button', { name: 'Thao tác khác' })
  expect(screen.queryByRole('menu')).toBeNull()
  fireEvent.click(trigger)
  expect(trigger).toHaveAttribute('aria-expanded', 'true')
  fireEvent.click(screen.getByRole('menuitem', { name: 'Khóa' }))
  expect(pause).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('menuitem', { name: 'Tạm dừng' }))
  expect(pause).toHaveBeenCalledOnce()
  expect(screen.queryByRole('menu')).toBeNull()
  fireEvent.click(trigger)
  expect(screen.getByRole('menuitem', { name: 'Hủy việc…' })).toHaveClass('text-danger-ink')
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByRole('menu')).toBeNull()
  expect(cancel).not.toHaveBeenCalled()
})
