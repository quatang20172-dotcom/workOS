import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { getModules } from '@/workos/actions/modules'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, expect, it, vi } from 'vitest'
const mocks = vi.hoisted(() => ({ store: vi.fn() }))
vi.mock('../../store', async importOriginal => ({ ...await importOriginal<typeof import('../../store')>(), useStore: mocks.store }))
vi.mock('@/workos/actions/modules', () => ({ getModules: vi.fn(), runAgent: vi.fn(), postPartnerOffer: vi.fn() }))
vi.mock('../../components/OrderDelivery', () => ({ default: () => <p>Upload control</p>, OrderFileList: () => <p>File list</p> }))
import JobDetail from './JobDetail'
import type { DB, Order } from '../../store'

it('shows all six tabs for work.read without cancel or upload controls', () => {
  const db = { session: { staff: 'manager', member: 'staff' }, staff: [{ id: 'staff', role: 'manager', permissions: ['work.read'] }], customers: [], payments: [] } as unknown as DB
  mocks.store.mockReturnValue({ db })
  const o = { code: 'AIS-1', service: 'logo', brand: 'Studio', status: 'active', job: 'queued', version: 0, revisions: [], events: [], price: { total: 100 }, paid: 0, dueAt: 0, includedRevisions: 1, revisionsUsed: 0, extraRevisions: 0 } as unknown as Order
  const overview = renderToStaticMarkup(<JobDetail o={o} />)
  for (const label of ['Tổng quan', 'Brief', 'Duyệt', 'Tệp', 'Thanh toán', 'Nhật ký']) expect(overview).toContain(label)
  expect(overview).not.toContain('Hủy việc')
  expect(renderToStaticMarkup(<JobDetail o={o} tab="tep" />)).not.toContain('Upload control')
  expect(renderToStaticMarkup(<JobDetail o={o} tab="invalid" />)).toContain('Tiến độ việc')
})


afterEach(cleanup)
it('defaults a landing draft to planning instead of QA and displays the selected estimate', async () => {
  const db = { session: { staff: 'manager', member: 'staff' }, staff: [{ id: 'staff', role: 'manager', permissions: ['work.read', 'work.manage'] }], customers: [], payments: [] } as unknown as DB
  mocks.store.mockReturnValue({ db })
  vi.mocked(getModules).mockResolvedValue({ agents: [
    { id: 'qa', name: 'Lan', role: 'QA', enabled: true, purpose: 'quality', runtime: 'ar' },
    { id: 'web', name: 'Minh', role: 'Landing page', enabled: true, purpose: 'planning', runtime: 'ar' },
  ], runtimes: [{ id: 'ar', status: 'connected' }], runs: [{ agent: 'web', status: 'completed', cost: { credits: 2 } }] } as unknown as Awaited<ReturnType<typeof getModules>>)
  const o = { code: 'AIS-1', service: 'landing', brand: 'Studio', status: 'active', job: 'queued', style: 'Brief', version: 0, events: [], price: { total: 100 }, paid: 0, dueAt: 0, includedRevisions: 1, revisionsUsed: 0, extraRevisions: 0 } as unknown as Order
  render(<JobDetail o={o} />)
  const select = await screen.findByLabelText('Giao trợ lý AI xử lý đơn')
  await waitFor(() => expect(select).toHaveValue('web'))
  expect(screen.getByText(/2 credit nhà cung cấp/)).toBeTruthy()
  expect(screen.getByText('Chưa có bản nháp')).toBeTruthy()
  expect(screen.queryByText('v0')).toBeNull()
  fireEvent.change(select, { target: { value: 'qa' } })
  expect(screen.getByText(/chưa có dữ liệu giá/)).toBeTruthy()
})

