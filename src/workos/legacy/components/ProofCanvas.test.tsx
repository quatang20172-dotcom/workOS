import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ProofCanvas } from './ProofCanvas'
afterEach(cleanup)
it('adds a pin through keyboard-operable percentage controls', () => {
  const add = vi.fn()
  render(<ProofCanvas image="/preview.png" label="Ảnh" pins={[]} onSelect={vi.fn()} onAdd={add} />)
  fireEvent.change(screen.getByLabelText('X (%)'), { target: { value: '25' } })
  fireEvent.change(screen.getByLabelText('Y (%)'), { target: { value: '75' } })
  fireEvent.submit(screen.getByRole('button', { name: 'Thêm ghi chú' }).closest('form')!)
  expect(add).toHaveBeenCalledWith({ x: 25, y: 75 }, undefined, { preset: 'desktop', viewportWidth: 1280, scrollY: 0 })
})
it('switches a sandboxed website to screenshot fallback', () => {
  render(<ProofCanvas website label="Trang" pins={[]} onSelect={vi.fn()} onAdd={vi.fn()} />)
  fireEvent.change(screen.getByLabelText('URL trang cần duyệt'), { target: { value: 'https://example.com/page' } })
  fireEvent.submit(screen.getByRole('button', { name: 'Mở trang' }).closest('form')!)
  expect(screen.getByTitle('Trang').getAttribute('sandbox')).toBe('allow-scripts allow-forms')
  fireEvent.click(screen.getByRole('button', { name: /Trang không hiển thị/ }))
  expect(screen.getByLabelText(/Ảnh chụp trang/)).toBeTruthy()
  expect(screen.queryByTitle('Trang')).toBeNull()
})
