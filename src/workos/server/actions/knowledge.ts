import * as library from '../collections/knowledge-library.server'
export const listKnowledgeSources: typeof library.listKnowledgeSources = (...args) => library.listKnowledgeSources(...args)
export const saveKnowledgeSource: typeof library.saveKnowledgeSource = (...args) => library.saveKnowledgeSource(...args)
export const testKnowledgeSource: typeof library.testKnowledgeSource = (...args) => library.testKnowledgeSource(...args)
export const reviewKnowledgeSource: typeof library.reviewKnowledgeSource = (...args) => library.reviewKnowledgeSource(...args)
export const testKnowledgeRetrieval: typeof library.testKnowledgeRetrieval = (...args) => library.testKnowledgeRetrieval(...args)
export const importKnowledgeDocument: typeof library.importKnowledgeDocument = (...args) => library.importKnowledgeDocument(...args)
