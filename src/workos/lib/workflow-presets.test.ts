import { expect, it } from 'vitest'
import { defaultWorkflow, workflowTemplateSchema } from './workflow'
import { reorderWorkflowSteps, workflowStepTemplates } from './workflow-presets'

it('reorders without mutating the source and removes only references that became invalid', () => {
  const source = defaultWorkflow().steps
  const before = JSON.stringify(source)
  const steps = reorderWorkflowSteps(source, 1, 0)
  expect(steps.map(s => s.id)).toEqual(['step-2', 'step-1', 'step-3', 'step-4', 'step-5', 'step-6', 'step-7'])
  expect(steps[0].inputs).toEqual([])
  expect(steps[0].onReject).toBe('step-2')
  expect(steps[2].inputs).toEqual(['step-2'])
  expect(workflowTemplateSchema.safeParse({ ...defaultWorkflow(), steps }).success).toBe(true)
  expect(JSON.stringify(source)).toBe(before)
  expect(reorderWorkflowSteps(source, 0, -1)).toBe(source)
  expect(reorderWorkflowSteps(source, source.length - 1, source.length)).toBe(source)
})
it('supplies reusable step templates that form a valid draft with independent inputs', () => {
  const template = { ...defaultWorkflow(), steps: workflowStepTemplates.map((step, i) => ({ ...step, id: `library-${i}`, onReject: `library-${i}`, inputs: [], approvalRequired: true })) }
  expect(workflowTemplateSchema.safeParse(template).success).toBe(true)
  expect(template.steps.map(s => s.kind)).toEqual(['agent', 'human_review', 'customer_review', 'deliver'])
})
