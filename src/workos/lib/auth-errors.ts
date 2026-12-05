// Maps raw Supabase Auth error messages/codes to specific Vietnamese reasons for the customer.
// The raw message is logged to the console by the caller so support can still see it.
export const SIGNUP_CONFIRM_NOTICE = 'Đã tạo tài khoản. Vui lòng mở email xác nhận rồi quay lại đăng nhập. Nếu sau vài phút chưa thấy thư (kể cả mục Spam), hãy liên hệ Studio để được kích hoạt.'

export function signUpErrorMessage(error: { message?: string; code?: string; status?: number } | null | undefined): string {
  const raw = `${error?.code ?? ''} ${error?.message ?? ''}`
  if (error?.status === 429 || /rate.?limit|too many|over_email_send_rate|over_request_rate/i.test(raw)) return 'Bạn đã thử tạo tài khoản quá nhiều lần. Vui lòng đợi vài phút rồi thử lại.'
  if (/already|registered|exists|user_already_exists|email_exists/i.test(raw)) return 'Email này đã có tài khoản. Hãy chuyển sang “Đăng nhập” hoặc dùng email khác.'
  if (/weak|pwned|leaked|password should|password.*(at least|characters|contain)/i.test(raw)) return 'Mật khẩu quá yếu hoặc đã từng bị lộ. Hãy dùng mật khẩu dài hơn, có cả chữ, số và ký tự đặc biệt.'
  if (/email_address_invalid|invalid.*email|email.*invalid|unable to validate email/i.test(raw)) return 'Email không hợp lệ hoặc không nhận được thư. Vui lòng kiểm tra lại hoặc dùng email khác.'
  if (/not.?authori[sz]ed|not allowed|signup.*disabled|signups not allowed|email_address_not_authorized/i.test(raw)) return 'Hệ thống chưa cho phép tạo tài khoản với email này. Vui lòng dùng email khác hoặc liên hệ Studio.'
  if (/confirm|sending.*email|error sending/i.test(raw)) return 'Đã tạo tài khoản nhưng chưa gửi được email xác nhận. Vui lòng liên hệ Studio để được kích hoạt.'
  if (/failed to fetch|network|timeout|timed out|load failed|ECONN|50[234]/i.test(raw)) return 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại sau ít phút.'
  return 'Chưa thể tạo tài khoản lúc này. Vui lòng thử lại sau ít phút hoặc liên hệ Studio.'
}

export function resetRequestErrorMessage(error: { message?: string; code?: string; status?: number } | null | undefined): string {
  const raw = `${error?.code ?? ''} ${error?.message ?? ''}`
  if (error?.status === 429 || /rate.?limit|too many|over_email_send_rate|security purposes/i.test(raw)) return 'Bạn vừa yêu cầu quá nhiều lần. Vui lòng đợi vài phút rồi thử lại.'
  if (/email_address_invalid|invalid.*email|email.*invalid|unable to validate email/i.test(raw)) return 'Email chưa đúng định dạng.'
  if (/failed to fetch|network|timeout|timed out|load failed|ECONN|50[234]/i.test(raw)) return 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại sau ít phút.'
  return 'Chưa gửi được liên kết đặt lại mật khẩu. Vui lòng liên hệ Studio.'
}

export function updatePasswordErrorMessage(error: { message?: string; code?: string; status?: number } | null | undefined): string {
  const raw = `${error?.code ?? ''} ${error?.message ?? ''}`
  if (/same_password|different from the old|should be different/i.test(raw)) return 'Mật khẩu mới cần khác mật khẩu cũ.'
  if (/weak|pwned|leaked|password should|at least/i.test(raw)) return 'Mật khẩu quá yếu. Hãy dùng ít nhất 8 ký tự, có cả chữ và số.'
  if (/session|jwt|expired|not.?authenticated|auth session missing/i.test(raw)) return 'Liên kết đặt lại đã hết hạn. Vui lòng yêu cầu liên kết mới.'
  return 'Chưa đặt lại được mật khẩu. Vui lòng thử lại hoặc liên hệ Studio.'
}
