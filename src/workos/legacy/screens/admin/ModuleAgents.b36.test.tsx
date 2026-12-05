import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { ModuleSnapshot } from '@/workos/lib/modules'
const m = vi.hoisted(() => ({ data: null as unknown }))
vi.mock('../../components/ModuleWorkspace', () => ({ moduleArea: '', moduleField: '', ModuleState: () => null, RefreshModules: () => null, useModules: () => ({ data: m.data, busy: false, error: '', perform: vi.fn(), reload: vi.fn() }) }))
vi.mock('../../components/AgentToolsPanel', () => ({ AgentToolsPanel: () => null }))
vi.mock('../../components/AgentMemoryPanel', () => ({ AgentMemoryPanel: () => null }))
import ModuleAgents from './ModuleAgents'
afterEach(cleanup)
it('renders role duplicates, the 30 day projection, latest run and role filtering', () => {
  m.data = { agents: [{ id: 'a', name: 'Mai', role: 'Viết nội dung', enabled: true, runtime: 'r', instructions: 'Write', purpose: 'writing', model: 'model-a', monthlyBudgetUsd: 10 }, { id: 'b', name: 'Lan', role: 'Viết nội dung', enabled: false, runtime: 'r', instructions: 'Review', purpose: 'quality' }, { id: 'c', name: 'Khoa', role: 'Video', enabled: true, runtime: 'r', purpose: 'writing' }], runs: [], runtimes: [], audit: [], permissions: ['agents.read'], agentSummaries: { a: { runs: 130, usd: 4, credits: 8, unknown: 2, lastRun: '2026-12-04T00:00:00Z' } } } as unknown as ModuleSnapshot
  render(<ModuleAgents />)
  expect(screen.getAllByText(/Trùng vai trò/)).toHaveLength(2)
  expect(screen.getByText(/30 ngày: 130 lượt · \$4 USD ghi nhận · 8 credit · 2 lượt/)).toBeInTheDocument()
  expect(screen.getByText(/Model: model-a/)).toHaveTextContent('$10')
  fireEvent.change(screen.getByLabelText('Lọc vai trò'), { target: { value: 'Video' } })
  expect(screen.queryByText('Mai')).not.toBeInTheDocument()
  expect(screen.getByText('Khoa')).toBeInTheDocument()
})
