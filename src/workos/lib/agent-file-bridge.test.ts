import { describe, expect, it } from 'vitest'
import { BRIDGE_LIMITS, bridgeInputPlan, bridgeSummary, contextPackMarkdown, outputMime, pullPlan, safeSegment, type BridgeSourceFile } from './agent-file-bridge'

const file = (over: Partial<BridgeSourceFile> = {}): BridgeSourceFile => ({ id: 'm1', name: 'logo.png', mimeType: 'image/png', size: 1000, storagePath: 'brand-media/m1/logo.png', collection: 'brand-media', role: 'logo-primary', ...over })
describe('input plan', () => {
  it('always sends the brief and knowledge context first, then brief and brand files under inputs/', () => {
    const plan = bridgeInputPlan({ brief: 'Làm logo quán cà phê', orderCode: 'DH-1', knowledge: [{ id: 'k1', title: 'Giọng văn', version: 2, body: 'Thân thiện' }], briefFiles: [file({ id: 'b1', name: 'Ảnh mặt tiền.JPG', collection: 'brief-media', role: 'photo' })], brandFiles: [file()] })
    expect(plan.inputs.map(i => i.path)).toEqual(['inputs/context/brief.md', 'inputs/context/kien-thuc.md', 'inputs/brief/photo-Ảnh_mặt_tiền.JPG', 'inputs/thuong-hieu/logo-primary-logo.png'])
    const knowledge = plan.inputs[1]
    expect(knowledge.kind === 'context' && knowledge.text).toContain('[source:k1]')
    expect(plan.inputs[2]).toMatchObject({ kind: 'brief', source: { collection: 'brief-media', id: 'b1' } })
    expect(plan.warnings).toEqual([])
  })
  it('skips missing storage, oversize files, duplicates, and respects count/total caps', () => {
    const many = Array.from({ length: 30 }, (_, i) => file({ id: `m${i}`, name: `ref${i}.png` }))
    const plan = bridgeInputPlan({ brief: 'x', knowledge: [], briefFiles: [file({ id: 'nofile', storagePath: undefined }), file({ id: 'big', size: BRIDGE_LIMITS.maxFileBytes + 1 })], brandFiles: [file(), file(), ...many] })
    expect(plan.inputs.length).toBe(BRIDGE_LIMITS.maxInputs)
    expect(plan.warnings.some(w => w.includes('chưa có tệp'))).toBe(true)
    expect(plan.warnings.some(w => w.includes('10 MB'))).toBe(true)
    expect(plan.warnings.some(w => w.includes('quá 20 tệp'))).toBe(true)
    expect(new Set(plan.inputs.map(i => i.path)).size).toBe(plan.inputs.length)
  })
  it('makes path segments safe (no directories, no leading dots)', () => {
    expect(safeSegment('../../etc/passwd')).toBe('passwd')
    expect(safeSegment('.env')).toBe('env')
    expect(safeSegment('a b/c?d.pdf')).toBe('c_d.pdf')
    expect(safeSegment('')).toBe('tep')
  })
  it('caps the knowledge pack and says when nothing is approved', () => {
    expect(contextPackMarkdown({ brief: 'b', knowledge: [] }).knowledge).toContain('Chưa có kiến thức')
    const huge = contextPackMarkdown({ brief: 'b', knowledge: [{ id: 'k', title: 't', version: 1, body: 'x'.repeat(BRIDGE_LIMITS.maxContextChars * 2) }] })
    expect(huge.knowledge.length).toBeLessThan(BRIDGE_LIMITS.maxContextChars + 1000)
  })
})
describe('pull plan', () => {
  it('returns only new, readable, storable outputs as text/plain or whitelisted types', () => {
    const plan = pullPlan([
      { path: 'inputs/context/brief.md', size_bytes: 10 },
      { path: 'out/logo.png', size_bytes: 2000, content_type: 'image/png', modified_at: '2026-12-07T02:00:00Z' },
      { path: 'out/caption.md', size_bytes: 300, modified_at: '2026-12-07T01:00:00Z' },
      { path: 'out/.cache/x.json', size_bytes: 5 },
      { path: 'out/model.psd', size_bytes: 5 },
      { path: 'out/secret.txt', size_bytes: 5, unreadable: true },
      { path: 'out/huge.mp4', size_bytes: BRIDGE_LIMITS.maxFileBytes + 1 },
      { path: 'empty.txt', size_bytes: 0 },
    ], ['inputs/context/brief.md'])
    expect(plan.items.map(i => [i.path, i.mimeType, i.filename])).toEqual([['out/logo.png', 'image/png', 'logo.png'], ['out/caption.md', 'text/plain', 'caption.md.txt']])
    expect(plan.items[0].label).toBe('Agent · out/logo.png')
    expect(plan.warnings.length).toBe(3)
  })
  it('caps the number of pulled files', () => {
    const files = Array.from({ length: 15 }, (_, i) => ({ path: `out/${i}.txt`, size_bytes: 10 }))
    expect(pullPlan(files, []).items.length).toBe(BRIDGE_LIMITS.maxOutputs)
  })
  it('maps output types by extension, then content type', () => {
    expect(outputMime('a.JPG')).toBe('image/jpeg')
    expect(outputMime('a.csv')).toBe('text/plain')
    expect(outputMime('noext', 'application/pdf')).toBe('application/pdf')
    expect(outputMime('noext', 'text/html; charset=utf-8')).toBe('text/plain')
    expect(outputMime('a.exe', 'application/octet-stream')).toBeNull()
    expect(bridgeSummary({ sent: [{ path: 'a', kind: 'context', size: 1 }], received: [], warnings: ['w'] })).toBe('Gửi 1 tệp · 1 cảnh báo')
  })
})
