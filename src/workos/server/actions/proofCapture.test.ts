import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const m = vi.hoisted(() => ({ currentUser: vi.fn(), find: vi.fn(), findByID: vi.fn(), create: vi.fn(), delete: vi.fn(), signedUrl: vi.fn(), readUpload: vi.fn(), verify: vi.fn() }))
vi.mock('@/workos/lib/app-auth', () => ({ appAuth: { currentUser: m.currentUser } }))
vi.mock('@/workos/lib/payload', () => ({ getPayloadClient: async () => m }))
vi.mock('../ai/runtime-network.server', async () => ({ ...(await vi.importActual<object>('../ai/runtime-network.server')), verifyRuntimeHost: m.verify }))
import { captureProofPage, renderPdfPageImages, uploadPdfPageImage, uploadProofPageCapture } from './proofCapture'
function png(width: number, height: number) {
  const b = new Uint8Array(33); b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
  const v = new DataView(b.buffer); v.setUint32(16, width); v.setUint32(20, height); return b
}

const customer = { id: 'c', collection: 'users', role: 'customer', active: true }
const staff = { id: 's', collection: 'users', role: 'admin', active: true }
let order: Record<string, unknown>
let assets: Record<string, unknown>[]
const dataUrl = (bytes: Uint8Array) => `data:image/png;base64,${Buffer.from(bytes).toString('base64')}`
let n = 0
beforeEach(() => {
  vi.resetAllMocks()
  order = { id: `o${++n}`, code: 'DH-1', customer: 'c', status: 'active', jobState: 'client_review', version: 2 }
  assets = []
  m.find.mockImplementation(async ({ collection }: { collection: string }) => ({ docs: collection === 'orders' ? [order] : assets }))
  m.findByID.mockImplementation(async ({ id }: { id: string }) => { const a = assets.find(x => x.id === id); if (!a) throw new Error('missing'); return a })
  m.create.mockImplementation(async ({ data, file }: { data: Record<string, unknown>; file: { name: string } }) => { const doc = { ...data, id: `a${assets.length + 1}`, filename: file.name, storagePath: `order-assets/x/${file.name}` }; assets.push(doc); return doc })
  m.signedUrl.mockResolvedValue('https://signed/capture.png')
  m.verify.mockResolvedValue(undefined)
})
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })

