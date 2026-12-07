import { z } from 'zod'
import { appAuth } from '@/workos/lib/app-auth'
import { getPayloadClient } from '@/workos/lib/payload'
import { hasStaffPermission } from '@/workos/lib/staffPermissions'
import { proofWidths, type PageCapture, type ProofPreset } from '@/workos/lib/proof-annotation'
import { APIError } from '../payload-lite'
import type { User } from '../types'
import { assertReviewLinkState, verifyReviewLink } from '../collections/review-link-policy'
import { acceptsCurrentRound } from '../collections/review-acceptance-policy'
import { CAPTURE_MAX_BYTES, CaptureLimiter, captureLabel, captureMimeTypes, checkedCaptureImage, checkedCaptureUrl, firecrawlScreenshotBody, presetNames } from '../collections/proof-capture-policy'

// Captures spend external credits and storage: 8 per order per 10 minutes, 60 per hour for the whole studio.
const perOrder = new CaptureLimiter(8, 10 * 60_000)
const global = new CaptureLimiter(60, 60 * 60_000)
const production = ['queued', 'assigned', 'running', 'revision_requested']
const scopeSchema = z.union([z.object({ code: z.string().trim().min(1).max(100) }), z.object({ token: z.string().min(10).max(2048) })])
const presetSchema = z.enum(['desktop', 'tablet', 'mobile'])

type Scope = { payload: Awaited<ReturnType<typeof getPayloadClient>>; order: any; version: number; staff: boolean; actor: string }

/** Who may add a page capture to which draft version. Staff add it to the next draft while producing, or
 *  to the version under review; the customer owner and a guest link only to the version under review. */
async function captureScope(raw: unknown): Promise<Scope> {
  const scope = scopeSchema.parse(raw)
  const payload = await getPayloadClient()
  if ('token' in scope) {
    const claims = verifyReviewLink(scope.token)
    let round
    try { round = await payload.findByID({ collection: 'review-rounds', id: claims.round, overrideAccess: true, depth: 0 }) } catch { throw new APIError('Link duyệt không còn khả dụng.', 404) }
    assertReviewLinkState(claims, round.reviewLink)
    if (String(round.order) !== claims.order || round.stage !== 'client' || round.status !== 'pending') throw new APIError('Vòng duyệt không còn nhận góp ý.', 409)
    const order = await payload.findByID({ collection: 'orders', id: claims.order, overrideAccess: true, depth: 0 })
    if (!acceptsCurrentRound(order, round)) throw new APIError('Vòng duyệt không còn nhận góp ý.', 409)
    return { payload, order, version: Number(round.version), staff: false, actor: `link:${claims.nonce}` }
  }
  const user = await appAuth.currentUser() as User | null
  if (!user || user.collection !== 'users' || user.active === false) throw new APIError('Vui lòng đăng nhập lại.', 401)
  const found = await payload.find({ collection: 'orders', where: { code: { equals: scope.code } }, limit: 1, depth: 0, user, overrideAccess: false })
  const order = found.docs[0]
  const staff = hasStaffPermission(user, 'work.manage')
  if (!order || (!staff && (user.role !== 'customer' || String(order.customer) !== String(user.id)))) throw new APIError('Không tìm thấy đơn hàng.', 404)
  if (order.status !== 'active') throw new APIError('Đơn không ở trạng thái nhận bản nháp.', 409)
  if (staff && production.includes(order.jobState)) return { payload, order, version: Number(order.version ?? 0) + 1, staff, actor: String(user.id) }
  if (order.jobState !== 'client_review') throw new APIError('Chỉ chụp trang khi bản nháp đang chờ duyệt.', 409)
  return { payload, order, version: Number(order.version ?? 0), staff, actor: String(user.id) }
}

async function orderAssets(s: Scope) {
  return (await s.payload.find({ collection: 'order-assets', where: { order: { equals: s.order.id } }, overrideAccess: true, depth: 0, limit: 0 })).docs.filter((a: any) => String(a.order) === String(s.order.id))
}

