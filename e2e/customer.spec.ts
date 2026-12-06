import { checkWidth, expect, shot, signIn, test } from './fixtures'

test('customer creates a brief, views the quote and places the order using local credit', async ({ page }, info) => {
  await signIn(page, 'customer')
  await page.getByRole('button', { name: 'Đặt việc mới', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Đặt việc', exact: true })).toBeVisible()
  await checkWidth(page, 'Service selection')
  await page.getByRole('button', { name: 'Chọn Logo tối giản', exact: true }).click()
  const brief = page.getByRole('region', { name: 'Tạo yêu cầu mới' })
  const brand = `Tiệm Mộc ${info.project.name}`
  const goal = 'Ra mắt bộ nhận diện vào cuối tuần.'
  await brief.getByLabel('Tên thương hiệu', { exact: true }).fill(brand)
  await brief.getByLabel(/Bạn muốn có gì trong 7 ngày tới/).fill(goal)
  await brief.getByLabel(/Khách hàng mục tiêu/).fill('Khách quanh tiệm cà phê')
  await brief.getByLabel(/Phong cách thiết kế/).fill('Đường nét tối giản, màu tím')
  await checkWidth(page, 'Brief form')
  await brief.getByRole('button', { name: 'Xem lại', exact: true }).click()
  await expect(brief.getByRole('heading', { name: 'Xem lại yêu cầu' })).toBeVisible()
  await expect(brief.getByText(goal, { exact: true })).toBeVisible()
  await checkWidth(page, 'Brief confirmation')
  await brief.getByRole('button', { name: 'Gửi yêu cầu báo giá', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Báo giá đã sẵn sàng' })).toBeVisible()
  await checkWidth(page, 'Brief submitted')
  await page.getByRole('link', { name: /^Xem chi tiết báo giá/ }).click()
  await expect(page).toHaveURL(/#\/app\/bao-gia\/[^/]+$/)
  await expect(page.getByRole('heading', { name: 'Báo giá logo tối giản' })).toBeVisible()
  await expect(page.getByText(goal, { exact: true })).toBeVisible()
  await checkWidth(page, 'Quote')
  await shot(page, info, 'quote')
  await page.getByRole('radio', { name: /^Số dư trả trước/ }).check()
  await page.getByRole('checkbox', { name: /^Tôi đồng ý với điều khoản/ }).check()
  await page.getByRole('button', { name: 'Chấp nhận & thanh toán cọc' }).click()
  await expect(page).toHaveURL(/#\/app\/don-hang\/AIS-[^/]+$/)
  await expect(page.getByRole('heading', { name: `Logo tối giản · ${brand}` })).toBeVisible()
  await checkWidth(page, 'Order detail')
  await shot(page, info, 'order')
})

test('customer double-clicks chat send and only one message is persisted', async ({ page }, info) => {
  await signIn(page, 'customer')
  await page.goto('/#/app/chat')
  await expect(page.getByRole('heading', { name: /^Trợ lý/, level: 1 })).toBeVisible()
  const input = page.getByRole('textbox', { name: 'Tin nhắn', exact: true })
  const send = page.getByRole('button', { name: 'Gửi', exact: true })
  const text = `Tôi cần hỗ trợ về đơn hàng (${info.project.name}).`
  const bubble = page.getByRole('log').getByText(text, { exact: true })
  let turns = 0
  page.on('request', request => {
    if (request.method() === 'POST' && request.postData()?.includes('persistConversationTurn')) turns++
  })
  await expect(bubble).toHaveCount(0)
  await input.fill(text)
  await send.dblclick()
  await expect(input).toBeEmpty()
  await expect(bubble).toHaveCount(1)
  await checkWidth(page, 'Chat after double click')
  await page.reload()
  await expect(bubble).toBeVisible()
  await expect(bubble).toHaveCount(1)
  expect(turns).toBe(1)
  await checkWidth(page, 'Reloaded chat')
  await shot(page, info, 'chat')
})

test('chat composer stays in view after the focused mobile viewport shrinks to 400px', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-chrome', 'Mobile viewport scenario')
  await signIn(page, 'customer')
  await page.goto('/#/app/chat')
  const input = page.getByRole('textbox', { name: 'Tin nhắn', exact: true })
  const send = page.getByRole('button', { name: 'Gửi', exact: true })
  await input.tap()
  await input.fill('Nháp trên điện thoại')
  await checkWidth(page, 'Chat before keyboard resize')
  await page.setViewportSize({ width: 360, height: 400 })
  await expect(input).toBeFocused()
  for (const control of [input, send]) {
    await expect(control).toBeInViewport({ ratio: 1 })
    await expect.poll(() => control.evaluate(node => {
      const { left, right, top, bottom } = node.getBoundingClientRect()
      const viewport = window.visualViewport
      const inViewport = viewport && top >= viewport.offsetTop && bottom <= viewport.offsetTop + viewport.height
      const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2)
      return Boolean(inViewport && node.contains(hit))
    })).toBe(true)
  }
  await expect(input).toHaveValue('Nháp trên điện thoại')
  await checkWidth(page, 'Chat at 360 × 400')
  await shot(page, info, 'chat-keyboard-400px')
})
