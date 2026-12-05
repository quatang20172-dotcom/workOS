import { z } from 'zod'

export const LEGAL_VERSION = '2026-12-05'
export const LEGAL_NOTICE = 'Bản mẫu – cần luật sư xem'
export const legalDefaults = {
  legalVersion: LEGAL_VERSION,
  legalTerms: `Bản mẫu – cần luật sư xem
Đơn vị cung cấp: [Tên pháp nhân/hộ kinh doanh]. Mã số thuế: [Cần bổ sung]. Địa chỉ và liên hệ: [Cần bổ sung].
Phạm vi, giá, cọc, thời hạn giao và số lượt sửa được chốt trong báo giá. Thay đổi phạm vi cần khách chấp thuận báo giá bổ sung.
AI có thể tạo nội dung sai hoặc không độc quyền; khách cần kiểm tra quyền sử dụng đầu vào và Studio kiểm duyệt đầu ra trước khi bàn giao.
Quyền sử dụng sản phẩm, tài nguyên bên thứ ba và giới hạn trách nhiệm phải được thỏa thuận trong báo giá. Thanh toán đủ trước khi nhận tệp gốc.
Khiếu nại gửi [Kênh hỗ trợ]; thời hạn phản hồi và cơ chế giải quyết tranh chấp: [Cần luật sư xác nhận].`,
  legalPrivacy: `Bản mẫu – cần luật sư xem
Bên kiểm soát dữ liệu: [Tên, địa chỉ, liên hệ cần bổ sung].
Chúng tôi xử lý hồ sơ, email, yêu cầu, tệp, góp ý và giao dịch để cung cấp dịch vụ, xác thực, hỗ trợ và đối soát.
Hạ tầng lưu trữ, nhà cung cấp AI và đối tác được phân công có thể xử lý dữ liệu cần thiết. Danh sách nhà cung cấp, nơi lưu trữ và chuyển dữ liệu ra nước ngoài: [Cần xác nhận trước mở bán].
Thời hạn lưu dữ liệu và chứng từ: [Cần xác nhận theo loại dữ liệu và nghĩa vụ pháp luật]. Không đưa bí mật hoặc dữ liệu nhạy cảm vào yêu cầu khi chưa có thỏa thuận.
Bạn có thể tải dữ liệu và gửi yêu cầu xóa tại hồ sơ. Studio xác minh, xử lý và thông báo phạm vi giữ lại theo nghĩa vụ pháp luật. Liên hệ [Kênh quyền riêng tư] để sửa, rút đồng ý hoặc khiếu nại.
Đồng ý xử lý dữ liệu phục vụ dịch vụ không phải đồng ý nhận quảng cáo.`,
  legalRefund: `Bản mẫu – cần luật sư xem
Bạn có thể gửi yêu cầu hủy hoặc hoàn tiền qua [Kênh hỗ trợ], kèm mã đơn và lý do.
Studio xem xét phần việc đã thực hiện, chi phí đã phát sinh và điều khoản báo giá; không tự động xem tiền cọc là không hoàn lại.
Sai hoặc trùng giao dịch phải được đối soát trước khi hoàn. Phương thức, thời hạn phản hồi và thời hạn hoàn tiền: [Cần bổ sung trước mở bán].
Gói tháng, credit, tài nguyên số và đơn đã bàn giao cần điều khoản riêng trong báo giá, phù hợp quyền người tiêu dùng. Việc gửi yêu cầu chưa có nghĩa đã được chấp thuận hoàn tiền.`,
}
export const legalSchema = z.object({
  legalVersion: z.string().trim().min(1).max(80).default(LEGAL_VERSION),
  legalTerms: z.string().trim().min(20).max(30000).default(legalDefaults.legalTerms),
  legalPrivacy: z.string().trim().min(20).max(30000).default(legalDefaults.legalPrivacy),
  legalRefund: z.string().trim().min(20).max(30000).default(legalDefaults.legalRefund),
})
export type LegalSettings = z.infer<typeof legalSchema>
export function consentRecord(version: string, accepted: unknown, expected: unknown, now = new Date()) {
  if (accepted !== true || expected !== version) throw new Error('Vui lòng đọc và đồng ý điều khoản cùng chính sách xử lý dữ liệu hiện hành.')
  return { version, acceptedAt: now.toISOString(), terms: true, dataProcessing: true }
}
