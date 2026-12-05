import { expect, it } from 'vitest'
import { staffReturnDestination } from './login-destination'

it('preserves the gated staff hash including tab and query after authenticated sign-in', () => {
  expect(staffReturnDestination('admin', '#/admin/viec/AIS-1/nhat-ky?event=manual-deposit-p1')).toBe('/admin/viec/AIS-1/nhat-ky?event=manual-deposit-p1')
  expect(staffReturnDestination('manager', '#/admin/bao-gia/BG-1')).toBe('/admin/bao-gia/BG-1')
})
it('ignores staff return paths for other roles and rejects non-local or login paths', () => {
  expect(staffReturnDestination('customer', '#/admin/viec/AIS-1')).toBe('/app')
  expect(staffReturnDestination('partner', '#/admin')).toBe('/doi-tac')
  for (const path of ['#/admin/dang-nhap', '#/admin/dang-nhap?next=x', '//evil.example/admin', 'https://evil.example', '#/administrator']) {
    expect(staffReturnDestination('admin', path)).toBe('/admin')
  }
})
