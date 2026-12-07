import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { AsyncState, Btn, Button, ConfirmDialog, DataTable, DateInput, Field, FilterChips, HubPage, Input, PageHead, StatusBadge, StatusDot, Tabs, duration, formatDateVi } from '../ui'
import { orderStatus, quoteStatus } from '../lib/status'

afterEach(() => { cleanup(); vi.useRealTimers() })

it('renders every button variant and maps legacy Btn kinds onto them', () => {
  render(<><Button variant="primary">Lưu</Button><Button variant="danger">Xóa</Button><Button variant="link">Mở</Button><Btn kind="ghost">Cũ</Btn><Btn kind="plain">Trơn</Btn></>)
  expect(screen.getByRole('button', { name: 'Lưu' }).className).toContain('bg-accent')
  expect(screen.getByRole('button', { name: 'Xóa' }).className).toContain('text-danger-ink')
  expect(screen.getByRole('button', { name: 'Mở' }).className).toContain('text-accent')
  expect(screen.getByRole('button', { name: 'Cũ' }).className).toContain('border-line')
  expect(screen.getByRole('button', { name: 'Trơn' }).className).not.toContain('border-line')
  expect(screen.getByRole('button', { name: 'Lưu' })).toHaveAttribute('type', 'button')
})

it('shows one tone per status from the shared map', () => {
  render(<><StatusBadge {...orderStatus({ status: 'active', job: 'queued' })} /><StatusBadge {...quoteStatus('accepted')} /><StatusDot status="stop">Đã hủy</StatusDot></>)
  expect(screen.getByText('Xếp hàng')).toHaveAttribute('data-tone', 'neutral')
  expect(screen.getByText('Đã chấp nhận')).toHaveAttribute('data-tone', 'ok')
  expect(screen.getByText('Đã hủy')).toHaveAttribute('data-tone', 'danger')
  expect(orderStatus({ status: 'awaiting_deposit', job: 'queued' })).toEqual({ label: 'Chờ cọc', tone: 'warn' })
})

it('selects filter chips with aria-pressed and counts', () => {
  const onChange = vi.fn()
  render(<FilterChips label="Lọc" value="all" onChange={onChange} items={[{ id: 'all', label: 'Tất cả', count: 3 }, { id: 'late', label: 'Quá hạn', count: 0 }]} />)
  const group = screen.getByRole('group', { name: 'Lọc' })
  expect(within(group).getByRole('button', { name: 'Tất cả 3' })).toHaveAttribute('aria-pressed', 'true')
  fireEvent.click(within(group).getByRole('button', { name: 'Quá hạn 0' }))
  expect(onChange).toHaveBeenCalledWith('late')
})

