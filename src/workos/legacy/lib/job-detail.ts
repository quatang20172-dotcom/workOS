export const JOB_TABS = [
  { slug: 'tong-quan', label: 'Tổng quan' },
  { slug: 'brief', label: 'Brief' },
  { slug: 'duyet', label: 'Duyệt' },
  { slug: 'tep', label: 'Tệp' },
  { slug: 'thanh-toan', label: 'Thanh toán' },
  { slug: 'nhat-ky', label: 'Nhật ký' },
] as const

export type JobTab = typeof JOB_TABS[number]['slug']
export const resolveJobTab = (tab?: string): JobTab => JOB_TABS.find(t => t.slug === tab)?.slug ?? 'tong-quan'
export const jobHref = (code: string, tab?: JobTab) => `#/admin/viec/${encodeURIComponent(code)}${tab ? `/${tab}` : ''}`
