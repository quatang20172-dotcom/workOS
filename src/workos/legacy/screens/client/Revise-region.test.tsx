import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Order } from '../../store'
const m = vi.hoisted(() => ({ order: {} as unknown, persist: vi.fn(), assets: vi.fn() }))
vi.mock('../../store', () => ({ useMine: () => ({ orders: [m.order] }), useStore: () => ({ db: { settings: { extraRevision: 100 } }, syncApp: vi.fn() }), isRevisionBlocked: () => false, revisionsLeft: () => 2 }))
vi.mock('@/workos/actions/delivery', () => ({ listOrderAssets: m.assets }))
vi.mock('@/workos/actions/review', () => ({ persistReviewBatch: m.persist }))
vi.mock('@/workos/actions/payment', () => ({ createManagedRevisionPayment: vi.fn() }))
vi.mock('../../lib/useVoiceInput', () => ({ useVoiceInput: () => ({ supported: false, toggle: vi.fn() }) }))
vi.mock('../../components/ReviewThreads', () => ({ ReviewThreads: () => null }))
vi.mock('../../components/ReviewRoundPanel', () => ({ ReviewRoundPanel: () => null }))
vi.mock('../../components/VersionComparison', () => ({ VersionComparison: () => null }))
vi.mock('../../components/VideoProof', () => ({ VideoProof: () => null, SavedVideoProof: () => null }))
vi.mock('../../components/AiFeedbackPanel', () => ({ AiFeedbackPanel: () => null }))
vi.mock('../../components/Artwork', () => ({ Artwork: () => null }))
import Revise from './Revise'
beforeEach(() => {
  vi.clearAllMocks(); sessionStorage.clear()
  m.assets.mockResolvedValue([])
  m.order = { code: 'DH-REGION', service: 'logo', job: 'client_review', brand: 'Bạn', version: 1, includedRevisions: 2, extraRevisions: 0, price: { total: 100 }, dueAt: Date.now() + 86400000 } as unknown as Order
})
afterEach(cleanup)

it('adds and adjusts a region with standard keyboard-operable number inputs, preserving bounded coordinates', async () => {
  render(<Revise code="DH-REGION" embedded />)
  await waitFor(() => expect(m.assets).toHaveBeenCalled())
  fireEvent.click(screen.getByRole('button', { name: 'Thêm vùng' }))
  const region = screen.getByRole('group', { name: 'Vùng góp ý 1 (%)' })
  fireEvent.change(within(region).getByLabelText('X'), { target: { value: '40' } })
  fireEvent.change(within(region).getByLabelText('Chiều rộng'), { target: { value: '90' } })
  expect(within(region).getByLabelText('Chiều rộng')).toHaveValue(60)
  fireEvent.change(within(region).getByLabelText('Y'), { target: { value: '-10' } })
  expect(within(region).getByLabelText('Y')).toHaveValue(0)
  fireEvent.change(screen.getByLabelText('Nội dung góp ý 1'), { target: { value: 'Bạn đổi màu vùng này' } })
  await waitFor(() => {
    const draft = JSON.parse(sessionStorage.getItem('ais-review-draft:DH-REGION:v1')!)
    expect(draft?.annots[0]).toMatchObject({ kind: 'region', x: 40, y: 0, region: { x: 40, y: 0, width: 60, height: 50 }, text: 'Bạn đổi màu vùng này' })
  })
  const box = screen.getByRole('button', { name: 'Vùng góp ý 1' })
  expect(box.style.left).toBe('40%')
  expect(box.style.width).toBe('60%')
  expect(m.persist).not.toHaveBeenCalled()
})
