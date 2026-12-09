import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Order } from '../store'

const mocks = vi.hoisted(() => ({ store: vi.fn(), submit: vi.fn(), agents: vi.fn(), send: vi.fn(), sync: vi.fn() }))
vi.mock('../store', () => ({ useStore: mocks.store, canStaff: () => true }))
vi.mock('@/workos/actions/delivery', () => ({ listOrderAssets: async () => [], getOrderAssetUrl: vi.fn(), assignOrderReviewer: vi.fn(), submitOrderDraft: mocks.submit, uploadOrderAsset: vi.fn() }))
vi.mock('@/workos/actions/review', () => ({ listReviewAgents: mocks.agents, sendReviewToAgent: mocks.send }))
import OrderDelivery from './OrderDelivery'

const order = { code: 'AIS-1', status: 'active', job: 'revision_requested', version: 1 } as unknown as Order
const checkbox = () => screen.getByRole('checkbox', { name: 'Gửi AI kiểm tra ngay sau khi tạo bản sửa' })
const submit = () => screen.getByRole('button', { name: 'Gửi bản nháp chờ duyệt' })
const session = (member?: string) => mocks.store.mockReturnValue({ db: { session: { admin: Boolean(member), member }, staff: [] }, syncApp: mocks.sync })

beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  session('staff-a')
  mocks.submit.mockResolvedValue({ ok: true })
  mocks.agents.mockResolvedValue([{ id: 'agent' }])
  mocks.send.mockResolvedValue({ id: 'run' })
})
afterEach(cleanup)

it('defaults off, remembers the checkbox per user and hides it for guests', async () => {
  const view = render(<OrderDelivery o={order} />)
  expect(checkbox()).not.toBeChecked()
  fireEvent.click(submit())
  await screen.findByText('Đã gửi bản nháp chờ chuyên viên duyệt.')
  expect(mocks.send).not.toHaveBeenCalled()
  fireEvent.click(checkbox())
  session('staff-b')
  view.rerender(<OrderDelivery o={order} />)
  expect(checkbox()).not.toBeChecked()
  session('staff-a')
  view.rerender(<OrderDelivery o={order} />)
  expect(checkbox()).toBeChecked()
  session()
  view.rerender(<OrderDelivery o={order} />)
  expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
})

it('sends once after the revision exists, even with a second click', async () => {
  let created = () => {}
  mocks.submit.mockReturnValue(new Promise<void>(resolve => { created = resolve }))
  render(<OrderDelivery o={order} />)
  fireEvent.click(checkbox())
  fireEvent.click(submit())
  expect(submit()).toBeDisabled()
  fireEvent.click(submit())
  expect(mocks.send).not.toHaveBeenCalled()
  created()
  await screen.findByText(/AI đã xử lý yêu cầu kiểm tra/)
  expect(mocks.submit).toHaveBeenCalledTimes(1)
  expect(mocks.send).toHaveBeenCalledExactlyOnceWith('AIS-1', 'agent', 2)
})

it('does not send when revision creation fails, and reports an AI failure separately', async () => {
  mocks.submit.mockRejectedValueOnce(new Error('Không thể tạo bản sửa'))
  mocks.send.mockRejectedValueOnce(new Error('Runtime đang dừng'))
  render(<OrderDelivery o={order} />)
  fireEvent.click(checkbox())
  fireEvent.click(submit())
  await screen.findByText('Không thể tạo bản sửa')
  expect(mocks.send).not.toHaveBeenCalled()
  fireEvent.click(submit())
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Đã tạo bản sửa nhưng chưa xác nhận AI kiểm tra: Runtime đang dừng'))
  expect(mocks.send).toHaveBeenCalledTimes(1)
})

it('explains why the upload control is disabled until the file has a name', () => {
  render(<OrderDelivery o={{ ...order, job: 'queued' } as Order} />)
  expect(screen.getByLabelText('Tải tệp đơn hàng')).toBeDisabled()
  expect(screen.getByText('Nhập tên tệp bàn giao (ít nhất 2 ký tự) để bật nút tải tệp.')).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Tên tệp bàn giao'), { target: { value: 'Bản nháp v1' } })
  expect(screen.getByLabelText('Tải tệp đơn hàng')).not.toBeDisabled()
  expect(screen.queryByText(/ít nhất 2 ký tự/)).not.toBeInTheDocument()
})
