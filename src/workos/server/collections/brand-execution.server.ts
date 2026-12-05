import { getPayloadClient } from '@/workos/lib/payload'
import type { BrandKit } from '@/workos/lib/brand-kit'
import { digestForKit } from './brand-service.server'

export function brandAgentInput(input: string, digest?: string, qc = false) {
  if (!digest) return input
  return `Thương hiệu:\n${digest}\n${qc ? 'Checklist QC thương hiệu: đối chiếu màu, logo và từ cấm với bản nháp. Ghi từng mục ĐẠT / CẦN SỬA / CHƯA KIỂM CHỨNG cùng bằng chứng. Không khẳng định màu hoặc logo đúng khi chỉ có văn bản, chưa xem được hình.\n' : ''}Brief:\n${input}`
}

export async function orderExecutionBrand(orderId: string) {
  const payload = await getPayloadClient()
  const order = await payload.findByID({ collection: 'orders', id: orderId, depth: 0, overrideAccess: true }) as { brandDigest?: string; brandSnapshot?: BrandKit }
  // Re-sign only the media from the immutable snapshot, never read the current kit.
  return order.brandSnapshot ? digestForKit(order.brandSnapshot, true, true) : order.brandDigest ?? ''
}
