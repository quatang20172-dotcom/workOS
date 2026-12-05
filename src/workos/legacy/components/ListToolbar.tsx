import type { ReactNode } from 'react'
import { Btn } from '../ui'

export function ListToolbar<T extends string>({ filters, value, onChange, children }: {
  filters: { id: T; label: string; count: number }[]
  value: T; onChange: (value: T) => void; children?: ReactNode
}) {
  return <div aria-label="Lọc bảng việc" role="group" className="flex items-center gap-2 flex-wrap">
    {filters.map(item => <Btn key={item.id} size="s" kind={value === item.id ? 'primary' : 'ghost'} aria-pressed={value === item.id} onClick={() => onChange(item.id)}>{item.label}<span className="tabular-nums">{item.count}</span></Btn>)}
    {children}
  </div>
}
