import type { ReactNode } from 'react'

/** Keeps column headers on desktop and labelled records on narrow screens. */
export function ResponsiveTable({ label, children }: { label: string; children: ReactNode }) {
  return <table role="table" aria-label={label} className="ui1-table w-full border-collapse text-[13px]">{children}</table>
}

export function TableCell({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return <td role="cell" className={className}><span aria-hidden="true" className="ui1-cell-label">{label}</span><div className="min-w-0 [overflow-wrap:anywhere]">{children}</div></td>
}
