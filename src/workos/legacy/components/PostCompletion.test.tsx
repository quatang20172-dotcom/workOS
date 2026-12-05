import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ get: vi.fn(), save: vi.fn(), quote: vi.fn() }))
vi.mock('@/workos/actions/postCompletion', () => ({ getPostCompletion: m.get, saveOrderFeedback: m.save }))
vi.mock('./CreateBriefQuote', () => ({ default: (props: unknown) => { m.quote(props); return <p>Editable brief form</p> } }))
import PostCompletion from './PostCompletion'
const draft = { serviceCode: 'logo', brand: 'Copied brand', brandKit: 'kit1', brief: 'Copied brief', briefAnswers: { goal: 'Sales' } }
beforeEach(() => {
  vi.clearAllMocks()
  m.get.mockResolvedValue({ feedback: null, draft, packages: [{ code: 'sme-weekly', name: 'Live weekly', price: 123000 }] })
  m.save.mockImplementation(async (_code, value) => ({ ...value, submittedAt: '2026-12-05T00:00:00Z' }))
})
afterEach(cleanup)
it('requires a star choice, leaves consent unchecked and persists explicit customer input', async () => {
  render(<PostCompletion code="AIS-1" />)
  const save = await screen.findByRole('button', { name: 'Lưu đánh giá' })
  expect(save).toBeDisabled()
  expect(screen.getByRole('checkbox', { name: 'Cho phép dùng làm portfolio' })).not.toBeChecked()
  fireEvent.click(screen.getByRole('radio', { name: '3 ★' }))
  fireEvent.change(screen.getByLabelText('Góp ý'), { target: { value: 'Please improve' } })
  fireEvent.click(save)
  await screen.findByText('Đã lưu đánh giá.')
  expect(m.save).toHaveBeenCalledWith('AIS-1', { rating: 3, comment: 'Please improve', portfolioConsent: false })
})
it('opens a copied editable draft without submitting it, and passes a real recommended package', async () => {
  render(<PostCompletion code="AIS-1" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Đặt lại việc này' }))
  expect(m.quote).toHaveBeenLastCalledWith(expect.objectContaining({ initialDraft: draft, serviceCode: 'logo' }))
  expect(m.save).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Chọn gói' }))
  expect(m.quote).toHaveBeenLastCalledWith(expect.objectContaining({ serviceCode: 'sme-weekly' }))
})
it('offers retry for loading failure and preserves feedback on a save failure', async () => {
  m.get.mockRejectedValueOnce(new Error('Load failed'))
  render(<PostCompletion code="AIS-1" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Thử lại' }))
  fireEvent.click(await screen.findByRole('radio', { name: '2 ★' }))
  fireEvent.change(screen.getByLabelText('Góp ý'), { target: { value: 'Keep this' } })
  m.save.mockRejectedValueOnce(new Error('Save failed'))
  fireEvent.click(screen.getByRole('button', { name: 'Lưu đánh giá' }))
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Save failed'))
  expect(screen.getByLabelText('Góp ý')).toHaveValue('Keep this')
})
