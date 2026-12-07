import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ mine: vi.fn(), store: vi.fn(), assets: vi.fn(), url: vi.fn(), persist: vi.fn() }))
vi.mock('../../store', async original => ({ ...await original<typeof import('../../store')>(), useMine: m.mine, useStore: m.store }))
vi.mock('@/workos/actions/delivery', () => ({ listOrderAssets: m.assets, getOrderAssetUrl: m.url }))
vi.mock('@/workos/actions/review', () => ({ persistReviewBatch: m.persist }))
vi.mock('../../components/ReviewRoundPanel', () => ({ ReviewRoundPanel: ({ readOnly }: { readOnly?: boolean }) => <p>{readOnly ? 'Read-only rounds' : 'Active rounds'}</p> }))
vi.mock('../../components/VersionComparison', () => ({ VersionComparison: () => <p>Versions</p> }))
vi.mock('../../components/ReviewThreads', () => ({ ReviewThreads: ({ readOnly }: { readOnly?: boolean }) => <p>{readOnly ? 'Read-only comments' : 'Comments'}</p> }))
vi.mock('../../components/AiFeedbackPanel', () => ({ AiFeedbackPanel: () => <p>AI feedback</p> }))
import OrderDetail from './OrderDetail'
import type { Order } from '../../store'
import { resolveAlias } from '../../nav'

const order = { code: 'AIS-1', service: 'logo', brand: 'Studio', customer: 'a', status: 'active', job: 'client_review', version: 2, revisions: [], events: [], price: { total: 100, depositAmount: 50 }, paid: 50, dueAt: Date.now() + 86400000, includedRevisions: 2, revisionsUsed: 0, extraRevisions: 0 } as unknown as Order
beforeEach(() => {
  vi.resetAllMocks()
  localStorage.clear()
  m.mine.mockReturnValue({ orders: [order], payments: [] })
  m.store.mockReturnValue({ db: { settings: { extraRevision: 200000 } }, syncApp: vi.fn() })
  m.assets.mockResolvedValue([{ id: 'v1', label: 'Video draft', kind: 'preview', version: 2, filename: 'draft.mp4', mimeType: 'video/mp4', filesize: 100 }])
  m.url.mockResolvedValue({ url: '/signed-video' })
})
afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks() })
it('opens the old revision URL in Duyet with the real VideoProof and persists a timecode request', async () => {
  const route = resolveAlias('app/don-hang/AIS-1/sua'.split('/'))!
  expect(route[3]).toBe('duyet')
  render(<OrderDetail code={route[2]} tab={route[3]} />)
  expect(screen.getByRole('img', { name: 'Cần bạn duyệt' })).toBeTruthy()
  const video = await screen.findByLabelText('Video draft') as HTMLVideoElement
  Object.defineProperties(video, { duration: { configurable: true, value: 12 }, readyState: { configurable: true, value: 1 }, paused: { configurable: true, value: true } })
  vi.spyOn(video, 'pause').mockImplementation(() => {})
  fireEvent.loadedMetadata(video)
  video.currentTime = 3
  const frame = screen.getByTestId('proof-surface')
  vi.spyOn(frame, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON: () => ({}) })
  // jsdom's PointerEvent drops clientX/Y; the shared annotation layer listens to pointer events.
  for (const type of ['pointerdown', 'pointerup']) fireEvent(frame, new MouseEvent(type, { bubbles: true, clientX: 50, clientY: 50 }))
  fireEvent.change(screen.getByPlaceholderText('Vị trí này cần thay đổi gì?'), { target: { value: 'Đổi cảnh tại đây' } })
  m.persist.mockResolvedValue({ ok: true })
  fireEvent.click(screen.getByRole('button', { name: /Gửi yêu cầu chỉnh sửa \(1 ghi chú\)/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu sửa' }))
  await waitFor(() => expect(m.persist).toHaveBeenCalled())
  expect(m.persist.mock.calls[0][0]).toMatchObject({ order: { code: 'AIS-1' }, annotations: [expect.objectContaining({ kind: 'timecode', assetId: 'v1', timeSec: 3, x: 25, y: 50, text: 'Đổi cảnh tại đây' })] })
})
it('keeps the review tab on remount and shows read-only history after submission', () => {
  m.mine.mockReturnValue({ orders: [{ ...order, job: 'running' }], payments: [] })
  const view = render(<OrderDetail code="AIS-1" tab="duyet" />)
  expect(screen.getByText('Read-only rounds')).toBeTruthy()
  expect(screen.queryByText('Active rounds')).toBeNull()
  expect(screen.queryByRole('img', { name: 'Cần bạn duyệt' })).toBeNull()
  view.unmount()
  render(<OrderDetail code="AIS-1" tab="duyet" />)
  expect(screen.getByText('Read-only comments')).toBeTruthy()
})
it('does not render an order absent from the customer-scoped snapshot', () => {
  m.mine.mockReturnValue({ orders: [], payments: [] })
  render(<OrderDetail code="AIS-1" tab="duyet" />)
  expect(screen.getByText('Không tìm thấy đơn')).toBeTruthy()
  expect(m.assets).not.toHaveBeenCalled()
})

it('offers a retry instead of not found when the snapshot is unavailable', () => {
  m.mine.mockReturnValue({ orders: [], payments: [] })
  const retry = vi.fn().mockResolvedValue(undefined)
  m.store.mockReturnValue({ appLoading: true, syncApp: retry })
  const view = render(<OrderDetail code="AIS-1" />)
  expect(screen.getByRole('status')).toHaveTextContent('Đang tải đơn')
  m.store.mockReturnValue({ appLoadError: 'Không tải được dữ liệu.', syncApp: retry })
  view.rerender(<OrderDetail code="AIS-1" />)
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
  expect(retry).toHaveBeenCalledTimes(1)
})
