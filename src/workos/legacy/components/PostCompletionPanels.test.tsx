import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ library: vi.fn(), url: vi.fn(), report: vi.fn(), resolve: vi.fn() }))
vi.mock('@/workos/actions/postCompletion', () => ({ listDeliveryLibrary: m.library, getFeedbackReport: m.report, resolveOrderFeedback: m.resolve }))
vi.mock('@/workos/actions/delivery', () => ({ getOrderAssetUrl: m.url }))
import DeliveryLibrary from './DeliveryLibrary'
import FeedbackReport from './FeedbackReport'
beforeEach(() => {
  vi.clearAllMocks()
  m.library.mockResolvedValue([{ brand: 'Brand One', brandKey: 'kit1', code: 'AIS-1', id: 'a1', label: 'Final file', filename: 'final.zip', version: 2 }])
  m.url.mockResolvedValue({ url: 'https://example.com/signed-final' })
  m.resolve.mockResolvedValue({ ok: true })
  m.report.mockResolvedValue({ services: [{ key: 's1', label: 'Logo', count: 2, average: 3 }], reviewers: [{ key: 'r1', label: 'Reviewer', count: 2, average: 3 }], low: [{ code: 'AIS-1', feedback: { rating: 2, comment: 'Needs fixing', portfolioConsent: false, submittedAt: '2026-12-05T00:00:00Z' } }], canResolve: true })
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })
it('groups final delivery by brand and requests a fresh authorized download URL on click', async () => {
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  render(<DeliveryLibrary />)
  await screen.findByRole('heading', { name: 'Brand One' })
  expect(screen.getByText(/final.zip · AIS-1 · v2/)).toBeTruthy()
  expect(m.url).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Tải về' }))
  await waitFor(() => expect(m.url).toHaveBeenCalledWith({ code: 'AIS-1', asset: 'a1' }))
  await waitFor(() => expect(click).toHaveBeenCalled())
})
it('shows an empty library and a retry after a load failure', async () => {
  m.library.mockRejectedValueOnce(new Error('Library failed')).mockResolvedValueOnce([])
  render(<DeliveryLibrary />)
  fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }))
  await screen.findByText('Chưa có tệp cuối đã duyệt và thanh toán đủ.')
})
it('shows CSAT samples and reloads low feedback after explicit resolution', async () => {
  const onResolved = vi.fn()
  render(<FeedbackReport onResolved={onResolved} />)
  await screen.findByText('Needs fixing')
  expect(screen.getAllByText('3.00 / 5')).toHaveLength(2)
  expect(m.resolve).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Đánh dấu đã xử lý' }))
  await waitFor(() => expect(m.resolve).toHaveBeenCalledWith('AIS-1'))
  await waitFor(() => expect(onResolved).toHaveBeenCalled())
})
it('does not offer resolution without work.manage', async () => {
  m.report.mockResolvedValue({ services: [], reviewers: [], low: [{ code: 'AIS-1', feedback: { rating: 3, comment: 'Review only', portfolioConsent: false } }], canResolve: false })
  render(<FeedbackReport orderCode="AIS-1" />)
  await screen.findByText('Review only')
  expect(screen.queryByRole('button', { name: 'Đánh dấu đã xử lý' })).toBeNull()
})
