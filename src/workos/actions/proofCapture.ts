import type * as S from '../server/actions/proofCapture'
import { rpc } from '../rpc.functions'
export const captureProofPage: typeof S.captureProofPage = (...args) => rpc('proofCapture', 'captureProofPage', args)
export const uploadProofPageCapture: typeof S.uploadProofPageCapture = (...args) => rpc('proofCapture', 'uploadProofPageCapture', args)
export const uploadPdfPageImage: typeof S.uploadPdfPageImage = (...args) => rpc('proofCapture', 'uploadPdfPageImage', args)
export const renderPdfPageImages: typeof S.renderPdfPageImages = (...args) => rpc('proofCapture', 'renderPdfPageImages', args)
