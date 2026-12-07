import { z } from 'zod'
import { getPayloadClient } from '@/workos/lib/payload'
import { createHash } from 'node:crypto'
import { chunkKnowledge, knowledgeImportInput, KNOWLEDGE_FILE_MAX_BYTES, retrieveKnowledge, sourceInput, type KnowledgeSource } from '@/workos/lib/knowledge'
import { knowledgeActor, knowledgeOwner, knowledgeSources, jsonKnowledgeRetriever, validateKnowledgeScope } from './knowledge-service.server'
import { APIError } from '../payload-lite'

export async function listKnowledgeSources() {
  const actor = await knowledgeActor()
  const sources = await knowledgeSources()
  return { sources: actor.staff ? sources : sources.filter(s => s.customerId === actor.user.id && ['customer', 'brand'].includes(s.scope)), canManage: actor.canManage, customerId: actor.staff ? undefined : actor.user.id as string }
}
export async function saveKnowledgeSource(input: unknown): Promise<KnowledgeSource> {
  const actor = await knowledgeActor()
  if (actor.staff && !actor.canManage) throw new APIError('Bạn chưa được cấp quyền sửa kiến thức.', 403)
  const encoded = JSON.stringify(input)
  if (!encoded || encoded.length > 120000) throw new APIError('Tài liệu quá lớn.', 400)
  const data = sourceInput.parse(input)
  if (!actor.staff && !['customer', 'brand'].includes(data.scope)) throw new APIError('Khách chỉ được thêm kiến thức của mình.', 403)
  if (!actor.staff && data.agentIds.length) throw new APIError('Studio sẽ gắn tài liệu cho agent sau khi duyệt.', 403)
  const customerId = await knowledgeOwner(data.scope, data.ownerId, actor.staff ? undefined : actor.user.id)
  for (const agentId of data.agentIds) await knowledgeOwner('agent', agentId)
  const sources = await knowledgeSources()
  const prior = data.previousId ? sources.find(s => s.id === data.previousId) : undefined
  if (data.previousId && (!prior || prior.scope !== data.scope || prior.ownerId !== data.ownerId || prior.customerId !== customerId)) throw new APIError('Không tìm thấy phiên bản cùng chủ sở hữu.', 404)
  let body = data.body
  if (data.kind === 'url') {
    if (!data.url) throw new APIError('Nhập URL tài liệu.', 400)
    body = await (await import('./knowledge-url.server')).readKnowledgeUrl(data.url)
  }
  if (data.kind === 'file' && (!data.fileName || !/\.(txt|md)$/i.test(data.fileName))) throw new APIError('Dán văn bản chỉ nhận tệp .txt/.md. PDF, DOCX, XLSX: bạn dùng “Tải tệp lên”.', 400)
  if (!body.trim() || body.length > 100000 || /\x00/.test(body)) throw new APIError('Cần văn bản hợp lệ, tối đa 100.000 ký tự. PDF chỉ nhận văn bản trích xuất.', 400)
  const id = crypto.randomUUID()
  const source: KnowledgeSource = { ...data, body: body.trim(), agentIds: [...new Set(data.agentIds)], id, rootId: prior?.rootId ?? id, customerId, version: prior ? Math.max(...sources.filter(s => s.rootId === prior.rootId).map(s => s.version)) + 1 : 1, status: 'proposed', createdBy: actor.user.id, updatedAt: new Date().toISOString(), chunks: chunkKnowledge(id, body) }
  return await (await getPayloadClient()).create({ collection: 'knowledge-sources', data: source, overrideAccess: true, depth: 0 }) as KnowledgeSource
}
/**
 * Upload a document (base64), extract its text on the server and file it as a proposed "file" version.
 * Same file name in the same scope/owner continues that version chain; identical text to the latest version is a no-op.
 */
