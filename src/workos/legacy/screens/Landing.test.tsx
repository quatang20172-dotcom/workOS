import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ store: vi.fn(), storefront: vi.fn(), navigate: vi.fn() }))
vi.mock('../store', () => ({ useStore: m.store, activeServices: (db: { catalog: { active: boolean }[] }) => db.catalog.filter(service => service.active) }))
vi.mock('../router', () => ({ navigate: m.navigate }))
vi.mock('@/workos/actions/resources', () => ({ getResourceStorefront: m.storefront }))
import Landing from './Landing'
beforeEach(() => {
  vi.resetAllMocks()
  m.store.mockReturnValue({ db: { catalog: [], session: { client: { loggedIn: false } } } })
  m.storefront.mockResolvedValue([])
})
afterEach(cleanup)
it('hides packages and resource links when the public catalogs are empty', async () => {
  const { container } = render(<Landing />)
  await waitFor(() => expect(m.storefront).toHaveBeenCalled())
  expect(screen.queryByRole('heading', { name: 'Gói trọn gói' })).toBeNull()
  expect(screen.queryByRole('link', { name: 'Kho tài nguyên' })).toBeNull()
  expect(container.querySelectorAll('main > section')).toHaveLength(5)
  expect(container.querySelector('.landing-marquee')).toBeNull()
  expect(container.querySelectorAll('h1')).toHaveLength(1)
  fireEvent.click(screen.getAllByRole('button', { name: 'Đặt việc' })[0])
  expect(m.navigate).toHaveBeenCalledWith('/dang-nhap/dat-viec')
})
it('uses only active package rows and their current prices in six ordered blocks', () => {
  m.store.mockReturnValue({ db: { catalog: [
    { code: 'sme-weekly', name: 'Gói đang bán', desc: 'Nội dung gói hiện hành', basePrice: 2345678, active: true, includedRevisions: 4, slaDays: 6 },
    { code: 'sme-sales', name: 'Gói đã tắt', active: false },
  ], session: { client: { loggedIn: true } } } })
  const { container } = render(<Landing />)
  expect(screen.getByRole('heading', { name: 'Gói đang bán' })).toBeTruthy()
  expect(screen.queryByText('Gói đã tắt')).toBeNull()
  expect(screen.getByText('Nội dung gói hiện hành')).toBeTruthy()
  expect(container.textContent).toContain('2.345.678')
  expect(container.querySelectorAll('main > section')).toHaveLength(6)
  expect(Array.from(container.querySelectorAll('main > section h2')).map(h => h.textContent)).toEqual([
    'Từ một tin nhắn đến tệp hoàn chỉnh.', 'Gói trọn gói', 'Duyệt bởi người trước khi giao.', 'Bảng giá dịch vụ', 'Hãy biến nó thành thứ có thể dùng được.',
  ])
  fireEvent.click(screen.getAllByRole('button', { name: 'Đặt việc' })[0])
  expect(m.navigate).toHaveBeenCalledWith('/app/dat-viec')
})
it('keeps the resource link hidden when the storefront fails', async () => {
  m.storefront.mockRejectedValue(new Error('offline'))
  render(<Landing />)
  await waitFor(() => expect(m.storefront).toHaveBeenCalled())
  expect(screen.queryByRole('link', { name: 'Kho tài nguyên' })).toBeNull()
})
