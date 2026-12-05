import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ mine: vi.fn(), store: vi.fn() }))
vi.mock('../../store', () => ({ useMine: m.mine, useStore: m.store }))
vi.mock('@/workos/actions/payment', () => ({ cancelManagedSubscription: vi.fn(), createManagedPlanPayment: vi.fn() }))
vi.mock('../../components/CreateBriefQuote', () => ({ default: () => null }))
import Packages from './Packages'
import Plans from './Plans'
afterEach(cleanup)

it('uses the shared stacked table with labelled package values', () => {
  m.mine.mockReturnValue({ customer: { industry: '', goal7Days: '' } })
  m.store.mockReturnValue({ db: { catalog: [{ code: 'sme-weekly', name: 'Gói tuần', active: true, basePrice: 1000000, includedRevisions: 2, slaDays: 4 }] } })
  render(<Packages />)
  const table = screen.getByRole('table', { name: 'So sánh gói dịch vụ' })
  expect(table.classList.contains('ui1-table')).toBe(true)
  const cells = within(table).getAllByRole('cell')
  expect(cells.map(cell => cell.querySelector('.ui1-cell-label')?.textContent)).toEqual(['Gói', 'Giá VND', 'Cọc 50%', 'Ngày mục tiêu', 'Vòng sửa'])
  expect(table.textContent).toContain('500.000')
})

it('keeps the sorted ledger and order links in labelled records without a minimum width', () => {
  m.mine.mockReturnValue({ customer: {}, credit: 20, ledger: [{ id: 'old', t: 1, delta: 30, text: 'Nạp' }, { id: 'new', t: 2, delta: -10, text: 'Thanh toán', orderCode: 'DH-1' }] })
  m.store.mockReturnValue({ syncApp: vi.fn() })
  render(<Plans />)
  const table = screen.getByRole('table', { name: 'Sổ credit' })
  expect(table.className).not.toContain('min-w-')
  expect(table.classList.contains('ui1-table')).toBe(true)
  expect(within(table).getAllByRole('row')[1].textContent).toContain('Thanh toán')
  expect(within(table).getByRole('link', { name: 'Thanh toán' }).getAttribute('href')).toBe('#/app/don-hang/DH-1')
  expect(table.querySelectorAll('.ui1-cell-label')).toHaveLength(6)
})