/** Customers and guests may only capture the site the studio already put up for review (when there is one). */
async function guardUrl(s: Scope, url: URL) {
  if (s.staff) return
  const hosts = new Set((await orderAssets(s)).flatMap((a: any) => { try { return a.capture?.pageUrl ? [new URL(a.capture.pageUrl).hostname] : [] } catch { return [] } }))
  if (hosts.size && !hosts.has(url.hostname)) throw new APIError(`Chỉ chụp được trang thuộc website đang duyệt (${[...hosts].join(', ')}).`, 400)
}

function limit(s: Scope) {
  const a = perOrder.take(`order:${s.order.id}`), b = a.allowed ? global.take('all') : a
  if (!a.allowed || !b.allowed) throw new APIError(`Bạn chụp trang quá nhanh. Thử lại sau ${Math.max(a.retryAfter, b.retryAfter)} giây.`, 429)
}

async function storeCapture(s: Scope, url: URL, preset: ProofPreset, bytes: Uint8Array, method: PageCapture['method']) {
  const size = checkedCaptureImage(bytes)
  const capture: PageCapture = { pageUrl: url.href, preset, viewportWidth: proofWidths[preset], width: size.width, height: size.height, method, capturedAt: new Date().toISOString() }
  const ext = size.mime === 'image/png' ? 'png' : size.mime === 'image/webp' ? 'webp' : 'jpg'
  const asset = await s.payload.create({ collection: 'order-assets', overrideAccess: true, data: { order: s.order.id, label: captureLabel(url, preset), kind: 'preview', version: s.version, source: 'page-capture', capture, capturedBy: s.actor },
    file: { data: bytes, name: `capture-${preset}-${Date.now()}.${ext}`, mimetype: size.mime, size: bytes.byteLength } })
  return { id: String(asset.id), label: String(asset.label), kind: 'preview' as const, version: s.version, mimeType: size.mime, filename: String(asset.filename ?? ''), filesize: bytes.byteLength, capture, url: asset.storagePath ? await s.payload.signedUrl(asset.storagePath, 600) : undefined }
}

async function fetchImage(source: string) {
  if (source.startsWith('data:image/')) {
    const match = source.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/)
    if (!match) throw new APIError('Dịch vụ chụp trang trả ảnh không hợp lệ.', 502)
    return Uint8Array.from(Buffer.from(match[2], 'base64'))
  }
  const url = new URL(source)
  if (url.protocol !== 'https:' || url.username || url.password) throw new APIError('Dịch vụ chụp trang trả liên kết ảnh không hợp lệ.', 502)
  const { verifyRuntimeHost } = await import('../ai/runtime-network.server')
  await verifyRuntimeHost(url.origin)
  const res = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30_000) })
  if (!res.ok) throw new APIError('Không tải được ảnh chụp từ dịch vụ chụp trang.', 502)
  const type = res.headers.get('content-type') ?? ''
  if (!captureMimeTypes.some(m => type.startsWith(m))) throw new APIError('Dịch vụ chụp trang trả tệp không phải ảnh.', 502)
  if (Number(res.headers.get('content-length') ?? 0) > CAPTURE_MAX_BYTES) throw new APIError('Ảnh chụp lớn hơn 10 MB.', 413)
  const bytes = new Uint8Array(await res.arrayBuffer())
  if (bytes.byteLength > CAPTURE_MAX_BYTES) throw new APIError('Ảnh chụp lớn hơn 10 MB.', 413)
  return bytes
}

