import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Order } from '../store'

const m = vi.hoisted(() => ({ store: vi.fn(), list: vi.fn(), open: vi.fn(), decide: vi.fn(), sync: vi.fn() }))
vi.mock('../store', () => ({ useStore: m.store, canStaff: () => true }))
vi.mock('@/workos/actions/reviewLinks', () => ({ createReviewLink: vi.fn(), revokeReviewLink: vi.fn() }))
vi.mock('@/workos/actions/reviewRounds', () => ({ listReviewRounds: m.list, openReviewRound: m.open, decideReviewRound: m.decide, setReviewDue: vi.fn(), acceptReviewMinorChanges: vi.fn() }))
import { ReviewRoundPanel, applyRound } from './ReviewRoundPanel'

const order = { code: 'AIS-1', status: 'active', job: 'qc_review', version: 1, revisionsUsed: 0, includedRevisions: 2, extraRevisions: 0 } as unknown as Order
const qc = { id: 'qc1', order: 'o1', version: 1, stage: 'internal_qc', status: 'pending', overdue: false }

beforeEach(() => {
  vi.resetAllMocks()
  m.store.mockReturnValue({ db: { session: { admin: true }, staff: [] }, syncApp: m.sync })
  m.list.mockResolvedValue([qc])
})
afterEach(cleanup)

it('merges a returned round and ignores results that are not rounds', () => {
  expect(applyRound([qc as never], { ...qc, status: 'approved' })).toEqual([{ ...qc, status: 'approved', overdue: false }])
  expect(applyRound([qc as never], { id: 'c1', order: 'o1', version: 1, stage: 'client', status: 'pending' })).toHaveLength(2)
  expect(applyRound([qc as never], { token: 'x', expiresAt: 'y' })).toBeNull()
})

it('shows the pending state at once and updates from the action result without waiting for the app sync', async () => {
  let approve: (value: unknown) => void = () => {}
  m.decide.mockReturnValue(new Promise(resolve => { approve = resolve }))
  m.sync.mockReturnValue(new Promise(() => {})) // a slow snapshot must not hold the panel
  render(<ReviewRoundPanel o={order} staff />)
  fireEvent.click(await screen.findByRole('button', { name: 'Duyệt' }))
  expect(screen.getByRole('status')).toHaveTextContent('Đang duyệt…')
  expect(screen.getByRole('button', { name: 'Duyệt' })).toBeDisabled()
  await act(async () => approve({ ...qc, status: 'approved' }))
  expect(await screen.findByText('Kiểm tra nội bộ · Studio · Đã duyệt')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Mở vòng khách duyệt' })).toBeEnabled()
  expect(m.list).toHaveBeenCalledTimes(1) // no blocking refetch after the action
  expect(m.sync).toHaveBeenCalledTimes(1)

  let opened: (value: unknown) => void = () => {}
  m.open.mockReturnValue(new Promise(resolve => { opened = resolve }))
  fireEvent.click(screen.getByRole('button', { name: 'Mở vòng khách duyệt' }))
  expect(screen.getByRole('status')).toHaveTextContent('Đang mở vòng khách duyệt…')
  await act(async () => opened({ id: 'c1', order: 'o1', version: 1, stage: 'client', status: 'pending' }))
  expect(await screen.findByText('Duyệt khách hàng · Khách hàng · Chờ quyết định')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Tạo link duyệt' })).toBeEnabled()
})

it('keeps the rounds on screen while a state change refetches them', async () => {
  const view = render(<ReviewRoundPanel o={order} staff />)
  await screen.findByText('Kiểm tra nội bộ · Studio · Chờ quyết định')
  m.list.mockReturnValue(new Promise(() => {}))
  view.rerender(<ReviewRoundPanel o={{ ...order, job: 'client_review' } as Order} staff />)
  expect(screen.queryByText('Đang tải vòng duyệt…')).not.toBeInTheDocument()
  expect(screen.getByText('Kiểm tra nội bộ · Studio · Chờ quyết định')).toBeInTheDocument()
})
