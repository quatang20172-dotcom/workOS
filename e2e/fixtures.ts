import { expect, test as base, type BrowserContext, type Page, type TestInfo } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { accounts } from './data'

export async function blockOutsideApp(context: BrowserContext, baseURL: string | undefined) {
  if (!baseURL) throw new Error('Playwright baseURL is required')
  const origin = new URL(baseURL).origin
  await context.route(/^https?:\/\//, route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort())
}

export const test = base.extend({
  context: async ({ context, baseURL }, use) => {
    await blockOutsideApp(context, baseURL)
    await use(context)
  },
})
export { expect }

export const productionPipeline = '/#/admin/viec/pipeline-san-xuat'

export async function checkWidth(page: Page, state: string) {
  if (page.viewportSize()?.width !== 360) return
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await expect.poll(() => page.evaluate(() => {
    const { clientWidth, scrollWidth } = document.documentElement
    return { width: clientWidth, overflow: Math.max(scrollWidth, document.body.scrollWidth) - clientWidth }
  }), { message: `${state}: no document-level horizontal overflow at 360 CSS px` }).toEqual({ width: 360, overflow: 0 })
}

export async function shot(page: Page, info: TestInfo, state: string) {
  const directory = process.env.E2E_SCREENSHOT_DIR
  if (!directory) return
  await mkdir(directory, { recursive: true })
  await page.screenshot({ path: join(directory, `e1-${info.project.name}-${state}.png`), animations: 'disabled' })
}

export async function fillLogin(page: Page, email: string, password: string) {
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password)
}

export async function signIn(page: Page, role: keyof typeof accounts) {
  await page.goto(role === 'admin' ? productionPipeline : '/#/dang-nhap')
  await expect(page.getByRole('heading', { name: /^Đăng nhập /, level: 1 })).toBeVisible()
  await checkWidth(page, `${role} login`)
  await fillLogin(page, accounts[role].email, accounts[role].password)
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click()
  if (role === 'admin') {
    await expect(page.getByRole('heading', { name: 'Bảng theo dõi sản xuất' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Làm mới', exact: true })).toBeEnabled()
    await checkWidth(page, 'Production pipeline')
  } else {
    await expect(page).toHaveURL(/#\/app$/)
    await expect(page.getByRole('heading', { name: /^Chào /, level: 1 })).toBeVisible()
    await checkWidth(page, 'Customer dashboard')
  }
}

export const pipelineCard = (page: Page, brand: string) => page.getByRole('article').filter({
  has: page.getByRole('heading', { name: brand, exact: true }),
})