/** Server-side full-page screenshot through the existing Firecrawl integration. */
async function firecrawlScreenshot(url: URL, preset: ProofPreset) {
  const key = process.env.FIRECRAWL_API_KEY
  if (!key) throw new APIError('Chưa cấu hình dịch vụ chụp trang tự động (Firecrawl). Bạn tải ảnh chụp toàn trang (PNG/JPEG/WebP) của URL này lên thay thế.', 503)
  const gateway = process.env.LOVABLE_API_KEY
  const endpoint = gateway ? 'https://connector-gateway.lovable.dev/firecrawl/v2/scrape' : 'https://api.firecrawl.dev/v2/scrape'
  const headers: Record<string, string> = gateway ? { Authorization: `Bearer ${gateway}`, 'X-Connection-Api-Key': key, 'Content-Type': 'application/json' } : { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }
  let res: Response
  try { res = await fetch(endpoint, { method: 'POST', redirect: 'error', headers, body: JSON.stringify(firecrawlScreenshotBody(url.href, preset)), signal: AbortSignal.timeout(75_000) }) }
  catch { throw new APIError('Dịch vụ chụp trang không phản hồi. Bạn thử lại hoặc tải ảnh chụp lên.', 504) }
  const result = await res.json().catch(() => ({})) as { success?: boolean; error?: string; data?: { screenshot?: string } }
  if (!res.ok || result.success === false || !result.data?.screenshot) throw new APIError(res.status === 402 || res.status === 429 ? 'Dịch vụ chụp trang đã hết lượt hoặc đang bận. Bạn tải ảnh chụp toàn trang lên thay thế.' : `Không chụp được trang này${result.error ? ` (${String(result.error).slice(0, 160)})` : ''}. Bạn kiểm tra URL hoặc tải ảnh chụp lên.`, 502)
  return fetchImage(result.data.screenshot)
}

/** "Chụp trang": capture a public URL at a device width and store it as a proof image of the draft. */
export async function captureProofPage(input: unknown) {
  const data = z.object({ scope: z.unknown(), url: z.string().max(2048), preset: presetSchema }).parse(input)
  const url = checkedCaptureUrl(data.url)
  const s = await captureScope(data.scope)
  await guardUrl(s, url)
  if (!process.env.FIRECRAWL_API_KEY) await firecrawlScreenshot(url, data.preset) // explains the missing configuration before any lookup
  const { verifyRuntimeHost } = await import('../ai/runtime-network.server')
  try { await verifyRuntimeHost(url.origin) } catch (e) { throw new APIError(e instanceof Error && /nội bộ/.test(e.message) ? 'Tên miền không tồn tại hoặc trỏ về địa chỉ nội bộ; chỉ chụp được trang web công khai.' : e instanceof Error ? e.message : 'Không kiểm tra được tên miền.', 400) }
  limit(s)
  return storeCapture(s, url, data.preset, await firecrawlScreenshot(url, data.preset), 'firecrawl')
}

/** Fallback when automatic capture is unavailable: the reviewer uploads a full-page screenshot of the URL. */
export async function uploadProofPageCapture(input: unknown) {
  const data = z.object({ scope: z.unknown(), url: z.string().max(2048), preset: presetSchema, upload: z.object({ name: z.string().max(180), type: z.string().max(100), dataUrl: z.string().max(14_000_000) }) }).parse(input)
  const url = checkedCaptureUrl(data.url)
  const s = await captureScope(data.scope)
  await guardUrl(s, url)
  const match = data.upload.dataUrl.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/)
  if (!match) throw new APIError('Bạn chọn ảnh PNG/JPEG/WebP.', 400)
  limit(s)
  return storeCapture(s, url, data.preset, Uint8Array.from(Buffer.from(match[2], 'base64')), 'upload')
}

async function staffPdf(input: { code: string; pdfAsset: string }) {
  const user = await appAuth.currentUser() as User | null
  if (!user || user.collection !== 'users' || user.active === false || !hasStaffPermission(user, 'work.manage')) throw new APIError('Bạn không có quyền thêm ảnh trang PDF.', 403)
  const payload = await getPayloadClient()
  const order = (await payload.find({ collection: 'orders', where: { code: { equals: input.code } }, limit: 1, depth: 0, user, overrideAccess: false })).docs[0]
  if (!order) throw new APIError('Không tìm thấy đơn hàng.', 404)
  const pdf = await payload.findByID({ collection: 'order-assets', id: input.pdfAsset, overrideAccess: true, depth: 0 })
  if (String(pdf.order) !== String(order.id) || pdf.kind !== 'preview' || pdf.mimeType !== 'application/pdf') throw new APIError('Không tìm thấy bản nháp PDF.', 404)
  if (Number(pdf.version) < Number(order.version ?? 0)) throw new APIError('Chỉ thêm ảnh trang cho bản nháp hiện tại.', 409)
  return { payload, order, pdf, user }
}