it('explains in Vietnamese when Firecrawl is not configured, without creating an asset', async () => {
  vi.stubEnv('FIRECRAWL_API_KEY', '')
  m.currentUser.mockResolvedValue(customer)
  await expect(captureProofPage({ scope: { code: 'DH-1' }, url: 'https://example.com', preset: 'desktop' })).rejects.toThrow(/Chưa cấu hình dịch vụ chụp trang/)
  expect(m.create).not.toHaveBeenCalled()
})
it('captures a full page through Firecrawl and stores it as a preview of the version under review', async () => {
  vi.stubEnv('FIRECRAWL_API_KEY', 'fc-key'); vi.stubEnv('LOVABLE_API_KEY', '')
  const fetch = vi.fn(async () => new Response(JSON.stringify({ success: true, data: { screenshot: dataUrl(png(360, 4200)) } }), { status: 200 }))
  vi.stubGlobal('fetch', fetch)
  m.currentUser.mockResolvedValue(customer)
  const result = await captureProofPage({ scope: { code: 'DH-1' }, url: 'https://example.com/landing', preset: 'mobile' })
  expect(fetch).toHaveBeenCalledWith('https://api.firecrawl.dev/v2/scrape', expect.objectContaining({ method: 'POST', redirect: 'error' }))
  expect(JSON.parse((fetch.mock.calls[0] as unknown as [string, { body: string }])[1].body)).toMatchObject({ url: 'https://example.com/landing', mobile: true, formats: [{ fullPage: true, viewport: { width: 360 } }] })
  expect(m.create).toHaveBeenCalledWith(expect.objectContaining({ collection: 'order-assets', data: expect.objectContaining({ kind: 'preview', version: 2, source: 'page-capture', capture: expect.objectContaining({ pageUrl: 'https://example.com/landing', preset: 'mobile', width: 360, height: 4200, method: 'firecrawl' }) }) }))
  expect(result).toMatchObject({ mimeType: 'image/png', url: 'https://signed/capture.png', label: 'Chụp trang · example.com/landing · Mobile' })
})
it('rejects private URLs and DNS that points inside before spending a capture', async () => {
  vi.stubEnv('FIRECRAWL_API_KEY', 'fc-key')
  const fetch = vi.fn(); vi.stubGlobal('fetch', fetch)
  m.currentUser.mockResolvedValue(customer)
  await expect(captureProofPage({ scope: { code: 'DH-1' }, url: 'http://169.254.169.254/latest', preset: 'desktop' })).rejects.toThrow()
  m.verify.mockRejectedValueOnce(new Error('Máy chủ trỏ đến địa chỉ nội bộ hoặc không hợp lệ; dùng kết nối HTTPS được bảo vệ.'))
  await expect(captureProofPage({ scope: { code: 'DH-1' }, url: 'https://rebind.example.com', preset: 'desktop' })).rejects.toThrow(/nội bộ/)
  expect(fetch).not.toHaveBeenCalled()
})
it('keeps customers on the website under review, lets staff add the next draft, and rate-limits per order', async () => {
  m.currentUser.mockResolvedValue(customer)
  const upload = (url: string) => uploadProofPageCapture({ scope: { code: 'DH-1' }, url, preset: 'desktop', upload: { name: 'p.png', type: 'image/png', dataUrl: dataUrl(png(1280, 3000)) } })
  await upload('https://example.com/')
  await expect(upload('https://other.example.org/')).rejects.toThrow(/website đang duyệt/)
  m.currentUser.mockResolvedValue(staff); order.jobState = 'running'
  await upload('https://other.example.org/')
  expect(assets.at(-1)).toMatchObject({ version: 3, capture: expect.objectContaining({ method: 'upload' }) })
  for (let i = 0; i < 6; i++) await upload('https://example.com/')
  await expect(upload('https://example.com/')).rejects.toThrow(/quá nhanh/)
})
it('refuses non-image uploads and customers outside a review', async () => {
  m.currentUser.mockResolvedValue(customer)
  await expect(uploadProofPageCapture({ scope: { code: 'DH-1' }, url: 'https://example.com', preset: 'desktop', upload: { name: 'x.svg', type: 'image/svg+xml', dataUrl: 'data:image/svg+xml;base64,PHN2Zz4=' } })).rejects.toThrow()
  order.jobState = 'running'
  await expect(uploadProofPageCapture({ scope: { code: 'DH-1' }, url: 'https://example.com', preset: 'desktop', upload: { name: 'p.png', type: 'image/png', dataUrl: dataUrl(png(1280, 3000)) } })).rejects.toThrow(/đang chờ duyệt/)
  expect(m.create).not.toHaveBeenCalled()
})
it('stores PDF page images for staff only and replaces a page uploaded twice', async () => {
  assets.push({ id: 'pdf', order: order.id, kind: 'preview', version: 2, mimeType: 'application/pdf', label: 'Catalogue', storagePath: 'p/pdf' })
  m.currentUser.mockResolvedValue(customer)
  const page = (n: number) => uploadPdfPageImage({ code: 'DH-1', pdfAsset: 'pdf', page: n, upload: { name: 'p.png', type: 'image/png', dataUrl: dataUrl(png(1200, 1700)) } })
  await expect(page(1)).rejects.toThrow(/quyền/)
  m.currentUser.mockResolvedValue(staff)
  await page(1); await page(1)
  expect(assets.filter(a => a.pdfAsset === 'pdf')).toHaveLength(2)
  expect(m.delete).toHaveBeenCalledTimes(1)
  expect(assets.at(-1)).toMatchObject({ source: 'pdf-page', page: 1, version: 2, label: 'Catalogue · trang 1' })
})
it('renders PDF pages when pdftoppm exists, otherwise points staff to the upload fallback', async () => {
  assets.push({ id: 'pdf', order: order.id, kind: 'preview', version: 2, mimeType: 'application/pdf', label: 'Catalogue', storagePath: 'p/pdf' })
  m.currentUser.mockResolvedValue(staff)
  const pdf = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 400]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF'
  m.readUpload.mockResolvedValue(new TextEncoder().encode(pdf))
  try { expect(await renderPdfPageImages({ code: 'DH-1', pdfAsset: 'pdf' })).toEqual({ pages: 1 }); expect(assets.at(-1)).toMatchObject({ source: 'pdf-page', page: 1, label: 'Catalogue · trang 1' }) }
  catch (e) { expect(String(e)).toMatch(/tải ảnh từng trang/) }
})
