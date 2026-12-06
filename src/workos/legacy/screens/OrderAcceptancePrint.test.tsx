import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { getOrderAcceptance } from '@/workos/actions/reviewRounds'

const m = vi.hoisted(() => ({ load: vi.fn() }))
vi.mock('@/workos/actions/reviewRounds', () => ({ getOrderAcceptance: m.load }))
import OrderAcceptancePrint from './OrderAcceptancePrint'

const hash = 'a'.repeat(64)
const filename = `${'video'.repeat(90)}.mp4`
const record: Awaited<ReturnType<typeof getOrderAcceptance>> = {
  hash,
  snapshot: {
    orderCode: 'AIS-1', roundNumber: 2, studio: { name: 'AI Studio', taxId: null }, customer: { name: 'Khách A', brand: '' },
    decision: 'approved', approver: 'review_link', approvedAt: '2026-12-06T12:00:00.000Z', timeZone: 'Asia/Ho_Chi_Minh',
    note: '', scope: '', ipHash: 'b'.repeat(64), deliverables: [{ filename, kind: 'preview', version: 2 }],
  },
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); m.load.mockReset() })

it('renders printable Vietnamese evidence, absolute local time and wrapping for long URLs and filenames', async () => {
  m.load.mockResolvedValue(record)
  const print = vi.spyOn(window, 'print').mockImplementation(() => {})
  const { container } = render(<OrderAcceptancePrint code="AIS-1" roundId="r1" staff={false} />)
  expect(await screen.findByRole('heading', { name: 'Biên bản nghiệm thu' })).toBeTruthy()
  expect(screen.getByText('Nguồn duyệt: Liên kết duyệt')).toBeTruthy()
  expect(screen.getByText(filename).closest('article')?.className).toContain('[overflow-wrap:anywhere]')
  expect(container.querySelector('time')?.getAttribute('datetime')).toBe(record.snapshot.approvedAt)
  expect(container.querySelector('time')?.textContent).toContain('06/12/2026')
  expect(container.querySelector('time')?.textContent).toContain('19:00:00')
  expect(screen.getByRole('link', { name: new RegExp(hash) }).getAttribute('href')).toContain(`#/xac-minh-nghiem-thu/${hash}`)
  expect(container.querySelector('style')?.textContent).toContain('size: A4')
  const button = screen.getByRole('button', { name: 'In / Lưu PDF' })
  expect(button.closest('nav')?.className).toContain('print:hidden')
  fireEvent.click(button)
  expect(print).toHaveBeenCalledOnce()
})

it('allows a retry when the document could not be loaded', async () => {
  m.load.mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce(record)
  render(<OrderAcceptancePrint code="AIS-1" roundId="r1" staff />)
  expect(await screen.findByRole('alert')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }))
  expect(await screen.findByRole('heading', { name: 'Biên bản nghiệm thu' })).toBeTruthy()
  expect(m.load).toHaveBeenCalledTimes(2)
})
