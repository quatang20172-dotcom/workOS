import { cleanup, render, screen, fireEvent } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { legalDefaults } from '@/workos/lib/legal'
const m = vi.hoisted(() => ({ load: vi.fn() }))
vi.mock('@/workos/actions/legal', () => ({ getPublicLegal: m.load }))
import Legal from './Legal'
beforeEach(() => m.load.mockResolvedValue(legalDefaults))
afterEach(cleanup)
it.each([['terms', 'Điều khoản dịch vụ'], ['privacy', 'Chính sách bảo mật'], ['refund', 'Chính sách hoàn tiền / hủy']] as const)('renders %s with a public policy and three links', async (kind, title) => {
  const { container } = render(<Legal kind={kind} />)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(title)
  expect(await screen.findByText('Phiên bản: 2026-12-05')).toBeTruthy()
  for (const route of ['dieu-khoan', 'bao-mat', 'hoan-tien']) expect(container.querySelector(`a[href="#/${route}"]`)).toBeTruthy()
  expect(container.querySelector('script')).toBeNull()
})
it('shows a recoverable error when the policy cannot load', async () => {
  m.load.mockRejectedValueOnce(new Error('offline'))
  render(<Legal kind="terms" />)
  expect(await screen.findByRole('alert')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
  expect(await screen.findByText('Phiên bản: 2026-12-05')).toBeTruthy()
})
