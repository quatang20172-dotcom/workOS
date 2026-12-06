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
it.each(['Mũi tên', 'Vẽ tay', 'Chữ', 'Tô sáng'])('adds %s through keyboard controls with vector context', tool => {
  const add = vi.fn()
  render(<ProofCanvas image="/preview.png" label="Ảnh" pins={[]} onSelect={vi.fn()} onAdd={add} />)
  fireEvent.click(screen.getByRole('button', { name: tool }))
  if (tool === 'Chữ') fireEvent.change(screen.getByLabelText('Nhãn chữ'), { target: { value: 'Đổi tiêu đề' } })
  fireEvent.change(screen.getByLabelText('X (%)'), { target: { value: '15' } })
  fireEvent.submit(screen.getByRole('button', { name: 'Thêm ghi chú' }).closest('form')!)
  expect(add).toHaveBeenCalledWith({ x: 15, y: 50 }, undefined, expect.objectContaining({ shape: expect.objectContaining({ color: '#2563eb', stroke: 2, points: expect.arrayContaining([{ x: 15, y: 50 }]) }) }))
})
it('renders persisted shapes as SVG with a selectable thread and escapes text labels', () => {
  const select = vi.fn()
  render(<ProofCanvas image="/preview.png" label="Ảnh" pins={[{ id: 7, x: 20, y: 30, text: 'Thread', proof: { preset: 'desktop', viewportWidth: 1280, scrollY: 0, shape: { tool: 'text', color: '#2563eb', stroke: 2, points: [{ x: 20, y: 30 }], label: '<script>evil()</script>' } } }]} onSelect={select} readOnly />)
  expect(document.querySelector('svg script')).toBeNull()
  expect(document.querySelector('svg text')?.textContent).toBe('<script>evil()</script>')
  fireEvent.click(screen.getByRole('button', { name: /Ghim 1/ }))
  expect(select).toHaveBeenCalledWith(7)
})
