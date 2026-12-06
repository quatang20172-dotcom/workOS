import { cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { defaultWorkflow } from '@/workos/lib/workflow'
const rpc = vi.hoisted(() => ({ get: vi.fn(), save: vi.fn() }))
vi.mock('@/workos/actions/workflow', () => ({ getWorkflowTemplates: rpc.get, saveWorkflowTemplate: rpc.save }))
import Workflows from './Workflows'

const elementFromPoint = Object.getOwnPropertyDescriptor(document, 'elementFromPoint')
beforeEach(() => {
  vi.resetAllMocks()
  rpc.get.mockResolvedValue({ canConfigure: true, templates: [defaultWorkflow()], services: [], agents: [], reviewers: [] })
})
afterEach(() => {
  cleanup(); vi.unstubAllGlobals()
  if (elementFromPoint) Object.defineProperty(document, 'elementFromPoint', elementFromPoint)
  else Reflect.deleteProperty(document, 'elementFromPoint')
})
const order = (container: HTMLElement) => Array.from(container.querySelectorAll('[data-step-index] h2')).map(h => h.textContent)
async function edit() {
  const result = render(<Workflows />)
  fireEvent.click(await screen.findByRole('button', { name: 'Sửa' }))
  return result
}
it('supports keyboard reordering, keeps Lên/Xuống and previews a read-only diagram without saving', async () => {
  const { container } = await edit()
  const handle = screen.getByRole('button', { name: /Kéo đổi thứ tự Lập kế hoạch;/ })
  handle.focus()
  fireEvent.keyDown(handle, { key: 'ArrowUp' })
  expect(order(container).slice(0, 2)).toEqual(['1. Lập kế hoạch', '2. Brief'])
  expect(screen.getByRole('status')).toHaveTextContent('Đã chuyển Lập kế hoạch đến vị trí 1/7.')
  expect(handle).toHaveFocus()
  fireEvent.keyDown(handle, { key: 'ArrowUp' })
  expect(order(container).slice(0, 2)).toEqual(['1. Lập kế hoạch', '2. Brief'])
  expect(screen.getByRole('status')).toHaveTextContent('Đã chuyển Lập kế hoạch đến vị trí 1/7.')
  fireEvent.click(screen.getByRole('button', { name: 'Đưa Lập kế hoạch xuống' }))
  expect(order(container).slice(0, 2)).toEqual(['1. Brief', '2. Lập kế hoạch'])
  fireEvent.click(screen.getByRole('button', { name: 'Xem dạng sơ đồ' }))
  expect(await screen.findAllByRole('img', { name: 'Sơ đồ thứ tự các bước' })).toHaveLength(2)
  expect(screen.queryByRole('button', { name: /Kéo đổi thứ tự/ })).toBeNull()
  expect(rpc.save).not.toHaveBeenCalled()
})
it('reorders from pointer release over a target step and cancels an interrupted drag', async () => {
  const { container } = await edit()
  const target = container.querySelectorAll('[data-step-index]')[1]
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: vi.fn(() => target) })
  const handle = screen.getByRole('button', { name: /Kéo đổi thứ tự Brief;/ })
  fireEvent(handle, new MouseEvent('pointerdown', { bubbles: true, button: 0 }))
  fireEvent(handle, new MouseEvent('pointerup', { bubbles: true, button: 0, clientX: 20, clientY: 200 }))
  expect(order(container).slice(0, 2)).toEqual(['1. Lập kế hoạch', '2. Brief'])
  const before = order(container)
  fireEvent(handle, new MouseEvent('pointerdown', { bubbles: true, button: 0 }))
  fireEvent(handle, new MouseEvent('pointercancel', { bubbles: true }))
  fireEvent(handle, new MouseEvent('pointerup', { bubbles: true, button: 0 }))
  expect(order(container)).toEqual(before)
  expect(rpc.save).not.toHaveBeenCalled()
})
it('adds an editable library step without saving or starting an agent', async () => {
  vi.stubGlobal('crypto', { randomUUID: () => 'new-library-step' })
  const { container } = await edit()
  fireEvent.click(screen.getByRole('button', { name: 'Thêm soạn nội dung' }))
  expect(order(container)).toHaveLength(8)
  const editor = screen.getByRole('region', { name: 'Chỉnh Soạn nội dung' })
  expect(within(editor).getAllByDisplayValue('Soạn nội dung').some(el => el.tagName === 'INPUT')).toBe(true)
  expect(within(editor).getByText('Trợ lý AI')).toBeInTheDocument()
  expect(rpc.save).not.toHaveBeenCalled()
})

it('creates a preset only on explicit save with an agent and expected version zero', async () => {
  const catalog = { canConfigure: true, templates: [], services: [], agents: [{ id: 'a', name: 'Mai' }], reviewers: [] }
  rpc.get.mockResolvedValue(catalog)
  rpc.save.mockResolvedValue(catalog)
  render(<Workflows />)
  const create = await screen.findByRole('button', { name: 'Tạo từ mẫu Logo & nhận diện' })
  expect(create).toBeDisabled()
  expect(rpc.save).not.toHaveBeenCalled()
  fireEvent.change(screen.getByLabelText('AgentRun cho bản mẫu'), { target: { value: 'a' } })
  fireEvent.click(create)
  await waitFor(() => expect(rpc.save).toHaveBeenCalledOnce())
  const input = rpc.save.mock.calls[0][0]
  expect(input).toMatchObject({ expectedVersion: 0, template: { id: 'preset-brand', version: 1 } })
  expect(input.template.steps.filter((s: { kind: string }) => s.kind === 'agent').every((s: { agentId: string }) => s.agentId === 'a')).toBe(true)
})
it('saves a reordered draft against the displayed version without mutating the loaded template', async () => {
  const original = defaultWorkflow(), before = structuredClone(original)
  const catalog = { canConfigure: true, templates: [original], services: [], agents: [], reviewers: [] }
  rpc.get.mockResolvedValue(catalog); rpc.save.mockResolvedValue(catalog)
  const { container } = await edit()
  fireEvent.click(screen.getByRole('button', { name: 'Đưa Lập kế hoạch lên' }))
  fireEvent.change(screen.getByLabelText('Ghi chú phiên bản'), { target: { value: 'Move planning first' } })
  expect(screen.getByLabelText('Tên quy trình')).toHaveClass('min-w-0', 'min-h-11')
  expect(container.querySelector('form')).toHaveClass('min-w-0')
  expect(Array.from(container.querySelectorAll('fieldset')).every(el => el.classList.contains('min-w-0'))).toBe(true)
  fireEvent.submit(screen.getByRole('button', { name: 'Lưu phiên bản mới' }).closest('form')!)
  await waitFor(() => expect(rpc.save).toHaveBeenCalledOnce())
  expect(rpc.save.mock.calls[0][0]).toMatchObject({ expectedVersion: 1, template: { versionNote: 'Move planning first', steps: [expect.objectContaining({ name: 'Lập kế hoạch' }), expect.objectContaining({ name: 'Brief' }), ...original.steps.slice(2)] } })
  expect(original).toEqual(before)
})
