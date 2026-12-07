import { APIError } from '../payload-lite'
import { validProofShape, proofPageUrl, proofWidths, type ProofContext } from '@/workos/lib/proof-annotation'
type Comment = { kind?: string; x: number; y: number; assetId?: string; page?: number; region?: { width?: number; height?: number; proof?: ProofContext } }
type Asset = { id: string; order: string; version: number; kind: string; mimeType: string }
export function validateProofAnnotation(comment: Comment, asset?: Asset, order?: string, version?: number) {
  const fail = () => { throw new APIError('Vị trí hoặc thông tin bản nháp không hợp lệ.', 400) }
  const bounded = (n: unknown, max: number) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= max
  if (!bounded(comment.x, 100) || !bounded(comment.y, 100)) fail()
  if (comment.kind === 'region' && (!bounded(comment.region?.width, 100 - comment.x) || !bounded(comment.region?.height, 100 - comment.y) || !comment.region?.width || !comment.region?.height)) fail()
  if (comment.kind === 'timecode' && (comment.region?.width != null || comment.region?.height != null) && (!bounded(comment.region?.width, 100 - comment.x) || !bounded(comment.region?.height, 100 - comment.y))) fail()
  if (comment.assetId && comment.kind !== 'timecode' && (!asset || asset.id !== comment.assetId || String(asset.order) !== order || asset.version !== version || asset.kind !== 'preview' || (!asset.mimeType.startsWith('image/') && asset.mimeType !== 'application/pdf'))) fail()
  if (comment.page !== undefined && comment.page !== null && (!Number.isInteger(comment.page) || comment.page < 1 || comment.page > 10000 || (asset && asset.mimeType !== 'application/pdf'))) fail()
  const proof = comment.region?.proof
  if (!proof) return
  if (proof.shape !== undefined && !validProofShape(proof.shape)) fail()
  if (!Object.hasOwn(proofWidths, proof.preset) || proofWidths[proof.preset] !== proof.viewportWidth || !bounded(proof.scrollY, 1000000)) fail()
  if (proof.pageUrl !== undefined && (proof.pageUrl.length > 2048 || proofPageUrl(proof.pageUrl) !== proof.pageUrl)) fail()
  if (proof.fullPage !== undefined && typeof proof.fullPage !== 'boolean') fail()
  if (proof.imageHeight !== undefined && !(bounded(proof.imageHeight, 200000) && proof.imageHeight > 0)) fail()
  if (proof.attachment !== undefined && (proof.attachment.length > 1400000 || !/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/.test(proof.attachment))) fail()
}