async function storePdfPage(ctx: Awaited<ReturnType<typeof staffPdf>>, page: number, bytes: Uint8Array) {
  const size = checkedCaptureImage(bytes)
  const existing = (await ctx.payload.find({ collection: 'order-assets', where: { order: { equals: ctx.order.id } }, overrideAccess: true, depth: 0, limit: 0 })).docs
    .filter((a: any) => a.source === 'pdf-page' && String(a.pdfAsset) === String(ctx.pdf.id) && a.page === page)
  const ext = size.mime === 'image/png' ? 'png' : size.mime === 'image/webp' ? 'webp' : 'jpg'
  const asset = await ctx.payload.create({ collection: 'order-assets', overrideAccess: true, data: { order: ctx.order.id, label: `${String(ctx.pdf.label).slice(0, 140)} · trang ${page}`, kind: 'preview', version: ctx.pdf.version, source: 'pdf-page', pdfAsset: String(ctx.pdf.id), page, width: size.width, height: size.height },
    file: { data: bytes, name: `page-${page}.${ext}`, mimetype: size.mime, size: bytes.byteLength } })
  for (const old of existing) await ctx.payload.delete({ collection: 'order-assets', id: old.id, overrideAccess: true })
  return { id: String(asset.id), page }
}

/** Studio uploads one page image of a PDF draft (fallback when the server cannot render PDF pages). */
export async function uploadPdfPageImage(input: unknown) {
  const data = z.object({ code: z.string().min(1).max(100), pdfAsset: z.string().min(1).max(300), page: z.number().int().min(1).max(500), upload: z.object({ name: z.string().max(180), type: z.string().max(100), dataUrl: z.string().max(14_000_000) }) }).parse(input)
  const ctx = await staffPdf(data)
  const match = data.upload.dataUrl.match(/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/)
  if (!match) throw new APIError('Bạn chọn ảnh PNG/JPEG/WebP cho trang PDF.', 400)
  return storePdfPage(ctx, data.page, Uint8Array.from(Buffer.from(match[2], 'base64')))
}

/** Render PDF pages to images on the server when poppler's pdftoppm is installed; otherwise say so plainly. */
export async function renderPdfPageImages(input: unknown) {
  const data = z.object({ code: z.string().min(1).max(100), pdfAsset: z.string().min(1).max(300) }).parse(input)
  const ctx = await staffPdf(data)
  const { execFile } = await import('node:child_process')
  const { mkdtemp, readFile, readdir, rm, writeFile } = await import('node:fs/promises')
  const { tmpdir } = await import('node:os')
  const { join } = await import('node:path')
  const run = (cmd: string, args: string[]) => new Promise<void>((resolve, reject) => execFile(cmd, args, { timeout: 90_000 }, error => error ? reject(error) : resolve()))
  try { await run('pdftoppm', ['-v']) } catch (e) { if ((e as { code?: string }).code === 'ENOENT') throw new APIError('Máy chủ chưa có công cụ tách trang PDF. Bạn tải ảnh từng trang (PNG/JPEG) lên để khách ghim trên trang.', 501) }
  const dir = await mkdtemp(join(tmpdir(), 'pdfpages-'))
  try {
    await writeFile(join(dir, 'in.pdf'), await ctx.payload.readUpload(ctx.pdf.storagePath))
    await run('pdftoppm', ['-png', '-r', '110', '-scale-to', '1600', '-l', '40', join(dir, 'in.pdf'), join(dir, 'p')])
    const files = (await readdir(dir)).filter(f => /^p-\d+\.png$/.test(f)).sort((a, b) => Number(a.match(/\d+/)![0]) - Number(b.match(/\d+/)![0]))
    if (!files.length) throw new APIError('Không tách được trang nào từ PDF.', 422)
    const pages: { id: string; page: number }[] = []
    for (const f of files) pages.push(await storePdfPage(ctx, Number(f.match(/\d+/)![0]), new Uint8Array(await readFile(join(dir, f)))))
    return { pages: pages.length }
  } catch (e) {
    if (e instanceof APIError) throw e
    throw new APIError('Không tách được trang PDF. Bạn tải ảnh từng trang lên.', 422)
  } finally { await rm(dir, { recursive: true, force: true }) }
}

