import { describe, expect, it } from 'vitest'
import type { AgentConfig, AgentRun } from '@/workos/lib/modules'
import type { Order, Payment } from '../store'
import { ACTIVE_ORDER_LABEL, MANUAL_DEPOSIT_HINT, defaultJobAgent, jobAgentLabel, isActiveOrder, jobRunEstimate, manualDepositEntries, secondaryName, vietnameseRole } from './admin-presentation'

const agent = (id: string, purpose: AgentConfig['purpose'], role: string): AgentConfig => ({ id, purpose, role, enabled: true, name: id } as unknown as AgentConfig)

describe('B27 admin presentation', () => {
  it('keeps a deposited queued job in the explicitly named active group', () => {
    expect(isActiveOrder({ status: 'active', job: 'queued' })).toBe(true)
    expect(isActiveOrder({ status: 'awaiting_deposit', job: 'queued' })).toBe(false)
    expect(isActiveOrder({ status: 'completed', job: 'completed' })).toBe(false)
    expect(ACTIVE_ORDER_LABEL).toContain('gồm xếp hàng')
    expect(MANUAL_DEPOSIT_HINT).toContain('chưa bắt đầu sản xuất')
  })
  it('joins a paid manual receipt to its exact audit event and excludes other payments', () => {
    const order = { code: 'AIS-1', events: [{ id: 'manual-deposit-p1', t: 12, text: 'Người xác nhận: Long' }] } as unknown as Order
    const paid = { id: 'p1', ref: 'THU-CONG-AIS-1-X', orderCode: 'AIS-1', kind: 'deposit', status: 'paid', amount: 495000 } as unknown as Payment
    const result = manualDepositEntries(order, [paid, { ...paid, orderCode: 'OTHER' }, { ...paid, kind: 'final' }, { ...paid, status: 'pending' }, { ...paid, ref: 'TT-1' }])
    expect(result).toEqual([{ payment: paid, event: order.events[0] }])
    expect(manualDepositEntries(undefined, [paid])).toEqual([])
    expect(manualDepositEntries({ ...order, events: [] }, [paid])[0].event).toBeUndefined()
  })
  it('deduplicates names while retaining distinct company and contact names', () => {
    expect(secondaryName('Hark Test', ' Hark Test ')).toBe('')
    expect(secondaryName('Long', 'long')).toBe('')
    expect(secondaryName('Mộc An', 'Long')).toBe('Long')
    expect(secondaryName('Long', undefined)).toBe('')
    expect(vietnameseRole('Lan · QA · Copywriter (QC)')).toBe('Lan · Kiểm tra chất lượng · Viết nội dung (Kiểm tra chất lượng)')
  })
  it('selects stage and service expertise even when quality comes first', () => {
    const agents = [agent('qa', 'quality', 'QA'), agent('writer', 'writing', 'Copywriter'), agent('web', 'planning', 'Landing page'), agent('video', 'planning', 'Video')]
    expect(defaultJobAgent(agents, 'queued', 'sme-landing')).toBe('web')
    expect(defaultJobAgent(agents, 'running', 'post')).toBe('writer')
    expect(defaultJobAgent(agents, 'queued', 'video')).toBe('video')
    expect(defaultJobAgent(agents, 'qc_review', 'landing')).toBe('qa')
    expect(defaultJobAgent([agents[0]], 'queued', 'landing')).toBe('')
    expect(defaultJobAgent([{ ...agents[2], enabled: false }], 'queued', 'landing')).toBe('')
  })
  it('estimates from settled selected-agent credit costs and states missing pricing', () => {
    const run = (credits: number, agent = 'web', status = 'completed') => ({ agent, status, cost: { credits } } as unknown as AgentRun)
    expect(jobRunEstimate([run(2), run(4), run(100, 'qa'), run(50, 'web', 'failed')], 'web')).toContain('~2–50 credit nhà cung cấp')
    expect(jobRunEstimate([], 'web')).toContain('chưa có dữ liệu giá')
  })
})


describe('B28 execution presentation', () => {
  it('builds one translated name and role without repeating purpose or role', () => {
    expect(jobAgentLabel({ ...agent('writer', 'writing', 'Copywriter'), name: 'Mai' })).toBe('Mai · Viết nội dung')
    expect(jobAgentLabel({ ...agent('writer', 'writing', 'Copywriter'), name: 'Viết nội dung · Copywriter' })).toBe('Viết nội dung')
    expect(jobAgentLabel({ ...agent('qa', 'quality', ''), name: 'Lan' })).toBe('Lan · Kiểm tra chất lượng')
  })
  it('prefers the enabled assigned identity and otherwise preserves stage fallback', () => {
    const agents = [agent('writer', 'writing', 'Copywriter'), { ...agent('real-mai', 'planning', 'Thiết kế'), name: 'Mai' }, agent('qa', 'quality', 'QA')]
    expect(defaultJobAgent(agents, 'queued', 'post', { id: 'mai', name: 'Mai' })).toBe('real-mai')
    expect(defaultJobAgent(agents, 'qc_review', 'post', { id: 'real-mai', name: 'Other' })).toBe('real-mai')
    expect(defaultJobAgent(agents.map(a => ({ ...a, enabled: a.id !== 'real-mai' })), 'qc_review', 'post', { id: 'mai', name: 'Mai' })).toBe('qa')
  })
  it('uses the actual cap before history, with zero and missing costs kept distinct', () => {
    const run = (usd: number, agent = 'web') => ({ agent, status: 'completed', remoteCostUsd: usd } as unknown as AgentRun)
    expect(jobRunEstimate([], 'web', 1)).toContain('≤ $1')
    expect(jobRunEstimate([run(0), run(0.25), run(99, 'qa'), run(NaN)], 'web')).toContain('~$0–$0,25')
    expect(jobRunEstimate([run(0.25)], 'web', 2)).toContain('≤ $2')
    expect(jobRunEstimate([], 'web', NaN)).toContain('chưa có dữ liệu giá')
    expect(jobRunEstimate([{ agent: 'web', status: 'completed', cost: { credits: 0 } } as unknown as AgentRun], 'web')).toContain('~0–0 credit')
  })
})