it('renders tabs as tablist buttons or as URL links', () => {
  const onChange = vi.fn()
  const { rerender } = render(<Tabs value="a" onChange={onChange} items={[{ id: 'a', label: 'Một' }, { id: 'b', label: 'Hai' }]} variant="segmented" />)
  expect(screen.getByRole('tab', { name: 'Một' })).toHaveAttribute('aria-selected', 'true')
  fireEvent.click(screen.getByRole('tab', { name: 'Hai' }))
  expect(onChange).toHaveBeenCalledWith('b')
  rerender(<Tabs label="Chi tiết" value="b" items={[{ id: 'a', label: 'Một', href: '#/x/a' }, { id: 'b', label: 'Hai', href: '#/x/b' }]} />)
  expect(screen.getByRole('link', { name: 'Hai' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByRole('link', { name: 'Một' })).toHaveAttribute('href', '#/x/a')
})

it('wires a field label, hint and error to its control', () => {
  render(<Field label="Tên" hint="Tối đa 80 ký tự" error="Bạn cần nhập tên"><Input /></Field>)
  const input = screen.getByLabelText('Tên')
  expect(input).toHaveAttribute('aria-invalid', 'true')
  expect(input.getAttribute('aria-describedby')).toContain('-hint')
  expect(screen.getByRole('alert')).toHaveTextContent('Bạn cần nhập tên')
})

it('shows dates as dd/mm/yyyy while keeping the native value', () => {
  const onChange = vi.fn()
  const { container } = render(<DateInput aria-label="Ngày" value="2026-12-07" onChange={onChange} />)
  expect(formatDateVi('2026-12-07')).toBe('07/12/2026')
  expect(container).toHaveTextContent('07/12/2026')
  expect(screen.getByLabelText('Ngày')).toHaveValue('2026-12-07')
  fireEvent.change(screen.getByLabelText('Ngày'), { target: { value: '2026-12-08' } })
  expect(onChange).toHaveBeenCalled()
})

it('renders a data table with one header row, separate secondary lines and an empty slot', () => {
  const rows = [{ id: '1', name: 'Hark Test', brand: 'Mộc An', total: '990.000đ' }]
  const columns = [
    { key: 'name', header: 'Khách', render: (r: typeof rows[number]) => r.name, secondary: (r: typeof rows[number]) => r.brand },
    { key: 'total', header: 'Tổng', align: 'end' as const, nowrap: true, minWidth: 120, render: (r: typeof rows[number]) => r.total },
  ]
  const { rerender } = render(<DataTable label="Đơn" columns={columns} rows={rows} rowKey={r => r.id} />)
  const table = screen.getByRole('table', { name: 'Đơn' })
  expect(within(table).getAllByRole('columnheader')).toHaveLength(2)
  expect(within(table).getAllByText('Khách')).toHaveLength(1)
  const cell = within(table).getAllByRole('cell')[0]
  expect(cell).toHaveAttribute('data-label', 'Khách')
  expect(within(cell).getByText('Hark Test')).not.toBe(within(cell).getByText('Mộc An'))
  expect(within(table).getAllByRole('cell')[1]).toHaveAttribute('data-align', 'end')
  rerender(<DataTable label="Đơn" columns={columns} rows={[]} rowKey={r => r.id} empty={<p>Chưa có đơn</p>} />)
  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.getByText('Chưa có đơn')).toBeInTheDocument()
})

it('turns a load that lasts over 15 seconds into an error with retry', () => {
  vi.useFakeTimers()
  const onRetry = vi.fn()
  const { rerender } = render(<AsyncState loading onRetry={onRetry}>Nội dung</AsyncState>)
  expect(screen.getByRole('status')).toHaveTextContent('Đang tải…')
  act(() => { vi.advanceTimersByTime(14_000) })
  expect(screen.queryByRole('alert')).toBeNull()
  act(() => { vi.advanceTimersByTime(1_500) })
  expect(screen.getByRole('alert')).toHaveTextContent('phản hồi quá lâu')
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
  expect(onRetry).toHaveBeenCalledOnce()
  rerender(<AsyncState loading={false} empty={<p>Trống</p>}>Nội dung</AsyncState>)
  expect(screen.getByText('Trống')).toBeInTheDocument()
  rerender(<AsyncState loading={false} error="Lỗi mạng" onRetry={onRetry}>Nội dung</AsyncState>)
  expect(screen.getByRole('alert')).toHaveTextContent('Lỗi mạng')
  rerender(<AsyncState loading={false}>Nội dung</AsyncState>)
  expect(screen.getByText('Nội dung')).toBeInTheDocument()
})

it('requires the acknowledgement before confirming an irreversible action', () => {
  const onConfirm = vi.fn(), onClose = vi.fn()
  render(<ConfirmDialog danger title="Chốt tháng 11/2026?" confirmLabel="Chốt tháng" acknowledge="Tôi hiểu không sửa lại được." onConfirm={onConfirm} onClose={onClose}><p>Hậu quả</p></ConfirmDialog>)
  const dialog = screen.getByRole('dialog', { name: 'Chốt tháng 11/2026?' })
  const confirm = within(dialog).getByRole('button', { name: 'Chốt tháng' })
  expect(confirm).toBeDisabled()
  fireEvent.click(within(dialog).getByRole('checkbox'))
  fireEvent.click(confirm)
  expect(onConfirm).toHaveBeenCalledOnce()
  fireEvent.click(within(dialog).getByRole('button', { name: 'Hủy' }))
  expect(onClose).toHaveBeenCalled()
})

it('keeps a single page title inside a hub', () => {
  render(<HubPage title="Cần xử lý" base="#/admin/hop-thu" value="viec-cho" tabs={[{ slug: 'viec-cho', label: 'Việc chờ' }]}>
    <PageHead title="Cần xử lý (2)" sub="2 việc" /><PageHead title="Tiêu đề riêng" />
  </HubPage>)
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Cần xử lý')
  expect(screen.getByText('2 việc')).toBeInTheDocument()
  expect(screen.getByRole('heading', { level: 2, name: 'Tiêu đề riêng' })).toBeInTheDocument()
})

it('formats durations in days, hours and minutes', () => {
  expect(duration(28.9 * 3600_000)).toBe('1 ngày 4 giờ')
  expect(duration(3 * 3600_000 + 20 * 60_000)).toBe('3 giờ 20 phút')
  expect(duration(5 * 60_000)).toBe('5 phút')
})

it('marks data table cells for the phone card layout', () => {
  const rows = [{ id: '1', name: 'Mộc An', note: 'x' }]
  render(<DataTable label="Khách" rows={rows} rowKey={r => r.id} columns={[
    { key: 'name', header: 'Khách', mobile: 'title', render: r => r.name },
    { key: 'note', header: 'Ghi chú', mobile: 'hide', render: r => r.note },
  ]} />)
  const [title, hidden] = within(screen.getByRole('table', { name: 'Khách' })).getAllByRole('cell')
  expect(title).toHaveAttribute('data-mobile', 'title')
  expect(hidden).toHaveAttribute('data-mobile', 'hide')
  expect(screen.getByRole('table', { name: 'Khách' }).getAttribute('style')).toContain('--dt-min')
})

it('gives secondary buttons a visible border and keeps tabs from shrinking', () => {
  render(<><Btn>Làm mới</Btn><Tabs label="Mục" value="a" items={[{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }]} /></>)
  const cls = screen.getByRole('button', { name: 'Làm mới' }).className
  expect(cls).toContain('border-line')
  expect(cls).not.toContain('border-transparent')
  for (const tab of screen.getAllByRole('tab')) expect(tab.className).toContain('shrink-0')
})
