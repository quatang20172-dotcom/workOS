import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('@/workos/actions/resourceAdmin', () => ({ listAdminProducts: vi.fn(async () => ({ ok: true, products: [], services: [] })), addCouponCodes: vi.fn(), deleteAdminProduct: vi.fn(), saveAdminProduct: vi.fn() }))
import ResourceProducts from './ResourceProducts'
afterEach(cleanup)
it('has one add product button in the empty state and a searchable toolbar', async () => {
  render(<ResourceProducts />)
  await screen.findByText('Chưa có sản phẩm nào trong kho.')
  expect(screen.getAllByRole('button', { name: 'Thêm sản phẩm' })).toHaveLength(1)
  expect(screen.getByRole('textbox', { name: 'Tìm sản phẩm' })).toBeInTheDocument()
})
