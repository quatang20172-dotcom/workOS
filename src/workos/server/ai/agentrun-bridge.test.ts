import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { RuntimeConfig } from '@/workos/lib/modules'

type Doc = Record<string, unknown> & { id: string }
const m = vi.hoisted(() => ({ store: {} as Record<string, Doc[]>, files: new Map<string, Uint8Array>(), seq: 0, events: [] as unknown[] }))
vi.mock('./runtime-network.server', () => ({ verifyRuntimeHost: async () => undefined }))
vi.mock('./runtime-credentials.server', () => ({ storedRuntimeToken: async () => 'stored-key' }))
vi.mock('../actions/integrations', () => ({ logIntegrationEvent: async (e: unknown) => { m.events.push(e) } }))
vi.mock('@/workos/lib/payload', () => {
  const col = (c: string) => (m.store[c] ??= [])
  const client = {
    find: async ({ collection }: { collection: string }) => ({ docs: col(collection).map(d => structuredClone(d)) }),
    findByID: async ({ collection, id }: { collection: string; id: string }) => { const d = col(collection).find(x => x.id === String(id)); if (!d) throw new Error('nf'); return structuredClone(d) },
    create: async ({ collection, data, file }: { collection: string; data: Doc; file?: { data: Uint8Array; name: string; mimetype: string } }) => { const d = { ...data, id: `${collection}-${++m.seq}`, ...(file ? { filename: file.name, mimeType: file.mimetype, filesize: file.data.length } : {}) }; col(collection).push(d); return d },
    readUpload: async (path: string) => { const f = m.files.get(path); if (!f) throw new Error('missing'); return f },
  }
  return { getPayloadClient: async () => client }
})
import { collectRunOutputs, prepareRunInputs } from './agentrun-bridge.server'
import { executeAgentRun } from './agentrun.server'

const runtime: RuntimeConfig = { id: 'rt', name: 'AgentRun', kind: 'agentrun', status: 'connected', hasToken: true, createdAt: '' }
const order = { id: 'o1', code: 'DH-1', customer: 'c1', version: 1, brandSnapshot: { id: 'bk1', customer: 'c1', logos: [{ media: 'bm1', variant: 'primary', onDark: false }], references: [{ media: 'bm2', note: '' }, { media: 'bm-other', note: '' }] }, briefAnswers: { photo: 'bf1' }, briefFormSnapshot: { version: 1, fields: [{ key: 'photo', label: 'Ảnh', type: 'file', required: false }] } }
const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status })
let fetchMock: ReturnType<typeof vi.fn>
beforeEach(() => {
  m.seq = 0; m.events = []; m.files.clear()
  m.store = {
    orders: [{ ...order } as unknown as Doc],
    'brief-media': [{ id: 'bf1', customer: 'c1', filename: 'mat-tien.jpg', mimeType: 'image/jpeg', filesize: 3, storagePath: 'brief-media/bf1/mat-tien.jpg' }],
    'brand-media': [{ id: 'bm1', customer: 'c1', filename: 'logo.png', mimeType: 'image/png', filesize: 4, storagePath: 'brand-media/bm1/logo.png' }, { id: 'bm2', customer: 'c1', filename: 'moodboard.pdf', mimeType: 'application/pdf', filesize: 2, storagePath: 'brand-media/bm2/moodboard.pdf' }, { id: 'bm-other', customer: 'c2', filename: 'x.png', storagePath: 'brand-media/x' }],
    'knowledge-sources': [{ id: 'k1', rootId: 'k1', scope: 'customer', ownerId: 'c1', customerId: 'c1', agentIds: [], kind: 'text', title: 'Giọng văn', body: 'Thân thiện, ngắn gọn', version: 1, status: 'approved', chunks: [] }, { id: 'k2', rootId: 'k2', scope: 'customer', ownerId: 'c2', customerId: 'c2', agentIds: [], kind: 'text', title: 'Khách khác', body: 'bí mật', version: 1, status: 'approved', chunks: [] }, { id: 'k3', rootId: 'k3', scope: 'customer', ownerId: 'c1', customerId: 'c1', agentIds: [], kind: 'text', title: 'Chưa duyệt', body: 'nháp', version: 1, status: 'proposed', chunks: [] }],
    'order-assets': [],
  }
  m.files.set('brief-media/bf1/mat-tien.jpg', new Uint8Array([1, 2, 3]))
  m.files.set('brand-media/bm1/logo.png', new Uint8Array([4, 5, 6, 7]))
  m.files.set('brand-media/bm2/moodboard.pdf', new Uint8Array([8, 9]))
  fetchMock = vi.fn(async (url: string, init: RequestInit) => {
    const u = new URL(url)
    if (u.pathname === '/v2/files' && init.method === 'POST') return json({ file: { file_id: `file_${u.searchParams.get('path')!.replace(/[^a-zA-Z0-9]/g, '_')}`, status: 'ready' }, upload: { method: 'PUT', url: '/v2/files/x', expires_at: '' } }, 201)
    if (u.pathname === '/v2/runs/run_remote/files') return json({ run_id: 'run_remote', complete: true, truncated: false, files: [{ path: 'inputs/context/brief.md', size_bytes: 10, modified_at: '' }, { path: 'out/logo-v1.png', size_bytes: 3, content_type: 'image/png', modified_at: '2026-12-07T02:00:00Z' }, { path: 'out/notes.md', size_bytes: 5, modified_at: '2026-12-07T01:00:00Z' }] })
    if (u.pathname.startsWith('/v2/runs/run_remote/files/')) return u.pathname.endsWith('notes.md') ? new Response('fail', { status: 500 }) : new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-length': '3' } })
    return json({}, 404)
  })
  vi.stubGlobal('fetch', fetchMock)
})

