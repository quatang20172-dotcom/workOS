import type * as S from '../server/actions/workflow'
import { rpc } from '../rpc.functions'
export const getWorkflowTemplates: typeof S.getWorkflowTemplates = (...args: unknown[]) => rpc('workflow', 'getWorkflowTemplates', args) as never
export const saveWorkflowTemplate: typeof S.saveWorkflowTemplate = (...args: unknown[]) => rpc('workflow', 'saveWorkflowTemplate', args) as never
export const getOrderWorkflow: typeof S.getOrderWorkflow = (...args: unknown[]) => rpc('workflow', 'getOrderWorkflow', args) as never
export const initializeOrderWorkflow: typeof S.initializeOrderWorkflow = (...args: unknown[]) => rpc('workflow', 'initializeOrderWorkflow', args) as never
export const commandOrderWorkflow: typeof S.commandOrderWorkflow = (...args: unknown[]) => rpc('workflow', 'commandOrderWorkflow', args) as never
