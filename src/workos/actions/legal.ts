import { rpc } from '../rpc.functions'
import type * as S from '../server/actions/legal'
export const getPublicLegal: typeof S.getPublicLegal = () => rpc('legal', 'getPublicLegal', [])
