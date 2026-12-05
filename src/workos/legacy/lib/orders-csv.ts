import type { Order } from '../store'

function csvCell(value: string | number): string {
  if (typeof value === 'number') return String(value)
  // Spreadsheet imports must treat customer-controlled text as text.
  const safe = /^[\s]*[=+@-]/.test(value) ? `'${value}` : value
  return `"${safe.replace(/"/g, '""')}"`
}

export function ordersCsv(orders: readonly Order[], customer: (id: string) => string, service: (code: string) => string, status: (order: Order) => string): string {
  const header = ['Mã', 'Khách', 'Dịch vụ', 'Trạng thái', 'Tổng', 'Đã thu', 'Ngày']
  const rows = orders.map(o => [o.code, customer(o.customer), service(o.service), status(o), o.price.total, o.paid, new Date(o.createdAt).toISOString().slice(0, 10)])
  return '\ufeff' + [header, ...rows].map(row => row.map(csvCell).join(',')).join('\r\n')
}

export function downloadOrdersCsv(csv: string): void {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `don-hang-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(link)
  try { link.click() } finally {
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}
