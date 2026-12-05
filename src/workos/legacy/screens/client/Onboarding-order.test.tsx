import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ update: vi.fn(), complete: vi.fn(), navigate: vi.fn(), sync: vi.fn(), save: vi.fn() }))
vi.mock('@/workos/actions/appAuth', () => ({ updateAppProfile: m.update, completeAppOnboarding: m.complete }))
vi.mock('../../router', () => ({ navigate: m.navigate }))
vi.mock('../../store', () => ({
  useMine: () => ({ customer: { contact: 'Buyer', channel: 'email', businessName: '' } }),
  useStore: () => ({ db: { catalog: [] }, saveProfile: m.save, syncApp: m.sync }),
}))
import Onboarding from './Onboarding'
afterEach(() => { cleanup(); vi.resetAllMocks() })
it('finishes onboarding at the order page after saving the profile', async () => {
  m.update.mockResolvedValue({ ok: true }); m.sync.mockResolvedValue(undefined)
  render(<Onboarding orderIntent />)
  fireEvent.click(screen.getByRole('button', { name: 'Tiếp tục' }))
  fireEvent.click(screen.getByRole('button', { name: 'Đặt việc đầu tiên' }))
  await waitFor(() => expect(m.navigate).toHaveBeenCalledWith('/app/dat-viec'))
  expect(m.update).toHaveBeenCalled()
  expect(m.sync).toHaveBeenCalled()
})
it('preserves the order destination when optional onboarding is skipped', async () => {
  m.complete.mockResolvedValue({ ok: true }); m.sync.mockResolvedValue(undefined)
  render(<Onboarding orderIntent />)
  fireEvent.click(screen.getByRole('button', { name: 'Bỏ qua, điền sau' }))
  await waitFor(() => expect(m.navigate).toHaveBeenCalledWith('/app/dat-viec'))
})
it('skipping ordinary onboarding returns to the dashboard', async () => {
  m.complete.mockResolvedValue({ ok: true }); m.sync.mockResolvedValue(undefined)
  render(<Onboarding />)
  fireEvent.click(screen.getByRole('button', { name: 'Bỏ qua, điền sau' }))
  await waitFor(() => expect(m.navigate).toHaveBeenCalledWith('/app'))
})
