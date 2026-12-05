import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Customer } from '../../store'

const m = vi.hoisted(() => ({
  customer: { id: 'customer', name: 'Alice', contact: 'Alice', businessName: '', industry: '', phone: '', channel: 'email' } as Partial<Customer>,
  catalog: [] as { code: string; active: boolean }[],
  updateAppProfile: vi.fn(), completeAppOnboarding: vi.fn(), saveProfile: vi.fn(), syncApp: vi.fn(), navigate: vi.fn(),
}))
vi.mock('../../store', () => ({
  useMine: () => ({ customer: m.customer }),
  useStore: () => ({ ...m, db: { catalog: m.catalog, session: { client: { email: 'alice@example.test' } } } }),
}))
vi.mock('@/workos/actions/appAuth', () => ({ updateAppProfile: m.updateAppProfile, completeAppOnboarding: m.completeAppOnboarding }))
vi.mock('../../router', () => ({ navigate: m.navigate }))
vi.mock('../../components/AccountData', () => ({ default: () => <section>Dữ liệu & quyền riêng tư</section> }))
import Account from './Account'
import Onboarding from './Onboarding'

beforeEach(() => {
  vi.clearAllMocks()
  m.catalog = [{ code: 'sme-weekly', active: true }]
  m.updateAppProfile.mockResolvedValue({ ok: true })
  m.completeAppOnboarding.mockResolvedValue({ ok: true })
  m.syncApp.mockResolvedValue(undefined)
})
afterEach(cleanup)

it('edits shared profile fields in Account and saves through updateAppProfile', async () => {
  render(<Account />)
  expect((screen.getByLabelText('Doanh nghiệp / thương hiệu (tùy chọn)') as HTMLInputElement).value).toBe('')
  fireEvent.change(screen.getByLabelText('Ngành'), { target: { value: 'Bán lẻ' } })
  fireEvent.change(screen.getByLabelText('Số điện thoại'), { target: { value: '0901234567' } })
  fireEvent.click(screen.getByRole('button', { name: 'Lưu thay đổi' }))
  await screen.findByRole('status')
  expect(m.updateAppProfile).toHaveBeenCalledWith(expect.objectContaining({ contact: 'Alice', businessName: '', industry: 'Bán lẻ', phone: '0901234567' }))
  expect(m.syncApp).toHaveBeenCalled()
  expect(screen.getByText('Dữ liệu & quyền riêng tư')).toBeTruthy()
})

it.each([true, false])('finishes onboarding and selects a recommended package only when active=%s', async active => {
  m.catalog[0].active = active
  render(<Onboarding />)
  fireEvent.change(screen.getByLabelText('Ngành'), { target: { value: 'Bán lẻ' } })
  fireEvent.change(screen.getByLabelText('Bạn muốn có gì trong 7 ngày tới?'), { target: { value: 'Lịch nội dung tuần' } })
  fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
  fireEvent.change(screen.getByLabelText('Số điện thoại'), { target: { value: '0901234567' } })
  fireEvent.click(screen.getByRole('button', { name: 'Đặt việc đầu tiên' }))
  await waitFor(() => expect(m.navigate).toHaveBeenCalledWith(active ? '/app/dat-viec/sme-weekly' : '/app/dat-viec'))
  expect(m.updateAppProfile).toHaveBeenCalledWith(expect.objectContaining({ industry: 'Bán lẻ', phone: '0901234567', goal7Days: 'Lịch nội dung tuần' }))
})

it('persists skipping onboarding before leaving', async () => {
  render(<Onboarding />)
  fireEvent.click(screen.getByRole('button', { name: 'Bỏ qua, điền sau' }))
  await waitFor(() => expect(m.navigate).toHaveBeenCalledWith('/app'))
  expect(m.completeAppOnboarding).toHaveBeenCalledOnce()
  expect(m.updateAppProfile).not.toHaveBeenCalled()
})

it('keeps onboarding open when saving fails', async () => {
  m.updateAppProfile.mockResolvedValue({ ok: false, error: 'Chưa thể lưu hồ sơ.' })
  render(<Onboarding />)
  fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
  fireEvent.click(screen.getByRole('button', { name: 'Đặt việc đầu tiên' }))
  expect((await screen.findByRole('alert')).textContent).toBe('Chưa thể lưu hồ sơ.')
  expect(m.navigate).not.toHaveBeenCalled()
})
