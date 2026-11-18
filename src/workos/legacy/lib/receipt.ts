import { getOrderReceipt } from '@/workos/actions/delivery'
const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c)
export async function printOrderReceipt(code: string) {
  const tab = window.open('', '_blank')
  if (!tab) throw new Error('Cho phép mở cửa sổ để in chứng từ.')
  try {
    const receipt = await getOrderReceipt(code)
    const money = (value: number) => `${value.toLocaleString('vi-VN')}đ`
    tab.document.write(`<!doctype html><html lang="vi"><head><meta charset="utf-8"><title>Chứng từ ${escapeHtml(receipt.code)}</title></head><body><h1>${escapeHtml(receipt.business)}</h1><h2>Xác nhận thanh toán ${escapeHtml(receipt.code)}</h2><p>${escapeHtml(receipt.brand)}</p><p>Tổng đơn: ${money(receipt.total)}</p><p>Đã thanh toán: ${money(receipt.paid)}</p><p>Còn lại: ${money(Math.max(0, receipt.total - receipt.paid))}</p><table><thead><tr><th>Giao dịch</th><th>Số tiền</th><th>Ngày nhận</th></tr></thead><tbody>${receipt.payments.map(p => `<tr><td>${escapeHtml(p.reference)}</td><td>${money(p.amount)}</td><td>${escapeHtml(p.date ? new Date(p.date).toLocaleDateString('vi-VN') : '')}</td></tr>`).join('')}</tbody></table><p>Chứng từ xác nhận giao dịch, không thay thế hóa đơn thuế.</p></body></html>`)
    tab.document.close(); tab.focus(); tab.print()
  } catch (error) { tab.close(); throw error }
}