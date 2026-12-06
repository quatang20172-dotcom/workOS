import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { notificationContent, notificationEvents, eventLabels, outboxSettingsSchema, type OutboxEntry } from '@/workos/lib/notification-outbox'
const m = vi.hoisted(() => ({ get: vi.fn(), save: vi.fn(), run: vi.fn(), retry: vi.fn(), test: vi.fn() }))
vi.mock('@/workos/actions/notificationOutbox', () => ({ getNotificationOutbox: m.get, saveNotificationOutbox: m.save, runNotificationOutbox: m.run, retryNotificationOutbox: m.retry, testNotificationOutbox: m.test }))
vi.mock('./useUnsavedSettings', () => ({ useUnsavedSettings: vi.fn() }))
import { NotificationOutboxPanel } from './NotificationOutboxPanel'
let rows: OutboxEntry[]
beforeEach(() => {
  vi.clearAllMocks(); rows = []
  m.get.mockImplementation(async () => ({ settings: outboxSettingsSchema.parse({}), rows, configured: { email: false, zns: false } }))
  m.test.mockResolvedValue({ processed: 1 }); m.save.mockResolvedValue({ ok: true }); m.retry.mockResolvedValue({ processed: 0 })
})
afterEach(cleanup)
it('renders Vietnamese defaults and sends a test with no client-controlled recipient', async () => {
  render(<NotificationOutboxPanel />)
  const event = await screen.findByRole('group', { name: 'Báo giá đã gửi' })
  expect(within(event).getByRole('checkbox', { name: 'Zalo ZNS' })).not.toBeChecked()
  expect(screen.getByText(/Email: Chưa cấu hình/)).toBeVisible()
  fireEvent.click(screen.getByRole('button', { name: 'Gửi thử' }))
  await waitFor(() => expect(m.test).toHaveBeenCalledWith({ event: 'quote_sent', channel: 'email' }))
})
it('saves the event/channel matrix with expected baseline', async () => {
  render(<NotificationOutboxPanel />)
  const group = await screen.findByRole('group', { name: 'Nhắc cọc (24 giờ)' })
  fireEvent.click(within(group).getByRole('checkbox', { name: 'Email' }))
  expect(screen.getByRole('button', { name: 'Gửi thử' })).toBeDisabled()
  fireEvent.click(screen.getByRole('button', { name: 'Lưu kênh thông báo' }))
  await waitFor(() => expect(m.save).toHaveBeenCalled())
  expect(m.save.mock.calls[0][0].settings.deposit_reminder.email).toBe(false)
  expect(m.save.mock.calls[0][0].expected.deposit_reminder.email).toBe(true)
})
it('filters errors and offers retry without exposing an uncertain-send retry', async () => {
  const base: OutboxEntry = { id: 'a'.repeat(48), event: 'quote_sent', job: 'q', recipient: 'admin', channel: 'email', payload: notificationContent('quote_sent', 'BG-1'), status: 'unconfigured', attempts: 0, lastError: 'Chưa cấu hình email.', nextAttemptAt: '', createdAt: '', updatedAt: '' }
  rows = [base, { ...base, id: 'b'.repeat(48), status: 'sent', payload: notificationContent('order_completed', 'AIS-2') }, { ...base, id: 'c'.repeat(48), status: 'uncertain' }]
  render(<NotificationOutboxPanel />)
  await screen.findByText('Đơn AIS-2 đã hoàn tất. Cảm ơn bạn!')
  fireEvent.click(screen.getByRole('checkbox', { name: 'Chỉ hiện lỗi' }))
  expect(screen.queryByText('Đơn AIS-2 đã hoàn tất. Cảm ơn bạn!')).not.toBeInTheDocument()
  expect(screen.getAllByRole('button', { name: 'Gửi lại' })).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Gửi lại' }))
  await waitFor(() => expect(m.retry).toHaveBeenCalledWith({ id: base.id }))
})
it('shows a retryable load error', async () => {
  m.get.mockRejectedValueOnce(new Error('Không tải được thông báo.'))
  render(<NotificationOutboxPanel />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Không tải được thông báo.')
  fireEvent.click(screen.getByRole('button', { name: 'Thử tải lại' }))
  await screen.findByText('Chưa có thông báo phù hợp.')
})

it('shows permanent email failure without offering retry', async () => {
  rows = [{ id: 'a'.repeat(48), event: 'quote_sent', job: 'q', recipient: 'admin', channel: 'email', payload: notificationContent('quote_sent', 'BG-1'), status: 'failed', attempts: 1, retryable: false, lastError: 'Tên miền chưa được xác minh.', nextAttemptAt: '', createdAt: '', updatedAt: '' }]
  render(<NotificationOutboxPanel />)
  await screen.findByText('Tên miền chưa được xác minh.')
  expect(screen.queryByRole('button', { name: 'Gửi lại' })).toBeNull()
  expect(screen.getByText(/Sửa cấu hình rồi tạo yêu cầu thử mới/)).toBeVisible()
})

it('previews each server-rendered template in a sandbox without sending email', async () => {
  m.get.mockResolvedValue({ settings: outboxSettingsSchema.parse({}), rows: [], configured: { email: false, zns: false },
    emailPreviews: notificationEvents.map(event => ({ event, subject: `Preview ${event}`, html: `<p>${event}</p>`, text: `Text ${event}` })) })
  render(<NotificationOutboxPanel />)
  await screen.findByRole('combobox', { name: 'Sự kiện thử' })
  fireEvent.click(screen.getByText(/Xem trước mẫu email/))
  for (const event of notificationEvents) {
    fireEvent.change(screen.getByRole('combobox', { name: 'Sự kiện thử' }), { target: { value: event } })
    const frame = screen.getByTitle(`Mẫu email ${eventLabels[event]}`)
    expect(frame).toHaveAttribute('sandbox', '')
    expect(frame).toHaveAttribute('srcdoc', `<p>${event}</p>`)
    expect(screen.getByText(`Preview ${event}`)).toBeInTheDocument()
  }
  expect(m.test).not.toHaveBeenCalled()
})

it('lets long event selectors and template IDs shrink inside the mobile panel', async () => {
  render(<NotificationOutboxPanel />)
  const event = await screen.findByRole('combobox', { name: 'Sự kiện thử' })
  expect(event).toHaveClass('w-full', 'min-w-0', 'min-h-11')
  expect(screen.getByRole('combobox', { name: 'Kênh thử' })).toHaveClass('min-w-0', 'min-h-11')
  expect(screen.getByRole('region', { name: 'Hàng đợi thông báo' })).toHaveClass('min-w-0', '[overflow-wrap:anywhere]')
  expect(screen.getAllByRole('textbox').every(input => input.classList.contains('min-w-0'))).toBe(true)
})

it('announces progress and completion in the same status region', async () => {
  let complete = () => {}
  m.run.mockImplementationOnce(() => new Promise<void>(resolve => { complete = resolve }))
  render(<NotificationOutboxPanel />)
  const run = await screen.findByRole('button', { name: 'Đồng bộ & xử lý' })
  fireEvent.click(run)
  const region = screen.getByText('Đang xử lý hàng đợi…')
  expect(region).toHaveAttribute('role', 'status')
  expect(run).toBeDisabled()
  complete()
  await waitFor(() => expect(region).toHaveTextContent('Đã đồng bộ và xử lý hàng đợi.'))
})
