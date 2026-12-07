import type { ReactNode } from 'react'

export type DataColumn<T> = {
  key: string
  header: string
  render: (row: T) => ReactNode
  /** Second line under the main value, rendered as its own block so the two never run together. */
  secondary?: (row: T) => ReactNode
  align?: 'start' | 'end'
  /** Minimum column width in px; keeps neighbouring columns from colliding. */
  minWidth?: number
  /** Keep the value on one line (money, dates, codes). */
  nowrap?: boolean
  className?: string
  /** Phone card layout: `title` = card heading without a label, `hide` = omitted on phones (keep it on desktop). */
  mobile?: 'title' | 'hide'
  /** Header becomes a sort button when the table gets `sort`. */
  sortable?: boolean
}

export type TableSort = { key: string; dir: 'asc' | 'desc'; onSort: (key: string) => void }

/**
 * Table for lists of records: fixed header labels, column min-widths, aligned numbers and separated secondary lines.
 * On narrow screens every row becomes a labelled card (labels come from CSS, so desktop has no duplicated header text).
 */
export function DataTable<T>({ label, columns, rows, rowKey, empty, caption, sort, rowClass }: {
  label: string; columns: DataColumn<T>[]; rows: T[]; rowKey: (row: T) => string; empty?: ReactNode; caption?: ReactNode; sort?: TableSort; rowClass?: (row: T) => string | undefined
}) {
  if (!rows.length && empty) return <>{empty}</>
  const minWidth = columns.reduce((sum, c) => sum + (c.minWidth ?? 96), 0)
  return <div className="ui-data-wrap overflow-x-auto min-w-0 rounded-r2 border border-line bg-white">
    <table role="table" aria-label={label} className="ui1-table ui-data-table w-full border-collapse text-ui" style={{ ['--dt-min' as string]: `${minWidth}px` }}>
      {caption && <caption className="sr-only">{caption}</caption>}
      <thead role="rowgroup" className="bg-side">
        <tr role="row">{columns.map(c => {
          const sorted = sort && sort.key === c.key ? sort.dir : null
          return <th key={c.key} scope="col" data-align={c.align} aria-sort={sort && c.sortable ? (sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none') : undefined} style={c.minWidth ? { minWidth: c.minWidth } : undefined} className="text-xs">
            {sort && c.sortable
              ? <button type="button" onClick={() => sort.onSort(c.key)} className={`inline-flex items-center gap-1 min-h-8 -mx-1 px-1 rounded hover:text-ink ${sorted ? 'text-ink font-medium' : ''} ${c.align === 'end' ? 'flex-row-reverse' : ''}`}>{c.header}<span aria-hidden="true" className="text-2xs">{sorted === 'asc' ? '▲' : sorted === 'desc' ? '▼' : '↕'}</span></button>
              : c.header}
          </th>
        })}</tr>
      </thead>
      <tbody role="rowgroup">
        {rows.map(row => <tr role="row" key={rowKey(row)} className={rowClass?.(row)}>
          {columns.map(c => {
            const secondary = c.secondary?.(row)
            return <td role="cell" key={c.key} data-label={c.header} data-align={c.align} data-nowrap={c.nowrap ? '' : undefined} data-mobile={c.mobile} className={c.className}>
              <div className="min-w-0 grid gap-0.5">
                <div className="min-w-0">{c.render(row)}</div>
                {secondary ? <div className="text-xs text-ink-3 min-w-0">{secondary}</div> : null}
              </div>
            </td>
          })}
        </tr>)}
      </tbody>
    </table>
  </div>
}
