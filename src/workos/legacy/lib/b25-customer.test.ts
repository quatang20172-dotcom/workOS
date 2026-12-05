import { describe, expect, it } from 'vitest'
import { statusReply } from './assistant-status'
import { deriveCustomerNotifs, mergeDerivedNotifs } from './derived-notifs'
import { emptyIntake, nextReply } from './intake'
import { CATALOG } from './catalog'
import { signUpErrorMessage, resetRequestErrorMessage, SIGNUP_CONFIRM_NOTICE } from '@/workos/lib/auth-errors'
import { missingProfile } from '../screens/client/Dashboard'
import { isPasswordRecoveryUrl } from '../screens/ResetPassword'

const now = Date.UTC(2026, 11, 5, 6)
const quote = { code: 'BG-C97FF07F', service: 'logo', brand: 'Hark Test', status: 'sent' as const, price: { total: 990_000 }, createdAt: now - 60_000, expiresAt: now + 23 * 3600_000 }
const ctx = { quotes: [quote], orders: [], services: CATALOG, now }

describe('B25 assistant answers about existing requests', () => {
  it('answers the latest quote with code, price, status and link instead of restarting a brief', () => {
    const r = statusReply('Báo giá cho yêu cầu vừa tạo bao nhiêu?', emptyIntake(), ctx)!
    expect(r.text).toContain('BG-C97FF07F')
    expect(r.text).toContain('990.000đ')
    expect(r.text).toContain('Logo tối giản')
    expect(r.text).toMatch(/chờ bạn chấp nhận \(còn 23 giờ/)
    expect(r.links).toEqual([{ label: 'Mở báo giá BG-C97FF07F', href: '#/app/bao-gia/BG-C97FF07F' }])
    expect(r.quoteCode).toBe('BG-C97FF07F')
    expect(r.state.service).toBeUndefined()
  })
  it('answers order progress and explicit codes', () => {
    const order = { code: 'AIS-2612-001', service: 'logo', brand: 'Hark Test', status: 'active' as const, job: 'client_review', price: { total: 990_000 }, paid: 495_000, createdAt: now }
    const r = statusReply('Đơn của tôi đến đâu rồi?', emptyIntake(), { ...ctx, orders: [order] })!
    expect(r.text).toContain('AIS-2612-001')
    expect(r.text).toContain('bản nháp chờ bạn duyệt')
    expect(statusReply('trạng thái BG-C97FF07F', emptyIntake(), ctx)!.text).toContain('990.000đ')
    expect(statusReply('BG-NOPE1234 sao rồi', emptyIntake(), ctx)!.text).toContain('chưa thấy mã BG-NOPE1234')
  })
  it('does not hijack a new service question or an in-progress brief', () => {
    expect(statusReply('Báo giá landing page', emptyIntake(), ctx)).toBeNull()
    expect(statusReply('Landing page giá bao nhiêu?', emptyIntake(), ctx)).toBeNull()
    expect(statusReply('Tôi cần logo', emptyIntake(), ctx)).toBeNull()
    expect(statusReply('giá bao nhiêu', { ...emptyIntake(), service: 'post' }, ctx)).toBeNull()
    expect(statusReply('Báo giá vừa tạo bao nhiêu', { ...emptyIntake(), service: 'post', brand: 'x', style: 'y', optionIdx: 1, askedDeadline: true }, ctx)!.text).toContain('BG-C97FF07F')
  })
  it('says honestly when there is nothing open', () => {
    expect(statusReply('Đơn của tôi đến đâu rồi?', emptyIntake(), { ...ctx, quotes: [] })!.text).toContain('chưa có báo giá hay đơn nào')
  })
  it('uses catalogue names for service chips', () => {
    expect(nextReply('xin chào', emptyIntake(), CATALOG).chips).toContain('Logo tối giản')
  })
})

describe('B25 derived customer notifications', () => {
  it('creates a bell notification for an issued quote and keeps read state', () => {
    const list = deriveCustomerNotifs('c1', [quote], [], () => 'Logo tối giản')
    expect(list).toEqual([expect.objectContaining({ id: 'd:quote:BG-C97FF07F', href: '#/app/bao-gia/BG-C97FF07F', customer: 'c1' })])
    expect(list[0].text).toContain('đã sẵn sàng · 990.000đ')
    const merged = mergeDerivedNotifs([{ id: 'd:quote:BG-C97FF07F', t: 1, text: 'old', href: '', read: true, customer: 'c1' }, { id: 'x', t: 2, text: 'chat', href: '', read: false, customer: 'c1' }], 'c1', [quote], [], () => 'Logo')
    expect(merged.map(n => n.id).sort()).toEqual(['d:quote:BG-C97FF07F', 'x'])
    expect(merged.find(n => n.id === 'd:quote:BG-C97FF07F')!.read).toBe(true)
    expect(mergeDerivedNotifs(merged, 'c1', [{ ...quote, status: 'accepted' }], [], () => 'Logo').map(n => n.id)).toEqual(['x'])
  })
  it('notifies drafts to review and payments due', () => {
    const order = { code: 'AIS-1', service: 'logo', brand: 'B', status: 'active', job: 'client_review', createdAt: Date.now(), lastStep: Date.now() }
    expect(deriveCustomerNotifs('c1', [], [order, { ...order, code: 'AIS-2', status: 'awaiting_final', job: 'accepted' }], String).map(n => n.text)).toEqual(['Bản nháp đơn AIS-1 đang chờ bạn duyệt', 'Đơn AIS-2 chờ thanh toán cuối để nhận tệp gốc'])
  })
})

describe('B25 auth messages and profile prompts', () => {
  it.each([
    [{ status: 429, message: 'email rate limit exceeded' }, /quá nhiều lần/],
    [{ code: 'email_address_invalid', message: 'Email address "a@b.c" is invalid' }, /Email không hợp lệ/],
    [{ message: 'Email address not authorized' }, /chưa cho phép/],
    [{ code: 'weak_password', message: 'Password should contain at least one character' }, /Mật khẩu quá yếu/],
    [{ message: 'User already registered' }, /đã có tài khoản/],
    [{ message: 'Error sending confirmation email' }, /chưa gửi được email xác nhận/],
    [{ message: 'something odd' }, /Chưa thể tạo tài khoản lúc này/],
  ])('maps %j', (error, expected) => expect(signUpErrorMessage(error)).toMatch(expected))
  it('keeps the confirm-email notice and reset errors readable', () => {
    expect(SIGNUP_CONFIRM_NOTICE).toMatch(/^Đã tạo tài khoản/)
    expect(resetRequestErrorMessage({ status: 429, message: 'For security purposes' })).toMatch(/quá nhiều lần/)
  })
  it('only asks for profile fields that are actually missing', () => {
    expect(missingProfile({ industry: 'Cà phê · F&B', phone: '' })).toBe('Bổ sung số điện thoại để Studio tư vấn đúng nhu cầu.')
    expect(missingProfile({ industry: '', phone: '0901234567' })).toBe('Bổ sung ngành để Studio tư vấn đúng nhu cầu.')
    expect(missingProfile({ industry: '', phone: '' })).toBe('Bổ sung ngành và số điện thoại để Studio tư vấn đúng nhu cầu.')
    expect(missingProfile({ industry: 'x', phone: '0901234567' })).toBe('')
  })
  it('detects Supabase recovery links', () => {
    expect(isPasswordRecoveryUrl({ search: '?reset=1', hash: '#access_token=a&type=recovery' })).toBe(true)
    expect(isPasswordRecoveryUrl({ search: '', hash: '#access_token=a&type=recovery' })).toBe(true)
    expect(isPasswordRecoveryUrl({ search: '', hash: '#/dang-nhap' })).toBe(false)
  })
})
