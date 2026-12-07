import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ get: vi.fn() }))
vi.mock('@/workos/actions/insights', () => ({ getQualityScorecard: m.get }))
import QualityScorecard from './QualityScorecard'

const D = 86_400_000, now = Date.now()
const facts = {
  generatedAt: now, usdVndRate: 25_000,
  orders: [
    { id: 'o1', code: 'AIS-1', brand: 'Mộc', serviceName: 'Logo', reviewer: 'u1', reviewerName: 'Lan', status: 'active', job: 'accepted', createdAt: now - 20 * D, startedAt: now - 19 * D },
    { id: 'o2', code: 'AIS-2', brand: 'Sen', serviceName: 'Logo', reviewer: 'u2', reviewerName: 'Minh', status: 'active', job: 'accepted', createdAt: now - 60 * D, startedAt: null },
  ],
  rounds: [
    { order: 'o1', version: 1, stage: 'client', status: 'approved', createdAt: now - 5 * D, decidedAt: now - 4 * D },
    { order: 'o2', version: 1, stage: 'client', status: 'changes_requested', createdAt: now - 50 * D, decidedAt: now - 49 * D },
    { order: 'o2', version: 2, stage: 'client', status: 'approved', createdAt: now - 48 * D, decidedAt: now - 45 * D },
  ],
  runs: [
    { order: 'o1', agent: 'mai', agentName: 'Mai', status: 'completed', createdAt: now - 6 * D, costUsd: 1 },
    { order: 'o2', agent: 'nam', agentName: 'Nam', status: 'completed', createdAt: now - 55 * D, costUsd: 4 },
  ],
}
afterEach(cleanup)

it('shows agent rows for the period, switches period and drills into orders', async () => {
  m.get.mockResolvedValue(facts)
  render(<QualityScorecard />)
  const table = await screen.findByRole('table', { name: 'Chất lượng theo trợ lý ai' })
  expect(within(table).getByText('Mai')).toBeInTheDocument()
  expect(within(table).queryByText('Nam')).toBeNull()
  expect(within(table).getAllByText('$1.00')).toHaveLength(2)
  fireEvent.click(screen.getByRole('tab', { name: '90 ngày' }))
  expect(within(screen.getByRole('table', { name: 'Chất lượng theo trợ lý ai' })).getByText('Nam')).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: 'Xem đơn của Mai' }))
  const drill = screen.getByRole('region', { name: /Đơn của/ })
  expect(within(drill).getByRole('link', { name: /AIS-/ }).getAttribute('href')).toMatch(/\?tab=duyet$/)
})

it('sorts by a header and switches to specialists', async () => {
  m.get.mockResolvedValue(facts)
  render(<QualityScorecard />)
  await screen.findByRole('table')
  fireEvent.click(screen.getByRole('tab', { name: 'Tất cả' }))
  const header = screen.getByRole('button', { name: /Duyệt lần đầu/ })
  fireEvent.click(header)
  expect(header.closest('th')).toHaveAttribute('aria-sort', 'descending')
  fireEvent.click(header)
  expect(header.closest('th')).toHaveAttribute('aria-sort', 'ascending')
  fireEvent.click(screen.getByRole('tab', { name: 'Theo chuyên viên' }))
  const table = screen.getByRole('table', { name: 'Chất lượng theo chuyên viên' })
  expect(within(table).getByText('Lan')).toBeInTheDocument()
  expect(within(table).getByText('Minh')).toBeInTheDocument()
})

it('shows a retryable error', async () => {
  m.get.mockRejectedValueOnce(new Error('Bạn không có quyền xem báo cáo này.')).mockResolvedValueOnce(facts)
  render(<QualityScorecard />)
  expect(await screen.findByRole('alert')).toHaveTextContent('không có quyền')
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
  expect(await screen.findByRole('table')).toBeInTheDocument()
})
