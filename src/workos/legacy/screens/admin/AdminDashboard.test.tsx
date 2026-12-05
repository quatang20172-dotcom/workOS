import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { JOB_STAGE_LABELS, JOB_STATES } from '../../lib/job-machine'
import type { DB } from '../../store'

const mocks = vi.hoisted(() => ({ useStore: vi.fn(), listPendingWork: vi.fn(), syncApp: vi.fn() }))
vi.mock('../../store', () => ({ useStore: mocks.useStore, canStaff: () => false }))
vi.mock('@/workos/actions/pendingWork', () => ({ listPendingWork: mocks.listPendingWork }))
import AdminDashboard from './AdminDashboard'
import Jobs from './Jobs'
vi.mock('../../components/WorkRequests', () => ({ WorkRequests: () => null }))

const blank = () => ({ orders: [], payments: [], runtimes: [], agents: [], offers: [], providers: [], session: {}, customers: [], staff: [] } as unknown as DB)
beforeEach(() => {
  vi.clearAllMocks()
  mocks.useStore.mockReturnValue({ db: blank(), syncApp: mocks.syncApp })
  mocks.listPendingWork.mockResolvedValue({ userId: 'staff', items: [] })
  mocks.syncApp.mockResolvedValue(true)
  window.location.hash = '#/admin'
})
afterEach(cleanup)

it('renders four overview cards, one refresh and no annual table on an empty database', async () => {
  const { container } = render(<AdminDashboard />)
  expect(container.querySelectorAll('dt')).toHaveLength(4)
  for (const label of ['Doanh thu hôm nay', 'Việc đang chạy', 'Chờ duyệt', 'Biên lãi ước tính']) {
    expect(container.querySelector('dl')).toHaveTextContent(label)
  }
  expect(screen.getAllByRole('button', { name: 'Làm mới' })).toHaveLength(1)
  expect(screen.queryByRole('table')).not.toBeInTheDocument()
  expect(screen.queryByText(/Ngưỡng 1 tỷ/)).not.toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Cảnh báo' })).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Mở Việc chờ' })).toHaveAttribute('href', '#/admin/hop-thu/viec-cho')
  fireEvent.click(screen.getByRole('button', { name: 'Làm mới' }))
  await waitFor(() => expect(mocks.syncApp).toHaveBeenCalledOnce())
  await screen.findByText('Không có việc cần xử lý.')
})

it('uses the same lifecycle labels in overview links and the jobs stage filter', async () => {
  expect(JOB_STATES.every(stage => Boolean(JOB_STAGE_LABELS[stage]))).toBe(true)
  const { unmount } = render(<AdminDashboard />)
  const link = screen.getByRole('link', { name: `${JOB_STAGE_LABELS.input_required} 0` })
  expect(link).toHaveAttribute('href', '#/admin/viec/bang-viec?stage=input_required')
  await screen.findByText('Không có việc cần xử lý.')
  unmount()
  window.location.hash = '#/admin/viec/bang-viec?stage=input_required'
  render(<Jobs />)
  expect(screen.getByText(`Trạng thái: ${JOB_STAGE_LABELS.input_required}`)).toBeInTheDocument()
})
