import type * as S from '../server/actions/knowledge'
import { rpc } from '../rpc.functions'
export const listKnowledgeSources: typeof S.listKnowledgeSources = (...args) => rpc('knowledge', 'listKnowledgeSources', args)
export const saveKnowledgeSource: typeof S.saveKnowledgeSource = (...args) => rpc('knowledge', 'saveKnowledgeSource', args)
export const testKnowledgeSource: typeof S.testKnowledgeSource = (...args) => rpc('knowledge', 'testKnowledgeSource', args)
export const reviewKnowledgeSource: typeof S.reviewKnowledgeSource = (...args) => rpc('knowledge', 'reviewKnowledgeSource', args)
export const testKnowledgeRetrieval: typeof S.testKnowledgeRetrieval = (...args) => rpc('knowledge', 'testKnowledgeRetrieval', args)
export const importKnowledgeDocument: typeof S.importKnowledgeDocument = (...args) => rpc('knowledge', 'importKnowledgeDocument', args)