export async function importKnowledgeDocument(input: unknown): Promise<{ status: 'created' | 'unchanged'; source: KnowledgeSource; message: string }> {
  const actor = await knowledgeActor()
  if (actor.staff && !actor.canManage) throw new APIError('Bạn chưa được cấp quyền sửa kiến thức.', 403)
  const parsed = knowledgeImportInput.safeParse(input)
  if (!parsed.success) throw new APIError(parsed.error.issues.some(i => i.path[0] === 'dataBase64') ? 'Tệp tối đa 8 MB.' : parsed.error.issues.find(i => i.path[0] === 'fileName')?.message === 'Chỉ nhận PDF, DOCX, XLSX, TXT, MD hoặc CSV.' ? 'Chỉ nhận PDF, DOCX, XLSX, TXT, MD hoặc CSV.' : 'Thông tin tệp không hợp lệ.', 400)
  const data = parsed.data
  if (!actor.staff && !['customer', 'brand'].includes(data.scope)) throw new APIError('Khách chỉ được thêm kiến thức của mình.', 403)
  if (!actor.staff && data.agentIds.length) throw new APIError('Studio sẽ gắn tài liệu cho agent sau khi duyệt.', 403)
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(data.dataBase64)) throw new APIError('Tệp tải lên bị lỗi, bạn chọn lại tệp.', 400)
  const bytes = new Uint8Array(Buffer.from(data.dataBase64, 'base64'))
  if (!bytes.length) throw new APIError('Tệp trống.', 400)
  if (bytes.length > KNOWLEDGE_FILE_MAX_BYTES) throw new APIError('Tệp tối đa 8 MB.', 400)
  const customerId = await knowledgeOwner(data.scope, data.ownerId, actor.staff ? undefined : actor.user.id)
  for (const agentId of data.agentIds) await knowledgeOwner('agent', agentId)
  const { extractDocument, ExtractError } = await import('../knowledge-extract.server')
  let extracted
  try { extracted = extractDocument(data.fileName, bytes) } catch (e) {
    throw new APIError(e instanceof ExtractError ? e.message : 'Không đọc được nội dung tệp. Bạn kiểm tra tệp hoặc dán văn bản.', 400)
  }
  const fileName = data.fileName.replace(/[\\/]/g, '_')
  const sources = await knowledgeSources()
  const sameFile = sources.filter(s => s.kind === 'file' && s.scope === data.scope && s.ownerId === data.ownerId && s.customerId === customerId && (s.file?.name ?? s.fileName ?? '').toLowerCase() === fileName.toLowerCase())
  const latest = sameFile.sort((a, b) => b.version - a.version || b.updatedAt.localeCompare(a.updatedAt))[0]
  const chain = latest ? sources.filter(s => s.rootId === latest.rootId) : []
  const head = chain.sort((a, b) => b.version - a.version)[0]
  if (head && (head.status === 'proposed' || head.status === 'approved') && head.body === extracted.text) {
    return { status: 'unchanged', source: head, message: `Nội dung không thay đổi so với v${head.version}, không tạo phiên bản mới.` }
  }
  const id = crypto.randomUUID()
  const source: KnowledgeSource = {
    scope: data.scope, ownerId: data.ownerId, agentIds: [...new Set(data.agentIds)], kind: 'file',
    title: data.title?.trim() || head?.title || fileName.replace(/\.[^.]+$/, '').slice(0, 160) || fileName,
    body: extracted.text, fileName, previousId: head?.id,
    id, rootId: head?.rootId ?? id, customerId, version: head ? head.version + 1 : 1, status: 'proposed',
    createdBy: actor.user.id, updatedAt: new Date().toISOString(), chunks: chunkKnowledge(id, extracted.text),
    file: { name: fileName, format: extracted.format, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), pages: extracted.pages, sheets: extracted.sheets, truncated: extracted.truncated, chars: extracted.text.length },
  }
  const created = await (await getPayloadClient()).create({ collection: 'knowledge-sources', data: source, overrideAccess: true, depth: 0 }) as KnowledgeSource
  return { status: 'created', source: created, message: `Đã đọc ${extracted.text.length.toLocaleString('vi-VN')} ký tự${extracted.truncated ? ' (đã cắt ở 100.000 ký tự)' : ''}, tạo v${created.version} chờ duyệt.` }
}
export async function testKnowledgeSource(input: unknown) {
  const actor = await knowledgeActor(true)
  const data = z.object({ id: z.string().min(1), question: z.string().trim().min(1).max(2000) }).parse(input)
  const source = (await knowledgeSources()).find(s => s.id === data.id)
  if (!source || source.status !== 'proposed') throw new APIError('Chọn phiên bản chờ duyệt.', 409)
  // Explicit reviewer preview only: proposals never enter normal retrieval or agent execution.
  const hits = retrieveKnowledge([{ ...source, status: 'approved' }], data.question, { customerId: source.customerId, brandId: source.scope === 'brand' ? source.ownerId : undefined, agentId: source.scope === 'agent' ? source.ownerId : source.agentIds[0] })
  await (await getPayloadClient()).update({ collection: 'knowledge-sources', id: source.id, data: { test: { question: data.question, version: source.version, by: actor.user.id, at: new Date().toISOString(), matched: hits.length > 0 } }, overrideAccess: true, depth: 0 })
  return { hits, matched: hits.length > 0, note: 'Chỉ kiểm tra truy xuất từ khóa; người duyệt phải kiểm tra nội dung.' }
}
export async function reviewKnowledgeSource(input: unknown) {
  const actor = await knowledgeActor(true)
  const data = z.object({ id: z.string().min(1), status: z.enum(['approved', 'rejected', 'archived']) }).parse(input)
  const source = (await knowledgeSources()).find(s => s.id === data.id)
  if (!source || source.status !== 'proposed' && data.status !== 'archived' || source?.status === 'archived') throw new APIError('Phiên bản đã thay đổi trạng thái.', 409)
  if (data.status === 'approved' && (!source.test?.matched || source.test.version !== source.version)) throw new APIError('Thử câu hỏi có kết quả trước khi duyệt phiên bản này.', 409)
  return await (await getPayloadClient()).update({ collection: 'knowledge-sources', id: source.id, data: { status: data.status, approvedBy: data.status === 'approved' ? actor.user.id : source.approvedBy, updatedAt: new Date().toISOString() }, overrideAccess: true, depth: 0 }) as KnowledgeSource
}
export async function testKnowledgeRetrieval(input: unknown) {
  const actor = await knowledgeActor()
  if (!actor.staff) throw new APIError('Chỉ Studio được thử toàn bộ kho kiến thức.', 403)
  const data = z.object({ question: z.string().trim().min(1).max(2000), customerId: z.string().max(100).optional(), brandId: z.string().max(100).optional(), agentId: z.string().max(100).optional() }).parse(input)
  await validateKnowledgeScope(data)
  return jsonKnowledgeRetriever.retrieve(data.question, data, 5)
}
