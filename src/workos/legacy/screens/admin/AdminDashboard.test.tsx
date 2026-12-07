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

it('leads with the daily queue, has four period KPIs with links and no guessed margin', async () => {
  const { container } = render(<AdminDashboard />)
  expect(screen.getByRole('heading', { name: 'Việc cần bạn xử lý hôm nay' })).toBeInTheDocument()
  expect(container.querySelectorAll('dl dt')).toHaveLength(4)
  expect(container.querySelector('dl')).not.toHaveTextContent('Biên lãi')
  expect(screen.getByRole('link', { name: /Trễ hạn/ })).toHaveAttribute('href', '#/admin/viec/bang-viec?loc=late')
  expect(screen.getByRole('link', { name: /Chờ kiểm tra chất lượng/ })).toHaveAttribute('href', '#/admin/hop-thu/duyet')
  expect(screen.getByRole('link', { name: /Đơn mới · hôm nay/ })).toHaveAttribute('href', '#/admin/viec/don-hang?ky=1')
  fireEvent.click(screen.getByRole('button', { name: /30 ngày/ }))
  expect(screen.getByRole('link', { name: /Đơn mới · 30 ngày/ })).toHaveAttribute('href', '#/admin/viec/don-hang?ky=30')
  expect(screen.getByRole('link', { name: /Doanh thu đã thu · 30 ngày/ })).toHaveAttribute('href', '#/admin/tai-chinh/giao-dich?ky=30')
  expect(screen.getAllByRole('button', { name: 'Làm mới' })).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: 'Làm mới' }))
  await waitFor(() => expect(mocks.syncApp).toHaveBeenCalledOnce())
  await screen.findByText('Không có việc cần xử lý.')
})

it('groups repeated pending items into one row with the count, order codes and customers', async () => {
  const item = (i: number) => ({ id: `r${i}`, kind: 'review', title: 'Vòng duyệt khách hàng', orderCode: `AIS-${i}`, customer: 'c', customerLabel: `Khách ${i}`, responsible: 'staff', responsibleLabel: 'Lan', waitingSince: null, dueAt: null, overdue: false, href: `#/admin/viec/AIS-${i}/duyet` })
  mocks.listPendingWork.mockResolvedValue({ userId: 'staff', items: [1, 2, 3, 4].map(item) })
  render(<AdminDashboard />)
  expect(await screen.findByLabelText('4 mục')).toHaveTextContent('×4')
  expect(screen.getAllByText('Vòng duyệt khách hàng')).toHaveLength(1)
  expect(screen.getByRole('link', { name: 'AIS-1 · Khách 1' })).toHaveAttribute('href', '#/admin/viec/AIS-1/duyet')
  expect(screen.getByText(/và 1 mục khác/)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Duyệt 4 việc' })).toHaveAttribute('href', '#/admin/hop-thu/viec-cho')
  expect(screen.getByRole('link', { name: /Việc chờ của bạn/ })).toHaveTextContent('4')
})

it('keeps work held by the customer apart from work waiting on you, so the header count matches the rows you act on', async () => {
  const item = (i: number, responsible: string) => ({ id: `r${i}`, kind: 'review', title: 'Vòng duyệt khách hàng', orderCode: `AIS-${i}`, customer: 'c', customerLabel: 'Khách A', responsible, responsibleLabel: responsible === 'staff' ? 'Lan' : 'Khách A', waitingSince: null, dueAt: null, overdue: false, href: `#/admin/viec/AIS-${i}/duyet` })
  mocks.listPendingWork.mockResolvedValue({ userId: 'staff', items: [item(1, 'staff'), item(2, 'customer-1'), item(3, 'customer-1')] })
  render(<AdminDashboard />)
  expect(await screen.findByRole('link', { name: 'Duyệt' })).toHaveAttribute('href', '#/admin/viec/AIS-1/duyet')
  expect(screen.getByRole('link', { name: 'Theo dõi 2 việc' })).toBeInTheDocument()
  expect(screen.getByText('Đang chờ Khách A')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Việc chờ của bạn/ })).toHaveTextContent('1')
})

it('keeps the jobs stage filter and opens Bảng việc on the late filter from the dashboard link', async () => {
  expect(JOB_STATES.every(stage => Boolean(JOB_STAGE_LABELS[stage]))).toBe(true)
  window.location.hash = '#/admin/viec/bang-viec?stage=input_required'
  const { unmount } = render(<Jobs />)
  expect(screen.getByText(`Trạng thái: ${JOB_STAGE_LABELS.input_required}`)).toBeInTheDocument()
  unmount()
  window.location.hash = '#/admin/viec/bang-viec?loc=late'
  render(<Jobs />)
  expect(screen.getByRole('button', { name: /Quá hạn/ })).toHaveAttribute('aria-pressed', 'true')
})
