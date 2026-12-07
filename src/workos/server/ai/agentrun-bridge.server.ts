// AgentRun file bridge (server side). Callers (runAgent) authorize the order first.
// Inputs: brief attachments + brand-kit files from the order's immutable snapshot + a context pack (brief, approved knowledge).
// Outputs: files the run wrote are stored as order assets of kind 'agent-draft' — internal only, never shown to customers.
import { getPayloadClient } from '@/workos/lib/payload'
import { approvedInScope, type KnowledgeScope } from '@/workos/lib/knowledge'
import { briefFormSchema, visibleFields, type BriefAnswers } from '@/workos/lib/brief-form'
import type { BrandKit } from '@/workos/lib/brand-kit'
import type { RuntimeConfig } from '@/workos/lib/modules'
import { BRIDGE_LIMITS, bridgeInputPlan, pullPlan, type BridgeSourceFile, type RunBridge } from '@/workos/lib/agent-file-bridge'
import { knowledgeSources } from '../collections/knowledge-service.server'
import { agentRunFiles } from './agentrun.server'
import { storedRuntimeToken } from './runtime-credentials.server'

export type BridgeOrder = { id: string; code: string; customer: string; version?: number; briefAnswers?: BriefAnswers; briefFormSnapshot?: unknown; brandSnapshot?: BrandKit }
type MediaDoc = { id: string; customer?: string; filename?: string; mimeType?: string; filesize?: number; storagePath?: string }

async function transport(runtime: RuntimeConfig) {
  return agentRunFiles(runtime.gatewayUrl, runtime.hasToken ? await storedRuntimeToken(runtime.id) : undefined)
}
async function log(integration: string, status: 'ok' | 'error' | 'info', summary: string) {
  try { await (await import('../actions/integrations')).logIntegrationEvent({ source: 'file', integration, status, summary }) } catch { /* the log never blocks a run */ }
}
async function media(collection: BridgeSourceFile['collection'], id: string, customer: string, role: string): Promise<BridgeSourceFile | null> {
  try {
    const doc = await (await getPayloadClient()).findByID({ collection, id, depth: 0, overrideAccess: true }) as MediaDoc
    if (!doc || String(doc.customer) !== String(customer)) return null
    return { id: String(doc.id), name: doc.filename ?? id, mimeType: doc.mimeType, size: doc.filesize, storagePath: doc.storagePath, collection, role }
  } catch { return null }
}

/** Source files for an order: brief file answers and brand snapshot logos/references, all owned by the order's customer. */
export async function orderBridgeFiles(order: BridgeOrder) {
  const briefFiles: BridgeSourceFile[] = []; const brandFiles: BridgeSourceFile[] = []
  if (order.briefAnswers && order.briefFormSnapshot) {
    const parsed = briefFormSchema.safeParse(order.briefFormSnapshot)
    if (parsed.success) for (const field of visibleFields(parsed.data, order.briefAnswers)) {
      const value = order.briefAnswers[field.key]
      if (field.type !== 'file' || !value) continue
      const f = await media('brief-media', String(value), order.customer, field.key); if (f) briefFiles.push(f)
    }
  }
  const kit = order.brandSnapshot
  if (kit) {
    for (const logo of kit.logos ?? []) { const f = await media('brand-media', String(logo.media), order.customer, `logo-${logo.variant}`); if (f) brandFiles.push(f) }
    for (const ref of kit.references ?? []) if (ref.media) { const f = await media('brand-media', String(ref.media), order.customer, 'tham-khao'); if (f) brandFiles.push(f) }
  }
  return { briefFiles, brandFiles }
}

/**
 * Uploads the run's inputs to AgentRun and returns their file ids. A failed upload never blocks the run: the run still
 * gets the text context in its prompt, and the failure is recorded on the run and in the Kết nối log.
 */
