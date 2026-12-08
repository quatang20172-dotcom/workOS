import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Order } from '../store'

const m = vi.hoisted(() => ({ store: vi.fn(), list: vi.fn(), open: vi.fn(), sync: vi.fn(), toast: vi.fn() }))
vi.mock('../store', () => ({ useStore: m.store, canStaff: () => true }))
vi.mock('sonner', () => ({ toast: { error: m.toast, success: vi.fn(), warning: vi.fn() } }))
vi.mock('@/workos/actions/reviewLinks', () => ({ createReviewLink: vi.fn(), revokeReviewLink: vi.fn() }))
vi.mock('@/workos/actions/reviewRounds', () => ({ listReviewRounds: m.list, openReviewRound: m.open, decideReviewRound: vi.fn(), setReviewDue: vi.fn(), acceptReviewMinorChanges: vi.fn() }))
import { ReviewRoundPanel } from './ReviewRoundPanel'

const base = { code: 'AIS-1', status: 'active', version: 1, revisionsUsed: 1, includedRevisions: 2, extraRevisions: 0 }
beforeEach(() => {
  vi.resetAllMocks()
  m.store.mockReturnValue({ db: { session: { admin: true }, staff: [] }, syncApp: m.sync })
  m.sync.mockResolvedValue(true)
})
afterEach(cleanup)

it('explains that a revised version is needed after the customer asks for changes, with a link to submit it', async () => {
  m.list.mockResolvedValue([
    { id: 'qc1', order: 'o1', version: 1, stage: 'internal_qc', status: 'approved', overdue: false },
    { id: 'c1', order: 'o1', version: 1, stage: 'client', status: 'changes_requested', overdue: false },
  ])
  render(<ReviewRoundPanel o={{ ...base, job: 'revision_requested' } as unknown as Order} staff />)
  expect(await screen.findByText(/Cần nộp bản sửa v2 trước khi mở vòng duyệt mới\./)).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Nộp bản sửa' })).toHaveAttribute('href', '#/admin/viec/AIS-1?tab=tep')
  expect(screen.queryByRole('button', { name: /Mở vòng/ })).toBeNull()
})

it('surfaces a rejected open-round action as an alert and a toast', async () => {
  m.list.mockResolvedValue([])
  m.open.mockRejectedValue(new Error('Vòng duyệt đã tồn tại.'))
  render(<ReviewRoundPanel o={{ ...base, job: 'submitted' } as unknown as Order} staff />)
  fireEvent.click(await screen.findByRole('button', { name: 'Mở vòng Kiểm tra nội bộ' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Vòng duyệt đã tồn tại.')
  expect(m.toast).toHaveBeenCalledWith('Vòng duyệt đã tồn tại.')
})
