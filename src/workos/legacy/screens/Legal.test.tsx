import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import Legal from './Legal'
afterEach(cleanup)
it.each([['terms', 'Điều khoản dịch vụ', '#/quyen-rieng-tu'], ['privacy', 'Chính sách quyền riêng tư', '#/dieu-khoan']] as const)('renders the %s summary with one h1 and a cross link', (kind, title, other) => {
  const { container } = render(<Legal kind={kind} />)
  expect(container.querySelectorAll('h1')).toHaveLength(1)
  expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(title)
  expect(container.querySelector(`a[href="${other}"]`)).toBeTruthy()
})
