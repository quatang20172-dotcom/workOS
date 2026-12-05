import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ store: vi.fn() }))
vi.mock('../../store', async original => ({ ...await original<typeof import('../../store')>(), useMine: () => ({ quotes: [] }), useStore: m.store }))
import QuoteDetail from './QuoteDetail'
afterEach(cleanup)

it('keeps the customer deep link loading until the snapshot finishes', () => {
  m.store.mockReturnValue({ appLoading: true, appLoadError: '' })
  const { rerender } = render(<QuoteDetail code="BG-DEEP" />)
  expect(screen.getByRole('status')).toHaveTextContent('Đang tải báo giá')
  expect(screen.queryByText('Không tìm thấy báo giá')).toBeNull()
  m.store.mockReturnValue({ appLoading: false, appLoadError: '' })
  rerender(<QuoteDetail code="BG-DEEP" />)
  expect(screen.getByRole('heading', { name: 'Không tìm thấy báo giá' })).toBeTruthy()
})
