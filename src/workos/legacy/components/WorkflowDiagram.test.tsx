import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { defaultWorkflow } from '@/workos/lib/workflow'
import { WorkflowDiagram } from './WorkflowDiagram'

afterEach(cleanup)
it('provides horizontal and vertical read-only SVG sequences with accessible full labels', () => {
  const steps = defaultWorkflow().steps
  const { container } = render(<WorkflowDiagram steps={steps} />)
  const diagrams = screen.getAllByRole('img', { name: 'Sơ đồ thứ tự các bước' })
  expect(diagrams).toHaveLength(2)
  expect(diagrams[0]).toHaveAttribute('viewBox', `0 0 ${steps.length * 220} 100`)
  expect(diagrams[1]).toHaveAttribute('viewBox', `0 0 280 ${steps.length * 110}`)
  expect(container.querySelectorAll('line')).toHaveLength((steps.length - 1) * 2)
  expect(screen.getByRole('list').querySelectorAll('li')).toHaveLength(steps.length)
  expect(screen.queryByRole('button')).toBeNull()
})

it('contains the wide SVG in a keyboard-scrollable region with a visible hint', () => {
  render(<WorkflowDiagram steps={defaultWorkflow().steps} />)
  const region = screen.getByRole('region', { name: 'Sơ đồ cuộn ngang' })
  expect(region).toHaveAttribute('tabindex', '0')
  expect(region).toHaveClass('min-w-0', 'overflow-x-auto')
  expect(screen.getByText('Bạn cuộn ngang để xem toàn bộ luồng.')).toBeInTheDocument()
})
