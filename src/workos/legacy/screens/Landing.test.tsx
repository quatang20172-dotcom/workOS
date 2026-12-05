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
  expect(screen.queryByRole('tab', { name: 'Gói trọn gói' })).toBeNull()
  expect(screen.queryByRole('link', { name: 'Kho tài nguyên' })).toBeNull()
  expect(container.querySelectorAll('main > section')).toHaveLength(7)
  expect(screen.getByText(/Bảng giá đang được cập nhật/)).toBeTruthy()
  expect(container.querySelector('.landing-marquee')).toBeNull()
  expect(container.querySelectorAll('h1')).toHaveLength(1)
  expect(screen.getAllByRole('link', { name: 'Đặt việc' })[0].getAttribute('href')).toBe('#/dang-nhap/dat-viec')
  // hero: primary order CTA, secondary pricing link and trust line
  expect(screen.getAllByRole('link', { name: 'Đặt việc ngay' }).length).toBeGreaterThanOrEqual(2)
  expect(screen.getByRole('link', { name: 'Xem bảng giá' })).toBeTruthy()
  expect(container.textContent).toContain('Thanh toán VietQR')
})
it('shows one pricing section with package/service tabs using only active rows', () => {
  m.store.mockReturnValue({ db: { catalog: [
    { code: 'sme-weekly', name: 'Gói đang bán', desc: 'Nội dung gói hiện hành', basePrice: 2345678, active: true, includedRevisions: 4, slaDays: 6 },
    { code: 'sme-sales', name: 'Gói đã tắt', active: false },
    { code: 'logo', name: 'Logo tối giản', desc: 'Logo vector', basePrice: 990000, active: true, includedRevisions: 3, slaDays: 3 },
  ], session: { client: { loggedIn: true } } } })
  const { container } = render(<Landing />)
  expect(screen.getByRole('heading', { name: 'Gói đang bán' })).toBeTruthy()
  expect(screen.queryByText('Gói đã tắt')).toBeNull()
  expect(screen.getByText('Nội dung gói hiện hành')).toBeTruthy()
  expect(container.textContent).toContain('2.345.678')
  expect(container.querySelectorAll('main > section')).toHaveLength(7)
  expect(Array.from(container.querySelectorAll('main > section h2')).map(h => h.textContent)).toEqual([
    'Bạn sẽ nhận được gì.', 'Từ một tin nhắn đến tệp hoàn chỉnh.', 'Duyệt bởi người trước khi giao.', 'Giá rõ từ đầu.', 'Rõ trước khi bắt đầu.', 'Hãy biến nó thành thứ có thể dùng được.',
  ])
  expect(container.querySelectorAll('h1')).toHaveLength(1)
  expect(screen.getByRole('tab', { name: 'Gói trọn gói' }).getAttribute('aria-selected')).toBe('true')
  expect(screen.queryByText('Logo tối giản')).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: 'Dịch vụ lẻ' }))
  expect(screen.getByRole('heading', { name: 'Logo tối giản' })).toBeTruthy()
  expect(screen.queryByText('Gói đang bán')).toBeNull()
  expect(screen.getAllByRole('link', { name: 'Đặt việc' })[0].getAttribute('href')).toBe('#/app/dat-viec')
})
it('keeps the resource link hidden when the storefront fails', async () => {
  m.storefront.mockRejectedValue(new Error('offline'))
  render(<Landing />)
  await waitFor(() => expect(m.storefront).toHaveBeenCalled())
  expect(screen.queryByRole('link', { name: 'Kho tài nguyên' })).toBeNull()
})

it('labels sample work honestly, lazy-loads below-the-fold images and lists the new FAQs', () => {
  const { container } = render(<Landing />)
  expect(screen.getAllByText('MẪU MINH HỌA')).toHaveLength(4)
  expect(container.textContent).toContain('không phải dự án của khách hàng')
  const imgs = Array.from(container.querySelectorAll('img'))
  expect(imgs[0].getAttribute('loading')).toBeNull()
  for (const img of imgs.slice(1)) expect(img.getAttribute('loading')).toBe('lazy')
  for (const img of imgs) { expect(img.getAttribute('width')).toBeTruthy(); expect(img.getAttribute('height')).toBeTruthy() }
  for (const q of ['Bao lâu thì tôi nhận được sản phẩm?', 'Tôi được sửa bao nhiêu lần?', 'Nếu tôi không hài lòng thì sao?']) expect(container.textContent).toContain(q)
  expect(container.querySelector('[data-testid="landing-sticky-cta"]')).toBeTruthy()
  expect(container.querySelector('a[href="#/dieu-khoan"]')).toBeTruthy()
})

it('keeps all navigation CTAs as links and the mobile CTA in document flow', () => {
  const { container } = render(<Landing />)
  expect(screen.getByRole('link', { name: 'Xem bảng giá' }).getAttribute('href')).toBe('#bang-gia')
  expect(screen.getByRole('link', { name: 'Đăng nhập' }).getAttribute('href')).toBe('#/dang-nhap')
  expect(container.querySelector('[data-testid="landing-sticky-cta"]')?.classList.contains('fixed')).toBe(false)
  expect(container.querySelector('figcaption')?.classList.contains('bg-studio-dark')).toBe(true)
})
