import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Order } from '../store'

const m = vi.hoisted(() => ({ store: vi.fn(), list: vi.fn(), url: vi.fn(), upload: vi.fn(), capture: vi.fn(), page: vi.fn(), sync: vi.fn() }))
vi.mock('../store', () => ({ useStore: m.store, canStaff: () => true }))
vi.mock('@/workos/actions/delivery', () => ({ listOrderAssets: m.list, getOrderAssetUrl: m.url, assignOrderReviewer: vi.fn(), submitOrderDraft: vi.fn(), uploadOrderAsset: m.upload, promoteAgentDraftAsset: vi.fn(), discardAgentDraftAsset: vi.fn() }))
vi.mock('@/workos/actions/review', () => ({ listReviewAgents: vi.fn(), sendReviewToAgent: vi.fn() }))
vi.mock('@/workos/actions/proofCapture', () => ({ captureProofPage: vi.fn(), renderPdfPageImages: vi.fn(), uploadPdfPageImage: m.page, uploadProofPageCapture: m.capture }))
vi.mock('../lib/video-metadata', () => ({ readVideoDuration: async () => undefined }))
import OrderDelivery, { nextPdfPage, openInNewTab, uploadBlockedText } from './OrderDelivery'

const order = { code: 'AIS-1', status: 'active', job: 'running', version: 1 } as unknown as Order
const pdf = { id: 'pdf1', kind: 'preview', version: 1, label: 'Catalogue', filename: 'c.pdf', filesize: 2048, mimeType: 'application/pdf' }
const pageAsset = (page: number) => ({ id: `p${page}`, kind: 'preview', version: 1, label: `Catalogue · trang ${page}`, filename: `page-${page}.png`, filesize: 1024, mimeType: 'image/png', pdfAsset: 'pdf1', page })
const png = (name: string) => new File([new Uint8Array([137, 80, 78, 71])], name, { type: 'image/png' })

beforeEach(() => {
  vi.resetAllMocks()
  m.store.mockReturnValue({ db: { session: { admin: true, member: 's1' }, staff: [], settings: { aiEnabled: false } }, syncApp: m.sync })
  m.sync.mockResolvedValue(true)
  m.list.mockResolvedValue([pdf, pageAsset(1)])
  m.upload.mockResolvedValue({ id: 'a' }); m.capture.mockResolvedValue({ id: 'c' }); m.page.mockResolvedValue({ id: 'p', page: 2 })
})
afterEach(cleanup)

it('appends a single PDF page image after the last page instead of replacing page 1', async () => {
  expect(nextPdfPage([])).toBe(1)
  expect(nextPdfPage([1, 3, 2])).toBe(4)
  render(<OrderDelivery o={order} />)
  const start = await screen.findByLabelText('Số trang bắt đầu Catalogue')
  expect(start).toHaveValue(2)
  fireEvent.change(screen.getByLabelText('Ảnh trang PDF Catalogue'), { target: { files: [png('catalogue-page-2.png')] } })
  await screen.findByText('Đã tải ảnh trang 2.')
  expect(m.page).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ pdfAsset: 'pdf1', page: 2 }))
})

it('numbers several page images from the chosen start page, in file-name order', async () => {
  render(<OrderDelivery o={order} />)
  const start = await screen.findByLabelText('Số trang bắt đầu Catalogue')
  fireEvent.change(start, { target: { value: '5' } })
  fireEvent.change(screen.getByLabelText('Ảnh trang PDF Catalogue'), { target: { files: [png('p10.png'), png('p9.png')] } })
  await screen.findByText('Đã tải 2 ảnh trang (trang 5–6).')
  expect(m.page.mock.calls.map(([input]) => [input.page, input.upload.name])).toEqual([[5, 'p9.png'], [6, 'p10.png']])
})

it('warns before replacing a page that already has an image and rejects an invalid start page', async () => {
  render(<OrderDelivery o={order} />)
  const start = await screen.findByLabelText('Số trang bắt đầu Catalogue')
  fireEvent.change(start, { target: { value: '1' } })
  expect(screen.getByText('Trang 1 đã có ảnh; tải lên sẽ thay ảnh trang này.')).toBeInTheDocument()
  fireEvent.change(start, { target: { value: '0' } })
  expect(screen.getByLabelText('Ảnh trang PDF Catalogue')).toBeDisabled()
})