export async function prepareRunInputs(input: { runtime: RuntimeConfig; order?: BridgeOrder; brief: string; scope: KnowledgeScope }) {
  const bridge: RunBridge = { sent: [], received: [], warnings: [] }
  const fileIds: string[] = []
  try {
    const files = input.order ? await orderBridgeFiles(input.order) : { briefFiles: [], brandFiles: [] }
    const knowledge = approvedInScope(await knowledgeSources(), input.scope).map(s => ({ id: s.id, title: s.title, version: s.version, body: s.body }))
    const plan = bridgeInputPlan({ ...files, brief: input.brief, orderCode: input.order?.code, knowledge })
    bridge.warnings.push(...plan.warnings)
    const api = await transport(input.runtime)
    const payload = await getPayloadClient()
    for (const item of plan.inputs) {
      try {
        const data = item.kind === 'context' ? new TextEncoder().encode(item.text) : await payload.readUpload(item.source.storagePath, BRIDGE_LIMITS.maxFileBytes)
        fileIds.push(await api.upload(item.path, data, item.contentType))
        bridge.sent.push({ path: item.path, kind: item.kind, size: data.byteLength })
      } catch (e) { bridge.warnings.push(`Không gửi được ${item.path}: ${e instanceof Error ? e.message : 'lỗi không rõ'}`) }
    }
  } catch (e) { bridge.warnings.push(`Không chuẩn bị được tệp cho AgentRun: ${e instanceof Error ? e.message : 'lỗi không rõ'}`) }
  if (bridge.sent.length || bridge.warnings.length) await log(`runtime:${input.runtime.id}`, bridge.sent.length ? 'ok' : 'error', `Gửi ${bridge.sent.length} tệp cho AgentRun (${bridge.sent.map(s => s.kind === 'context' ? 'ngữ cảnh' : s.kind === 'brief' ? 'brief' : 'thương hiệu').join(', ') || 'không có'})${input.order ? ` · đơn ${input.order.code}` : ''}${bridge.warnings.length ? ` · ${bridge.warnings.length} cảnh báo` : ''}`)
  return { fileIds, bridge }
}

/** Pulls files the run wrote into the order as internal agent drafts. Never changes order state or notifies anyone. */
export async function collectRunOutputs(input: { runtime: RuntimeConfig; remoteRunId: string; order: BridgeOrder; bridge: RunBridge; runId: string }) {
  const bridge = input.bridge
  try {
    const api = await transport(input.runtime)
    let listing = await api.list(input.remoteRunId)
    for (let i = 0; i < 3 && !listing.complete; i++) { await new Promise(r => setTimeout(r, 2000)); listing = await api.list(input.remoteRunId) }
    if (!listing.complete) bridge.warnings.push('AgentRun chưa đồng bộ xong danh sách tệp; có thể thiếu tệp.')
    const plan = pullPlan(listing.files, bridge.sent.map(s => s.path))
    bridge.warnings.push(...plan.warnings)
    const payload = await getPayloadClient()
    const order = await payload.findByID({ collection: 'orders', id: input.order.id, depth: 0, overrideAccess: true }) as BridgeOrder
    for (const item of plan.items) {
      try {
        const data = await api.download(input.remoteRunId, item.path, BRIDGE_LIMITS.maxFileBytes)
        const asset = await payload.create({
          collection: 'order-assets', overrideAccess: true,
          data: { order: order.id, label: item.label, kind: 'agent-draft', version: (order.version ?? 0) + 1, origin: { runtime: 'agentrun', run: input.runId, remoteRun: input.remoteRunId, path: item.path } },
          file: { data, name: item.filename, mimetype: item.mimeType, size: data.byteLength },
        })
        bridge.received.push({ path: item.path, asset: String(asset.id), size: data.byteLength })
      } catch (e) { bridge.warnings.push(`Không lấy được ${item.path}: ${e instanceof Error ? e.message : 'lỗi không rõ'}`) }
    }
  } catch (e) { bridge.warnings.push(`Không đọc được tệp kết quả AgentRun: ${e instanceof Error ? e.message : 'lỗi không rõ'}`) }
  await log(`runtime:${input.runtime.id}`, bridge.received.length || !bridge.warnings.length ? 'ok' : 'error', `Nhận ${bridge.received.length} tệp từ AgentRun làm bản nháp nội bộ · đơn ${input.order.code}`)
  return bridge
}
