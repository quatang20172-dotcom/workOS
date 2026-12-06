import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { PipelineCard } from '@/workos/lib/pipeline'
const rpc = vi.hoisted(() => ({ get: vi.fn(), command: vi.fn(), initialize: vi.fn() }))
vi.mock('@/workos/actions/pipeline', () => ({ getPipeline: rpc.get }))
vi.mock('@/workos/actions/workflow', () => ({ commandOrderWorkflow: rpc.command, initializeOrderWorkflow: rpc.initialize }))
import Pipeline from './Pipeline'

const card = (id: string, service: string, serviceName: string, dueAt: string | null): PipelineCard => ({ id, service, serviceName, dueAt,
  code: id, brand: id, assignee: '', assigneeName: 'Chưa phân công', createdAt: 1, ageDays: 2, ageEstimated: true,
  value: 100, stage: 'new', href: `#/admin/viec/${id}`, production: false, group: 'status:queued', groupLabel: 'queued', workflow: null, blocked: true,
})
beforeEach(() => {
  vi.resetAllMocks(); localStorage.clear(); history.replaceState(null, '', '/#/admin/pipeline')
  rpc.get.mockResolvedValue({ cards: [card('AIS-A', 's1', 'Logo', '2026-12-01T18:00:00Z'), card('AIS-B', 's2', 'Video', null)], canManage: false, canApprove: false, canRun: false, generatedAt: Date.now() })
})
afterEach(cleanup)
it('switches board/list/calendar while preserving filters and Vietnam due dates', async () => {
  render(<Pipeline />)
  await screen.findByRole('option', { name: 'Logo' })
  fireEvent.change(screen.getByLabelText('Dịch vụ'), { target: { value: 's1' } })
  expect(JSON.parse(localStorage.getItem('workos:pipeline:v2:sales')!).service).toBe('s1')
  fireEvent.click(screen.getByRole('button', { name: 'Danh sách' }))
  expect(screen.getByRole('button', { name: 'Danh sách' })).toHaveAttribute('aria-pressed', 'true')
  expect(screen.queryByRole('link', { name: /AIS-B/ })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: 'Lịch' }))
  const calendar = screen.getByRole('region', { name: 'Lịch theo hạn, giờ Việt Nam' })
  expect(within(calendar).getByRole('heading', { name: '2026-12-02' })).toBeInTheDocument()
  expect(within(calendar).queryByRole('heading', { name: 'Chưa đặt hạn' })).toBeNull()
  expect(rpc.command).not.toHaveBeenCalled()
  expect(rpc.initialize).not.toHaveBeenCalled()
})
it('restores saved filters but lets the URL override them', async () => {
  localStorage.setItem('workos:pipeline:v2:sales', JSON.stringify({ service: 's2' }))
  const first = render(<Pipeline />)
  await screen.findByRole('option', { name: 'Video' })
  expect(screen.getByLabelText('Dịch vụ')).toHaveValue('s2')
  first.unmount()
  history.replaceState(null, '', '/#/admin/pipeline?service=s1')
  render(<Pipeline />)
  await screen.findByRole('option', { name: 'Logo' })
  expect(screen.getByLabelText('Dịch vụ')).toHaveValue('s1')
})
it('recovers from malformed storage and displays an empty filtered view', async () => {
  localStorage.setItem('workos:pipeline:v2:sales', '{invalid')
  render(<Pipeline />)
  await screen.findByRole('option', { name: 'Logo' })
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'missing' } })
  expect(screen.getByText(/Chưa có mục phù hợp/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Xuất CSV dạng xem hiện tại' })).toBeDisabled()
})
