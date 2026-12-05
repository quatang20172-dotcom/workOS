import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('@/workos/actions/payment', () => ({ payManagedDepositWithCredit: vi.fn(), payManagedFinalWithCredit: vi.fn(), renewManagedPayment: vi.fn() }))
vi.mock('../../store', () => ({ useMine: vi.fn(), useStore: vi.fn() }))
import { Copy } from './Payment'
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

it('waits for the clipboard promise before confirming success', async () => {
  let resolve!: () => void
  const writeText = vi.fn(() => new Promise<void>(done => { resolve = done }))
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  render(<Copy label="Số tiền" value="1.200.000đ" mono />)
  fireEvent.click(screen.getByRole('button', { name: 'Sao chép Số tiền' }))
  expect(writeText).toHaveBeenCalledWith('1200000')
  expect(screen.queryByText('Đã chép')).toBeNull()
  expect(screen.getByRole('button')).toBeDisabled()
  resolve()
  await screen.findByText('Đã chép')
  expect(screen.getByRole('status')).toHaveTextContent('Đã sao chép Số tiền')
})

it.each([undefined, { writeText: vi.fn().mockRejectedValue(new Error('denied')) }])('shows an actionable error when clipboard is unavailable or denied', async clipboard => {
  vi.stubGlobal('navigator', { clipboard })
  render(<Copy label="Số tài khoản" value="012345" mono />)
  fireEvent.click(screen.getByRole('button', { name: 'Sao chép Số tài khoản' }))
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('chép thông tin thủ công'))
  expect(screen.queryByText('Đã chép')).toBeNull()
  expect(screen.getByRole('button')).not.toBeDisabled()
})