it('selects the displayed assigned Mai and renders deduplicated labels and the actual cap', async () => {
  mocks.store.mockReturnValue({ db: { session: { staff: 'manager', member: 'staff' }, staff: [{ id: 'staff', role: 'manager', permissions: ['work.read', 'work.manage'] }], customers: [], payments: [] } as unknown as DB })
  vi.mocked(getModules).mockResolvedValue({ agents: [
    { id: 'writer', name: 'Viết nội dung', role: 'Copywriter', enabled: true, purpose: 'writing', runtime: 'ar' },
    { id: 'mai-real', name: 'Mai', role: 'Thiết kế', enabled: true, purpose: 'planning', runtime: 'ar' },
  ], runtimes: [{ id: 'ar', status: 'connected' }], runs: [], runCostCapsUsd: { 'mai-real': 1 } } as unknown as Awaited<ReturnType<typeof getModules>>)
  const o = { code: 'AIS-2', service: 'logo', brand: 'Studio', status: 'active', job: 'queued', style: 'Brief', version: 0, events: [], price: { total: 100 }, paid: 0, dueAt: 0, includedRevisions: 1, revisionsUsed: 0, extraRevisions: 0 } as unknown as Order
  render(<JobDetail o={o} />)
  await waitFor(() => expect(screen.getByLabelText('Giao trợ lý AI xử lý đơn')).toHaveValue('mai-real'))
  expect(screen.getByRole('option', { name: 'Viết nội dung' })).toBeTruthy()
  expect(screen.getByRole('option', { name: 'Mai · Thiết kế' })).toBeTruthy()
  expect(screen.getByText(/≤ \$1/)).toBeTruthy()
})

it('moves the stepper past "Khách duyệt" once the badge says the order waits for its final payment', () => {
  const db = { session: { staff: 'admin', member: 'staff' }, staff: [{ id: 'staff', role: 'admin' }], customers: [], payments: [], orders: [] } as unknown as DB
  mocks.store.mockReturnValue({ db })
  const base = { code: 'AIS-2', service: 'logo', brand: 'Studio', version: 2, revisions: [], events: [], price: { total: 100 }, paid: 50, dueAt: 0, includedRevisions: 1, revisionsUsed: 0, extraRevisions: 0, progress: 100 }
  const current = (html: string) => html.match(/aria-current="step"[^>]*>.*?<span class="text-xs[^"]*">([^<]+)/)?.[1]
  const reviewing = renderToStaticMarkup(<JobDetail o={{ ...base, status: 'active', job: 'client_review' } as unknown as Order} />)
  expect(current(reviewing)).toBe('Khách duyệt')
  for (const job of ['client_review', 'accepted']) {
    const html = renderToStaticMarkup(<JobDetail o={{ ...base, status: 'awaiting_final', job } as unknown as Order} />)
    expect(html).toContain('Chờ thanh toán cuối')
    expect(current(html)).toBe('Hoàn tất')
    expect(html).toContain('Khách duyệt<span class="sr-only"> (xong)</span>')
  }
})

it('never defaults to or offers an agent whose runtime is paused', async () => {
  mocks.store.mockReturnValue({ db: { session: { staff: 'manager', member: 'staff' }, staff: [{ id: 'staff', role: 'manager', permissions: ['work.read', 'work.manage'] }], customers: [], payments: [] } as unknown as DB })
  vi.mocked(getModules).mockResolvedValue({ agents: [
    { id: 'minh', name: 'Minh', role: 'Kiến trúc sư Landing Page', enabled: true, purpose: 'planning', runtime: 'gw' },
    { id: 'plan', name: 'Lập kế hoạch', role: 'Lập kế hoạch sản xuất', enabled: true, purpose: 'planning', runtime: 'ar' },
  ], runtimes: [{ id: 'gw', status: 'paused' }, { id: 'ar', status: 'connected' }], runs: [] } as unknown as Awaited<ReturnType<typeof getModules>>)
  const o = { code: 'AIS-3', service: 'landing', brand: 'Studio', status: 'active', job: 'queued', style: 'Brief', version: 0, events: [], price: { total: 100 }, paid: 0, dueAt: 0, includedRevisions: 1, revisionsUsed: 0, extraRevisions: 0 } as unknown as Order
  render(<JobDetail o={o} />)
  const select = await screen.findByLabelText('Giao trợ lý AI xử lý đơn')
  await waitFor(() => expect(select).toHaveValue('plan'))
  expect(screen.queryByRole('option', { name: /Minh/ })).toBeNull()
})