it('always saves a website screenshot as a capture, even when the file-name field holds text', async () => {
  render(<OrderDelivery o={order} />)
  fireEvent.change(screen.getByLabelText('Tên tệp bàn giao'), { target: { value: 'TEST Catalogue PDF' } })
  fireEvent.change(screen.getByLabelText('URL trang'), { target: { value: 'https://example.com/' } })
  const capture = screen.getByLabelText('Tải ảnh chụp toàn trang')
  expect(capture).toHaveAttribute('name', 'proof-capture')
  expect(screen.getByText('Tải ảnh chụp trang')).toBeInTheDocument()
  fireEvent.change(capture, { target: { files: [png('landing-desktop.png')] } })
  await screen.findByText('Đã thêm ảnh chụp trang (Desktop) vào bản nháp.')
  expect(m.capture).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ url: 'https://example.com/', preset: 'desktop' }))
  expect(m.upload).not.toHaveBeenCalled()
})

it('clears the file name after an ordinary upload so the next file cannot reuse it', async () => {
  render(<OrderDelivery o={order} />)
  const name = screen.getByLabelText('Tên tệp bàn giao')
  fireEvent.change(name, { target: { value: 'Poster khai trương' } })
  fireEvent.change(screen.getByLabelText('Tải tệp đơn hàng'), { target: { files: [png('poster.png')] } })
  await screen.findByText('Đã tải tệp “Poster khai trương”.')
  expect(m.upload).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ label: 'Poster khai trương', kind: 'preview' }))
  expect(name).toHaveValue('')
  expect(screen.getByLabelText('Tải tệp đơn hàng')).toBeDisabled()
})

it('explains the step instead of a generic upload error once the draft is in review, and drops stale errors', async () => {
  expect(uploadBlockedText({ status: 'active', job: 'client_review', version: 1 }, 'preview')).toMatch(/^Bản nháp v1 đang trong vòng duyệt/)
  expect(uploadBlockedText({ status: 'awaiting_deposit', job: 'queued', version: 0 }, 'preview')).toMatch(/chưa nhận cọc/)
  m.upload.mockRejectedValueOnce(new Error('Tệp quá lớn'))
  const view = render(<OrderDelivery o={order} />)
  fireEvent.change(screen.getByLabelText('Tên tệp bàn giao'), { target: { value: 'Poster' } })
  fireEvent.change(screen.getByLabelText('Tải tệp đơn hàng'), { target: { files: [png('poster.png')] } })
  await screen.findByText('Tệp quá lớn')
  view.rerender(<OrderDelivery o={{ ...order, job: 'client_review' } as Order} />)
  await waitFor(() => expect(screen.queryByText('Tệp quá lớn')).not.toBeInTheDocument())
  expect(screen.queryByText('Không thể tải loại tệp này ở bước hiện tại.')).not.toBeInTheDocument()
  expect(screen.getByText(/Bản nháp v1 đang trong vòng duyệt/)).toBeInTheDocument()
})

it('opens "Xem bản nháp" in a tab created on the click, with a link when the tab is blocked', async () => {
  const tab = { closed: false, opener: {}, location: { href: '' }, close: vi.fn() }
  const open = vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
  let resolveUrl: (value: { url: string }) => void = () => {}
  m.url.mockReturnValue(new Promise(resolve => { resolveUrl = resolve }))
  render(<OrderDelivery o={order} />)
  fireEvent.click((await screen.findAllByRole('button', { name: /Xem bản nháp/ }))[0])
  expect(open).toHaveBeenCalledWith('', '_blank') // synchronous with the click, before the URL resolves
  await act(async () => resolveUrl({ url: 'https://files.example/c.pdf' }))
  await waitFor(() => expect(tab.location.href).toBe('https://files.example/c.pdf'))
  expect(tab.opener).toBeNull()

  open.mockReturnValue(null)
  m.url.mockResolvedValue({ url: 'https://files.example/c.pdf' })
  fireEvent.click(screen.getAllByRole('button', { name: /Xem bản nháp/ })[0])
  expect(await screen.findByRole('link', { name: 'Mở tệp' })).toHaveAttribute('href', 'https://files.example/c.pdf')
  open.mockRestore()
})

it('closes the blank tab when the file URL cannot be resolved', async () => {
  const tab = { closed: false, location: { href: '' }, close: vi.fn() }
  vi.spyOn(window, 'open').mockReturnValue(tab as unknown as Window)
  await expect(openInNewTab(async () => { throw new Error('Không tìm thấy tệp.') })).rejects.toThrow('Không tìm thấy tệp.')
  expect(tab.close).toHaveBeenCalled()
  vi.mocked(window.open).mockRestore()
})
