import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { ResponsiveTable, TableCell } from './ResponsiveTable'

afterEach(cleanup)
it('keeps column semantics and real links in labelled mobile records', () => {
  render(<ResponsiveTable label="Đơn hàng"><thead role="rowgroup"><tr role="row"><th scope="col">Mã</th><th scope="col">Tổng</th></tr></thead><tbody role="rowgroup"><tr role="row"><TableCell label="Mã"><a href="#/app/don-hang/AIS-1">AIS-1</a></TableCell><TableCell label="Tổng">1.000.000đ</TableCell></tr></tbody></ResponsiveTable>)
  const table = screen.getByRole('table', { name: 'Đơn hàng' })
  expect(within(table).getAllByRole('columnheader')).toHaveLength(2)
  expect(within(table).getAllByRole('cell')).toHaveLength(2)
  expect(within(table).getByRole('link', { name: 'AIS-1' }).getAttribute('href')).toBe('#/app/don-hang/AIS-1')
  expect(table.querySelector('.ui1-cell-label')?.getAttribute('aria-hidden')).toBe('true')
})
