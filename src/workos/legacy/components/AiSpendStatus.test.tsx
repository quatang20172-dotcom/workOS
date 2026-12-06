import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { AgentRunCredit, formatAiCost } from './AiSpendStatus'

const { getAccount } = vi.hoisted(() => ({ getAccount: vi.fn() }))
vi.mock('@/workos/actions/modules', () => ({ getAgentRunAccount: getAccount }))

afterEach(() => { cleanup(); vi.resetAllMocks() })

it('rounds VND after conversion and distinguishes known zero from unknown', () => {
  expect(formatAiCost(.00006, 25_500)).toBe('$0.0001 (≈ 2 ₫)')
  expect(formatAiCost(0, 25_500)).toBe('$0.00 (≈ 0 ₫)')
  expect(formatAiCost(undefined, 25_500)).toBe('Chưa rõ giá')
})

it('shows the low-credit warning in the compact view', async () => {
  getAccount.mockResolvedValue({ ok: true, lowCredit: true, total_usd: 3,
    account: { balance_usd: 1.5, monthly_cap_usd: null, month_to_date_usd: 3, hard_stop: false } })
  render(<AgentRunCredit rate={25_500} refreshKey="initial" compact />)
  expect(await screen.findByText('Sắp hết credit AgentRun, lượt mới có thể bị từ chối (402).')).toBeInTheDocument()
})

it('does not present a balance when the provider omits account data', async () => {
  getAccount.mockResolvedValue({ ok: true, lowCredit: false, total_usd: 3, account: null })
  render(<AgentRunCredit rate={25_500} refreshKey="initial" />)
  expect(await screen.findByRole('status')).toBeInTheDocument()
  expect(await screen.findByText('AgentRun không cung cấp thông tin tài khoản cho kết nối này.')).toBeInTheDocument()
  expect(screen.queryByText('Số dư')).not.toBeInTheDocument()
})
