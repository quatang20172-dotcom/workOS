import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ persist: vi.fn(), kits: vi.fn(), sync: vi.fn() }))
vi.mock('@/workos/actions/brand', () => ({ listBrandKits: m.kits }))
vi.mock('@/workos/actions/commerce', () => ({ persistQuote: m.persist }))
vi.mock('../lib/catalog', () => ({ CATALOG: [{ code: 'custom', name: 'Custom' }] }))
vi.mock('../store', () => ({ useMine: () => ({ customer: { id: 'c1', name: 'Customer' } }), useStore: () => ({ db: { catalog: [{ code: 'custom', active: true }] }, syncApp: m.sync }) }))
vi.mock('../router', () => ({ navigate: vi.fn() }))
vi.mock('./BriefFields', () => ({ BriefFields: () => null, BriefSummary: ({ fallback }: { fallback: string }) => <p>{fallback}</p> }))
import CreateBriefQuote from './CreateBriefQuote'
const initialDraft = { serviceCode: 'custom', brand: 'Old brand', brief: 'Old brief', brandKit: 'kit1', briefAnswers: {} }
beforeEach(() => {
  vi.clearAllMocks(); localStorage.clear()
  m.kits.mockResolvedValue([{ id: 'kit1', name: 'Old kit', status: 'active' }])
  m.persist.mockResolvedValue({ ok: true }); m.sync.mockResolvedValue(undefined)
})
afterEach(cleanup)
it('copies brief and kit but submits only after edits and explicit review confirmation', async () => {
  render(<CreateBriefQuote initialDraft={initialDraft} serviceCode="custom" onClose={vi.fn()} />)
  await screen.findByRole('option', { name: 'Old kit' })
  expect(screen.getByLabelText('Tên thương hiệu')).toHaveValue('Old brand')
  expect(screen.getByLabelText('Mô tả yêu cầu')).toHaveValue('Old brief')
  expect(screen.getByLabelText('Bộ thương hiệu')).toHaveValue('kit1')
  expect(m.persist).not.toHaveBeenCalled()
  fireEvent.change(screen.getByLabelText('Mô tả yêu cầu'), { target: { value: 'Edited brief' } })
  fireEvent.click(screen.getByRole('button', { name: 'Xem lại' }))
  expect(m.persist).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Gửi yêu cầu báo giá' }))
  await waitFor(() => expect(m.persist).toHaveBeenCalledWith(expect.objectContaining({ serviceCode: 'custom', brand: 'Old brand', brief: 'Edited brief', brandKit: 'kit1', options: [], rush: false })))
})
it('blocks an archived copied kit until the customer chooses again', async () => {
  m.kits.mockResolvedValue([])
  render(<CreateBriefQuote initialDraft={initialDraft} serviceCode="custom" onClose={vi.fn()} />)
  await waitFor(() => expect(m.kits).toHaveBeenCalled())
  fireEvent.click(screen.getByRole('button', { name: 'Xem lại' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Bộ thương hiệu cũ không còn hoạt động')
  expect(m.persist).not.toHaveBeenCalled()
})
