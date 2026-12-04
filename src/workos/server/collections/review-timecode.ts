import { APIError } from '../payload-lite'

type Timecode = { kind?: string; timeSec?: number; endSec?: number; assetId?: string }
type VideoAsset = { id: string; order: string; version: number; kind: string; mimeType: string; durationSec?: number }

export function validateReviewTimecode(comment: Timecode, asset?: VideoAsset, order?: string, version?: number) {
  if (comment.kind !== undefined && !['pin', 'region', 'timecode'].includes(comment.kind)) throw new APIError('Loại góp ý không hợp lệ.', 400)
  if (comment.kind !== 'timecode') {
    if (comment.timeSec !== undefined || comment.endSec !== undefined) throw new APIError('Mốc thời gian chỉ dùng cho comment video.', 400)
    return
  }
  if (typeof comment.timeSec !== 'number' || !Number.isFinite(comment.timeSec) || comment.timeSec < 0 ||
    (comment.endSec !== undefined && (!Number.isFinite(comment.endSec) || comment.endSec < comment.timeSec))) {
    throw new APIError('Mốc thời gian không hợp lệ.', 400)
  }
  if (!asset || asset.id !== comment.assetId || String(asset.order) !== String(order) || asset.version !== version || asset.kind !== 'preview' || asset.mimeType !== 'video/mp4') {
    throw new APIError('Video không thuộc bản nháp đang góp ý.', 400)
  }
  if (typeof asset.durationSec === 'number' && Number.isFinite(asset.durationSec) &&
    (comment.timeSec > asset.durationSec || (comment.endSec !== undefined && comment.endSec > asset.durationSec))) {
    throw new APIError('Mốc góp ý vượt thời lượng video.', 400)
  }
}
