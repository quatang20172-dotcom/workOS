import type { Customer } from '../store'

export type CustomerFilters = { search: string; tag: string; plan: string }
const normalize = (value: string) => value.trim().toLocaleLowerCase('vi-VN')

export function matchesCustomer(customer: Customer, filters: CustomerFilters): boolean {
  const search = normalize(filters.search)
  const phoneSearch = search.replace(/[\s().+-]/g, '')
  const text = [customer.name, customer.businessName, customer.contact, customer.email, customer.phone].filter(Boolean).join(' ')
  return (!search || normalize(text).includes(search) || (phoneSearch.length > 0 && /^\d+$/.test(phoneSearch) && customer.phone.replace(/\D/g, '').includes(phoneSearch)))
    && (!filters.tag || (customer.tags ?? []).includes(filters.tag))
    && (!filters.plan || (filters.plan === 'none' ? !customer.plan : customer.plan?.code === filters.plan))
}

export function customersCsv(customers: readonly Customer[], planName: (code: string) => string): string {
  const cell = (value: string) => `"${(/^[\s]*[=+@-]/.test(value) ? `'${value}` : value).replace(/"/g, '""')}"`
  return '\ufeff' + [['Khách hàng', 'Người liên hệ', 'Email', 'SĐT', 'Ngành', 'Gói', 'Nhãn'], ...customers.map(c => [c.name, c.contact, c.email, c.phone, c.industry || '—', c.plan ? planName(c.plan.code) : '', (c.tags ?? []).join('; ')])].map(row => row.map(cell).join(',')).join('\r\n')
}

export function downloadCustomersCsv(csv: string): void {
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `khach-hang-${new Date().toISOString().slice(0, 10)}.csv`
  document.body.appendChild(link)
  try { link.click() } finally { link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000) }
}
