import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { AgentConfig, ModuleSnapshot } from '@/workos/lib/modules'
const m = vi.hoisted(() => ({ run: vi.fn(), save: vi.fn(), defaults: vi.fn() }))
vi.mock('@/workos/actions/modules', () => ({ runAgent: m.run, saveAgentConfig: m.save, setDefaultAgent: m.defaults }))
vi.mock('./AgentToolsPanel', () => ({ AgentToolsPanel: () => <p>Công cụ</p> }))
vi.mock('./AgentMemoryPanel', () => ({ AgentMemoryPanel: () => <p>Bộ nhớ</p> }))
vi.mock('./AgentCostReport', () => ({ AgentCostReport: ({ agent }: { agent: string }) => <p>Chi phí {agent}</p> }))
import { AgentSettingsDetail } from './AgentSettingsDetail'
const agent = { id: 'a', name: 'Mai', role: 'Viết nội dung', instructions: 'Write carefully', runtime: 'rt', enabled: true, purpose: 'writing', createdAt: '' } as unknown as AgentConfig
const data = { agents: [agent], runtimes: [{ id: 'rt', name: 'Gateway', kind: 'lovable' }], runs: [], permissions: ['agents.read', 'agents.manage', 'work.manage'], agentDefaults: {} } as unknown as ModuleSnapshot
beforeEach(() => { vi.clearAllMocks(); m.run.mockResolvedValue({ output: 'Actual runtime output' }); m.save.mockImplementation(async value => ({ ...value, id: value.id || 'copy' })); m.defaults.mockResolvedValue({ ok: true }) })
afterEach(() => { cleanup(); vi.restoreAllMocks() })
it('requires explicit confirmation before a real run and shows its result', async () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
  render(<AgentSettingsDetail agent={agent} data={data} reload={async () => {}} />)
  fireEvent.click(screen.getByRole('tab', { name: 'Chạy thử' }))
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận và chạy thử' }))
  expect(m.run).not.toHaveBeenCalled()
  confirm.mockReturnValue(true)
  fireEvent.click(screen.getByRole('button', { name: 'Xác nhận và chạy thử' }))
  await screen.findByText('Actual runtime output')
  expect(m.run).toHaveBeenCalledWith(expect.objectContaining({ agent: 'a' }))
})
it('duplicates disabled, persists enabled state, and writes the requested stage default', async () => {
  render(<AgentSettingsDetail agent={agent} data={data} reload={async () => {}} />)
  fireEvent.click(screen.getByRole('button', { name: 'Nhân bản (tắt mặc định)' }))
  await waitFor(() => expect(m.save).toHaveBeenCalledWith(expect.objectContaining({ id: undefined, enabled: false, name: 'Mai (bản sao)' })))
  await screen.findByText(/Đã nhân bản/)
  await waitFor(() => expect(screen.getByLabelText('Bật trợ lý')).toBeEnabled())
  fireEvent.click(screen.getByLabelText('Bật trợ lý'))
  fireEvent.click(screen.getByRole('button', { name: 'Lưu cấu hình' }))
  await waitFor(() => expect(m.save).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'a', enabled: false })))
})
it('sets a service/stage default and scopes the cost tab', async () => {
  render(<AgentSettingsDetail agent={agent} data={data} reload={async () => {}} />)
  fireEvent.change(screen.getByLabelText('Mã dịch vụ (* = mọi dịch vụ)'), { target: { value: 'post' } })
  fireEvent.change(screen.getByLabelText('Giai đoạn'), { target: { value: 'quality' } })
  fireEvent.click(screen.getByRole('button', { name: 'Đặt làm mặc định' }))
  await waitFor(() => expect(m.defaults).toHaveBeenCalledWith({ agent: 'a', service: 'post', stage: 'quality' }))
  fireEvent.click(screen.getByRole('tab', { name: 'Chi phí' }))
  expect(screen.getByText('Chi phí a')).toBeInTheDocument()
})
