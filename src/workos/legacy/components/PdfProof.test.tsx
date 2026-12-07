import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
vi.mock('@/workos/actions/delivery', () => ({ getOrderAssetUrl: vi.fn().mockResolvedValue({ url: '/signed.pdf' }) }))
import { PdfProof } from './PdfProof'
afterEach(cleanup)
const pdf = { id: 'pdf', label: 'Catalogue', url: '/cat.pdf' }
const pages = [{ id: 'p1', page: 1, url: '/p1.png' }, { id: 'p2', page: 2, url: '/p2.png' }]
it('pins on a rendered page and reports the page number', () => {
  const add = vi.fn()
  render(<PdfProof pdf={pdf} pages={pages} marks={[{ id: 1, x: 10, y: 10, text: 'Trang một', page: 1 }]} onSelect={vi.fn()} onAdd={add} />)
  expect(screen.getByAltText('Catalogue · trang 1')).toBeTruthy()
  expect(screen.getByRole('button', { name: /Ghim 1: Trang một/ })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Trang sau' }))
  expect(screen.getByAltText('Catalogue · trang 2')).toBeTruthy()
  expect(screen.queryByRole('button', { name: /Ghim 1: Trang một/ })).toBeNull()
  fireEvent.submit(screen.getByRole('button', { name: 'Thêm ghi chú' }).closest('form')!)
  expect(add).toHaveBeenCalledWith({ x: 50, y: 50 }, undefined, expect.objectContaining({ preset: 'desktop' }), 2)
})
it('jumps to the page of a selected mark', () => {
  render(<PdfProof pdf={pdf} pages={pages} marks={[{ id: 4, x: 10, y: 10, text: 'Trang hai', page: 2 }]} active={4} onSelect={vi.fn()} readOnly />)
  expect(screen.getByAltText('Catalogue · trang 2')).toBeTruthy()
})
it('falls back to the PDF viewer with a page-level comment when no page images exist', () => {
  const add = vi.fn()
  render(<PdfProof pdf={pdf} pages={[]} marks={[]} onSelect={vi.fn()} onAdd={add} />)
  fireEvent.change(screen.getByLabelText('Trang PDF đang xem'), { target: { value: '3' } })
  expect(screen.getByTitle('Catalogue').getAttribute('src')).toBe('/cat.pdf#page=3&view=Fit')
  fireEvent.click(screen.getByRole('button', { name: 'Góp ý cho trang 3' }))
  expect(add).toHaveBeenCalledWith({ x: 50, y: 50 }, undefined, expect.anything(), 3)
})
