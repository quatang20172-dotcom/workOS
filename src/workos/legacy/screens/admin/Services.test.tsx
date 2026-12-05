import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { PriceRow } from '../../store'
const m = vi.hoisted(() => ({ update: vi.fn(), initialize: vi.fn(), savePrice: vi.fn(), syncApp: vi.fn(), store: vi.fn() }))
vi.mock('@/workos/actions/staff', () => ({ updateManagedService: m.update, initializeSmePackages: m.initialize }))
vi.mock('../../store', () => ({ useStore: m.store, serviceOf: (_db: unknown, code: string) => ({ code, name: code }) }))
vi.mock('../../components/CreateService', () => ({ default: () => <div>New service</div> }))
vi.mock('../../components/BriefFormBuilder', () => ({ default: () => <div>Brief editor</div> }))
vi.mock('../../components/BriefFields', () => ({ BriefFields: () => <div>Customer brief</div> }))
import Services from './Services'
import ServiceDetail from './ServiceDetail'
import { CATALOG, hydrateCatalog } from '../../lib/catalog'

const row: PriceRow = { code: 'logo', basePrice: 990000, rushSurcharge: 300000, includedRevisions: 3, active: true, options: [] }
const originalCatalog = [...CATALOG]
let catalog: PriceRow[]
beforeEach(() => {
  vi.resetAllMocks()
  catalog = [row, ...['post', 'video', 'landing'].map(code => ({ ...row, code }))]
  m.store.mockImplementation(() => ({ db: { catalog, settings: { depositPct: 50, smallOrder: 500000 } }, savePrice: m.savePrice, syncApp: m.syncApp }))
  m.update.mockResolvedValue({ ok: true })
  m.initialize.mockResolvedValue({ ok: true })
  m.syncApp.mockResolvedValue(undefined)
})
afterEach(() => { cleanup(); CATALOG.splice(0, CATALOG.length, ...originalCatalog) })

it('keeps four services below 200 elements with only the create button and no editors', () => {
  const { container } = render(<Services />)
  expect(container.querySelectorAll('*').length).toBeLessThan(200)
  expect(screen.getAllByRole('button')).toHaveLength(1)
  expect(container.querySelectorAll('input, textarea, select')).toHaveLength(0)
  expect(screen.queryByText('Brief editor')).toBeNull()
  expect(screen.getByRole('link', { name: 'Logo tối giản' }).getAttribute('href')).toBe('#/admin/dich-vu/dich-vu/logo/gia')
})
it('hides the save bar until changed, saves once and hides it after success', async () => {
  render(<ServiceDetail row={row} />)
  expect(screen.queryByRole('region', { name: 'Lưu thay đổi' })).toBeNull()
  fireEvent.change(screen.getByLabelText('Giá gốc'), { target: { value: '1200000' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Lưu thay đổi' })).toBeNull())
  expect(m.update).toHaveBeenCalledTimes(1)
  expect(m.update).toHaveBeenCalledWith({ ...row, basePrice: 1200000 })
  expect(m.savePrice).toHaveBeenCalledWith({ ...row, basePrice: 1200000 })
})
it('shows the minimum price reason and prevents invalid saving', () => {
  render(<ServiceDetail row={row} />)
  fireEvent.change(screen.getByLabelText('Giá gốc'), { target: { value: '0' } })
  expect(screen.getByRole('button', { name: 'Lưu thay đổi' })).toBeDisabled()
  expect(screen.getByRole('region', { name: 'Lưu thay đổi' }).textContent).toContain('100.000đ')
  expect(m.update).not.toHaveBeenCalled()
})
it('keeps a failed draft for retry', async () => {
  m.update.mockResolvedValueOnce({ ok: false, error: 'Không có quyền' })
  render(<ServiceDetail row={row} />)
  fireEvent.change(screen.getByLabelText('Giá gốc'), { target: { value: '1200000' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Không có quyền')
  expect(screen.getByRole('region', { name: 'Lưu thay đổi' })).toBeInTheDocument()
  expect(m.savePrice).not.toHaveBeenCalled()
})
it('shows an inactive package and opens its existing price editor', async () => {
  hydrateCatalog([{ ...row, code: 'sme-weekly', name: 'Lịch nội dung tuần', shortName: 'Tuần', description: 'Nội dung', slaDays: 4, deliverables: [] }])
  catalog = [{ ...row, code: 'sme-weekly', active: false, rushSurcharge: 0 }]
  const { unmount } = render(<Services packages />)
  expect(screen.getByText('Tạm ẩn')).toBeInTheDocument()
  expect(screen.getByText('50%')).toBeInTheDocument()
  const href = screen.getByRole('link', { name: 'Lịch nội dung tuần' }).getAttribute('href')
  expect(href).toBe('#/admin/dich-vu/goi-sme/sme-weekly/gia')
  unmount()
  render(<Services packages selected="sme-weekly" />)
  fireEvent.change(screen.getByLabelText('Lượt sửa miễn phí'), { target: { value: '4' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
  await waitFor(() => expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ code: 'sme-weekly', includedRevisions: 4, active: false })))
})
it('initializes packages only after clicking the empty-state action', async () => {
  catalog = []
  render(<Services packages />)
  expect(m.initialize).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Khởi tạo 3 gói SME' }))
  await waitFor(() => expect(m.syncApp).toHaveBeenCalledTimes(1))
  expect(m.initialize).toHaveBeenCalledTimes(1)
})
it('renders customer preview and sample quote on the preview tab', () => {
  render(<ServiceDetail row={{ ...row, briefForm: { version: 1, fields: [] } }} tab="xem-truoc" />)
  expect(screen.getByText('Customer brief')).toBeInTheDocument()
  expect(screen.getByText('Xem trước báo giá đủ tùy chọn')).toBeInTheDocument()
  expect(screen.queryByRole('textbox', { name: 'Giá gốc' })).toBeNull()
})
