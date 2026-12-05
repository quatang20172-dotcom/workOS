import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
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