describe('AgentRun file bridge', () => {
  it('uploads the context pack, brief attachments and brand files of the order customer only', async () => {
    const { fileIds, bridge } = await prepareRunInputs({ runtime, order: order as never, brief: 'Làm logo', scope: { customerId: 'c1', brandId: 'bk1', agentId: 'a1' } })
    expect(bridge.sent.map(s => s.path)).toEqual(['inputs/context/brief.md', 'inputs/context/kien-thuc.md', 'inputs/brief/photo-mat-tien.jpg', 'inputs/thuong-hieu/logo-primary-logo.png', 'inputs/thuong-hieu/tham-khao-moodboard.pdf'])
    expect(fileIds).toHaveLength(5)
    const uploads = fetchMock.mock.calls.filter(([url]) => String(url).includes('/v2/files'))
    expect(uploads[0][1].headers.Authorization).toBe('Bearer stored-key')
    expect(uploads[0][1].headers['Content-Type']).toBe('application/octet-stream')
    expect(new URL(uploads[0][0]).searchParams.get('sha256')).toMatch(/^[0-9a-f]{64}$/)
    expect(uploads[0][1].redirect).toBe('manual')
    const knowledge = new TextDecoder().decode(uploads[1][1].body as Uint8Array)
    expect(knowledge).toContain('Thân thiện'); expect(knowledge).not.toContain('bí mật'); expect(knowledge).not.toContain('nháp')
    expect(m.events).toHaveLength(1)
  })
  it('keeps going when one upload fails and records a warning', async () => {
    m.files.delete('brand-media/bm2/moodboard.pdf')
    const { fileIds, bridge } = await prepareRunInputs({ runtime, order: order as never, brief: 'x', scope: { customerId: 'c1' } })
    expect(fileIds).toHaveLength(4)
    expect(bridge.warnings.some(w => w.includes('moodboard'))).toBe(true)
  })
  it('pulls new run files back as internal agent drafts, never previews, and skips inputs', async () => {
    const bridge = await collectRunOutputs({ runtime, remoteRunId: 'run_remote', order: order as never, runId: 'local', bridge: { sent: [{ path: 'inputs/context/brief.md', kind: 'context', size: 10 }], received: [], warnings: [] } })
    expect(bridge.received.map(r => r.path)).toEqual(['out/logo-v1.png'])
    expect(bridge.warnings.some(w => w.includes('out/notes.md'))).toBe(true)
    expect(m.store['order-assets']).toHaveLength(1)
    expect(m.store['order-assets'][0]).toMatchObject({ order: 'o1', kind: 'agent-draft', version: 2, mimeType: 'image/png', origin: { remoteRun: 'run_remote', path: 'out/logo-v1.png' } })
  })
  it('attaches file ids to the AgentRun run without changing the cost cap', async () => {
    vi.stubEnv('AGENTRUN_MAX_COST_USD', '1')
    fetchMock.mockImplementation(async (url: string, init: RequestInit) => String(url).endsWith('/runs') ? json({ run_id: 'run_x' }) : json({ status: 'completed', result: { final_answer: 'ok' } }))
    await executeAgentRun({ token: 'k', agentId: 'agent-1', instructions: 'i', prompt: 'p', fileIds: ['f1', 'f2', 'f1'], maxCostUsd: 3 })
    const body = JSON.parse(String(fetchMock.mock.calls[0][1].body))
    expect(body.file_ids).toEqual(['f1', 'f2'])
    expect(body.max_cost_usd).toBe(1)
    vi.unstubAllEnvs()
  })
})
