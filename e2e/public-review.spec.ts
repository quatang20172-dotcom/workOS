import { proofLabel, reviewBrand, reviewCases } from './data'
import { blockOutsideApp, checkWidth, expect, pipelineCard, shot, signIn, test } from './fixtures'

for (const decision of reviewCases) {
  test(`anonymous reviewer can ${decision === 'approve' ? 'approve' : 'request changes with an image pin'}`, async ({ page, context, browser, baseURL }, info) => {
    const adminPage = await context.newPage()
    await signIn(adminPage, 'admin')
    const brand = reviewBrand(info.project.name, decision)
    await pipelineCard(adminPage, brand).getByRole('link', { name: new RegExp(brand) }).click()
    await expect(adminPage.getByRole('heading', { level: 1, name: new RegExp(brand) })).toBeVisible()
    await checkWidth(adminPage, 'Admin job detail')
    await adminPage.getByRole('navigation', { name: 'Chi tiết việc' }).getByRole('link', { name: 'Duyệt', exact: true }).click()
    const round = adminPage.getByRole('region', { name: 'Vòng duyệt', exact: true })
    await round.getByRole('button', { name: 'Tạo link duyệt', exact: true }).click()
    const reviewLink = round.getByRole('textbox', { name: 'Link duyệt', exact: true })
    await expect(reviewLink).toHaveValue(/#\/duyet\/[\w-]+\.[\w-]+$/)
    await checkWidth(adminPage, 'Admin review round')
    const url = await reviewLink.inputValue()
    expect(new URL(url).origin).toBe(new URL(adminPage.url()).origin)

    const guest = await browser.newContext({ ...contextOptions(page), serviceWorkers: 'block' })
    try {
      await blockOutsideApp(guest, baseURL)
      const publicPage = await guest.newPage()
      await publicPage.goto(url)
      await expect(publicPage.getByRole('heading', { name: 'Duyệt bản nháp · Bản 1', exact: true })).toBeVisible()
      const preview = publicPage.getByRole('img', { name: proofLabel, exact: true })
      await expect.poll(() => preview.evaluate(node => (node as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
      await checkWidth(publicPage, 'Anonymous review')
      const approve = publicPage.getByRole('button', { name: 'Duyệt', exact: true })
      const change = publicPage.getByRole('button', { name: 'Yêu cầu sửa (1 lượt)', exact: true })
      await expect(approve).toBeDisabled()
      await expect(change).toBeDisabled()
      await publicPage.getByLabel('Tên người duyệt').fill('Khách duyệt E2E')
      const note = decision === 'approve' ? 'Đồng ý với thiết kế này.' : 'Tăng khoảng cách bên trái logo.'
      if (decision === 'changes') {
        const box = await preview.boundingBox()
        if (!box) throw new Error('Preview has no rendered bounds')
        await preview.click({ position: { x: box.width * 0.3, y: box.height * 0.4 } })
        await publicPage.getByLabel('Góp ý tại vị trí này').fill(note)
        await expect(change).toBeDisabled()
        await publicPage.getByRole('button', { name: 'Thêm góp ý vào bản gửi (0/20)', exact: true }).click()
        const annotation = publicPage.getByRole('list', { name: 'Góp ý trong bản gửi' }).getByRole('listitem')
        await expect(annotation).toContainText(/(2[89]|3[0-2])(\.\d+)?%, (3[89]|4[0-2])(\.\d+)?%/)
        await expect(annotation).toContainText(note)
        await expect(publicPage.getByRole('button', { name: `Ghim 1: ${note}`, exact: true })).toBeVisible()
        await checkWidth(publicPage, 'Anonymous review with pin')
        await shot(publicPage, info, 'review-pin')
      } else {
        await publicPage.getByLabel('Ghi chú chung').fill(note)
      }
      await (decision === 'approve' ? approve : change).click()
      await expect(publicPage.getByText('Đã gửi quyết định qua liên kết duyệt. Cảm ơn bạn!')).toBeVisible()
      await checkWidth(publicPage, 'Review completed')
      await shot(publicPage, info, `review-${decision}`)
      await publicPage.reload()
      await expect(publicPage.getByRole('alert')).toContainText(decision === 'approve' ? 'Vòng duyệt đã được duyệt.' : 'Vòng duyệt đã gửi yêu cầu sửa.')
      await checkWidth(publicPage, 'Closed review link')
      await adminPage.reload()
      await expect(round.getByText(note, { exact: false })).toBeVisible()
      await expect(round.getByText(`Duyệt khách hàng · Khách hàng · ${decision === 'approve' ? 'Đã duyệt' : 'Yêu cầu sửa'}`, { exact: true })).toBeVisible()
      await checkWidth(adminPage, 'Persisted Studio review')
    } finally {
      await guest.close()
    }
  })
}

function contextOptions(page: import('@playwright/test').Page) {
  const viewport = page.viewportSize()!
  const mobile = viewport.width === 360
  return { viewport, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2.75 : 1 }
}
