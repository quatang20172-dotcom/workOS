import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ManagedService } from '@/workos/lib/services'
const m = vi.hoisted(() => ({ catalog: [] as (ManagedService & { active: boolean })[], persistQuote: vi.fn(), syncApp: vi.fn() }))
vi.mock('../../store', () => ({ useStore: () => ({ db: { catalog: m.catalog }, syncApp: m.syncApp }), useMine: () => ({ customer: { id: 'customer', name: 'Brand', industry: '', goal7Days: '' } }) }))
vi.mock('@/workos/actions/commerce', () => ({ persistQuote: m.persistQuote }))
vi.mock('@/workos/actions/brand', () => ({ listBrandKits: async () => [] }))
vi.mock('@/workos/actions/brief', () => ({ uploadBriefMedia: vi.fn(), getBriefMediaUrl: vi.fn() }))
import { hydrateCatalog } from '../../lib/catalog'
import NewWork from './NewWork'

const service = (code: string, active = true): ManagedService & { active: boolean } => ({
  code, active, name: code === 'logo' ? 'Logo' : 'Lịch nội dung tuần', shortName: code, description: 'Service', basePrice: 1490000,
  rushSurcharge: 0, includedRevisions: 2, slaDays: 4, deliverables: [{ label: 'Agreed output' }], options: [],
  briefForm: { version: 1, fields: [{ key: 'goal', label: 'Mục tiêu', type: 'short_text', required: true }] },
})
beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); m.catalog = [service('logo')]; hydrateCatalog(m.catalog); m.persistQuote.mockResolvedValue({ ok: true }); m.syncApp.mockResolvedValue(undefined) })
afterEach(cleanup)
it('offers single services without packages and keeps the assistant link usable', () => {
  render(<NewWork />)
  expect(screen.getByRole('heading', { name: 'Dịch vụ lẻ' })).toBeTruthy()
  expect(screen.queryByRole('heading', { name: 'Gói dịch vụ' })).toBeNull()
  expect(screen.getByRole('link', { name: 'Chưa chắc? Hỏi Trợ lý' }).getAttribute('href')).toBe('#/app/chat')
})
it('rejects an inactive package deep link and never offers it for selection', () => {
  m.catalog.push(service('sme-weekly', false))
  render(<NewWork code="sme-weekly" />)
  expect(screen.queryByRole('button', { name: 'Chọn Lịch nội dung tuần' })).toBeNull()
  expect(screen.queryByRole('region', { name: 'Tạo yêu cầu mới' })).toBeNull()
  expect(screen.getByText(/hiện không còn bán/)).toBeTruthy()
})
it('selects a package, submits its code and structured brief, then links the created quote', async () => {
  m.catalog.push(service('sme-weekly')); hydrateCatalog(m.catalog)
  render(<NewWork />)
  fireEvent.click(screen.getByRole('button', { name: 'Chọn Lịch nội dung tuần' }))
  fireEvent.change(screen.getByLabelText('Mục tiêu *'), { target: { value: 'Launch this week' } })
  await waitFor(() => expect((screen.getByRole('button', { name: 'Xem lại' }) as HTMLButtonElement).disabled).toBe(false))
  fireEvent.click(screen.getByRole('button', { name: 'Xem lại' }))
  fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu báo giá' }))
  const link = await screen.findByRole('link', { name: /Xem chi tiết báo giá BG-/ })
  expect(m.persistQuote).toHaveBeenCalledWith(expect.objectContaining({ serviceCode: 'sme-weekly', briefAnswers: { goal: 'Launch this week' }, briefFormVersion: 1, options: [], rush: false }))
  expect(m.persistQuote.mock.calls[0][0]).not.toHaveProperty('packageSnapshot')
  expect(link.getAttribute('href')).toBe(`#/app/bao-gia/${m.persistQuote.mock.calls[0][0].code}`)
  expect(screen.getByRole('list', { name: 'Tiến trình' }).querySelector('[aria-current="step"]')?.textContent).toContain('Báo giá')
})
it('keeps the brief available after the quote action fails', async () => {
  m.persistQuote.mockResolvedValue({ ok: false, error: 'Gói dịch vụ đã tắt.' })
  render(<NewWork code="logo" />)
  fireEvent.change(screen.getByLabelText('Mục tiêu *'), { target: { value: 'Launch' } })
  await waitFor(() => expect((screen.getByRole('button', { name: 'Xem lại' }) as HTMLButtonElement).disabled).toBe(false))
  fireEvent.click(screen.getByRole('button', { name: 'Xem lại' })); fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu báo giá' }))
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Gói dịch vụ đã tắt.')
  expect((screen.getByLabelText('Mục tiêu *') as HTMLInputElement).value).toBe('Launch')
})
it('B25: a pre-selected (suggested) package stays editable and "Quay lại" returns to the chooser', async () => {
  m.catalog.push(service('sme-weekly')); hydrateCatalog(m.catalog)
  render(<NewWork code="sme-weekly" />)
  const select = screen.getByLabelText('Dịch vụ') as HTMLSelectElement
  expect(select.disabled).toBe(false)
  expect(select.value).toBe('sme-weekly')
  fireEvent.change(select, { target: { value: 'logo' } })
  expect(select.value).toBe('logo')
  fireEvent.click(screen.getByRole('button', { name: 'Quay lại' }))
  expect(await screen.findByRole('button', { name: 'Chọn Logo' })).toBeTruthy()
})

it('offers the saved quote even if the post-submit refresh fails', async () => {
  m.syncApp.mockRejectedValueOnce(new Error('Offline'))
  render(<NewWork code="logo" />)
  fireEvent.change(screen.getByLabelText('Mục tiêu *'), { target: { value: 'Launch' } })
  await waitFor(() => expect(screen.getByRole('button', { name: 'Xem lại' })).not.toBeDisabled())
  fireEvent.click(screen.getByRole('button', { name: 'Xem lại' }))
  fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu báo giá' }))
  expect(await screen.findByRole('link', { name: /Xem chi tiết báo giá/ })).toBeInTheDocument()
  expect(m.persistQuote).toHaveBeenCalledTimes(1)
})
