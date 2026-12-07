import type * as S from '../server/actions/integrations'
import { rpc } from '../rpc.functions'
export const getIntegrationsHub: typeof S.getIntegrationsHub = (...args: unknown[]) => rpc('integrations', 'getIntegrationsHub', args) as never
export const checkIntegration: typeof S.checkIntegration = (...args: unknown[]) => rpc('integrations', 'checkIntegration', args) as never
export const disconnectIntegration: typeof S.disconnectIntegration = (...args: unknown[]) => rpc('integrations', 'disconnectIntegration', args) as never
