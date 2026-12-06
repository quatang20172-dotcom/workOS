// With the app running locally, install Playwright outside the repo:
// npm install --prefix /tmp/workos-smoke playwright
// (cd /tmp/workos-smoke && npx playwright install chromium)
// NODE_PATH=/tmp/workos-smoke/node_modules node scripts/smoke-360.mjs
// Optional: SMOKE_BASE_URL, SMOKE_OUTPUT_DIR, SMOKE_PHASE=before|after,
// SMOKE_REVIEW_ROUTE, SMOKE_RESET_ROUTE, SMOKE_CLIENT_STATE, SMOKE_ADMIN_STATE,
// SMOKE_INBOX_ROUTE (a thread hash path). For local auth, set SMOKE_CLIENT_SESSION
// or SMOKE_ADMIN_SESSION to a JSON file containing the corresponding sessionStorage
// key/value pairs. Keep all fixture files outside the repo; use disposable accounts only.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { join } from 'node:path'

const { chromium } = createRequire(import.meta.url)('playwright')
const base = new URL(process.env.SMOKE_BASE_URL ?? 'http://localhost:5173/')
if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)) throw new Error('Use a local WorkOS server')
const output = process.env.SMOKE_OUTPUT_DIR ?? '/workspace/outputs/shots'
const phase = process.env.SMOKE_PHASE ?? 'after'
if (!['before', 'after'].includes(phase)) throw new Error('Invalid SMOKE_PHASE')

const routes = [
  ...['', 'trang-chu', 'bang-gia', 'dich-vu', 'mau', 'quy-trinh', 'cau-hoi', 'faq', 'lien-he', 'mau-san-pham', 'duyet-boi-nguoi']
    .map(slug => ({ name: slug || 'landing', path: `/${slug}` })),
  ...['dang-nhap', 'dang-ky', 'dang-nhap/dat-viec', 'admin/dang-nhap', 'doi-tac', 'agent/dang-nhap', 'cua-hang/dang-nhap', 'nv']
    .map(slug => ({ name: slug.replaceAll('/', '-'), path: `/${slug}`, kind: 'form' })),
  ...['dieu-khoan', 'hoan-tien', 'bao-mat', 'quyen-rieng-tu', 'tai-nguyen', 'dat-lai-mat-khau', 'duyet/s1-nonexistent']
    .map(slug => ({ name: slug.replaceAll('/', '-'), path: `/${slug}` })),
  { name: 'forgot', path: '/dang-nhap', kind: 'form' },
]
const skipped = []
for (const route of [
  { name: 'review', path: process.env.SMOKE_REVIEW_ROUTE, kind: 'review' },
  { name: 'reset', path: process.env.SMOKE_RESET_ROUTE, kind: 'form' },
  { name: 'chat', path: (process.env.SMOKE_CLIENT_STATE || process.env.SMOKE_CLIENT_SESSION) && '/app/chat', kind: 'chat', storageState: process.env.SMOKE_CLIENT_STATE, sessionFile: process.env.SMOKE_CLIENT_SESSION },
  { name: 'inbox', path: (process.env.SMOKE_ADMIN_STATE || process.env.SMOKE_ADMIN_SESSION) && process.env.SMOKE_INBOX_ROUTE, kind: 'chat', storageState: process.env.SMOKE_ADMIN_STATE, sessionFile: process.env.SMOKE_ADMIN_SESSION },
]) {
  if (route.path) routes.push(route)
  else skipped.push({ name: route.name, reason: 'No local fixture link or authenticated storage state' })
}

function measure() {
  const viewportWidth = window.innerWidth
  const scrollWidth = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth)
  const small = [...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=tab]')]
    .filter(element => element.checkVisibility({ visibilityProperty: true }) && !element.closest('[inert],[aria-hidden=true]'))
    .flatMap(element => {
      const { width, height } = element.getBoundingClientRect()
      if (!width || !height || (width >= 40 && height >= 40)) return []
      const label = element.getAttribute('aria-label') || element.getAttribute('placeholder') || element.textContent?.trim()
      return [{ tag: element.tagName, label: label?.slice(0, 80), width: Math.round(width), height: Math.round(height) }]
    })
  return { viewportWidth, scrollWidth, overflow: scrollWidth > viewportWidth, small }
}

async function keyboard(page, kind, filename, scope) {
  const field = scope.locator(kind === 'chat' || kind === 'review'
    ? 'textarea:visible' : 'form input:not([type=hidden]):not([type=checkbox]):visible, form textarea:visible').last()
  await field.waitFor({ timeout: 8000 })
  const action = kind === 'review' ? scope.getByRole('button', { name: 'Duyệt', exact: true })
    : field.locator('xpath=ancestor::form[1]').locator('[type=submit]:visible').last()
  await action.waitFor({ timeout: 5000 })
  await field.scrollIntoViewIfNeeded()
  await field.focus()
  await page.setViewportSize({ width: page.viewportSize().width, height: 400 })
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
  const visibility = (locator = action) => locator.evaluate(element => {
    const rect = element.getBoundingClientRect()
    const viewport = window.visualViewport
    const top = viewport?.offsetTop ?? 0
    const height = viewport?.height ?? window.innerHeight
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
    return { height, visible: rect.top >= top && rect.bottom <= top + height && element.contains(hit) }
  })
  const focused = await visibility()
  const fieldVisible = (await visibility(field)).visible
  await page.screenshot({ path: filename })
  if (!focused.visible) await action.scrollIntoViewIfNeeded({ timeout: 3000 })
  return { focused, fieldVisible, afterScroll: await visibility() }
}

await mkdir(output, { recursive: true })
const browser = await chromium.launch()
const results = []
try {
  for (const [width, height] of [[360, 740], [390, 844]]) {
    for (const { name, path, kind, storageState, sessionFile } of routes) {
      const context = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, storageState, serviceWorkers: 'block' })
      const page = await context.newPage()
      page.setDefaultTimeout(8000)
      const entry = { name, width, height }
      const filename = join(output, `s1-${phase}-${name}-${width}`)
      try {
        await context.route('**/*', route => new URL(route.request().url()).origin === base.origin ? route.continue() : route.abort())
        if (sessionFile) await context.addInitScript(({ origin, entries }) => {
          if (location.origin === origin) for (const [key, value] of entries) sessionStorage.setItem(key, value)
        }, { origin: base.origin, entries: Object.entries(JSON.parse(await readFile(sessionFile, 'utf8'))) })
        const url = new URL(base)
        url.hash = path
        const response = await page.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 15_000 })
        if (!response?.ok()) throw new Error(`HTTP ${response?.status() ?? 'unknown'}`)
        await page.locator('h1:visible, main:visible, form:visible').first().waitFor({ timeout: 15_000 })
        if (path.startsWith('/duyet/')) await page.getByText('Đang kiểm tra link…', { exact: true }).waitFor({ state: 'hidden' })
        if (['dieu-khoan', 'hoan-tien', 'bao-mat', 'quyen-rieng-tu'].includes(name)) await page.getByText('Đang tải chính sách…', { exact: true }).waitFor({ state: 'hidden' })
        if (name === 'dat-lai-mat-khau') await page.getByText('Đang kiểm tra liên kết…', { exact: true }).waitFor({ state: 'hidden' })
        if (name === 'forgot') await page.getByRole('button', { name: 'Quên mật khẩu?' }).click()
        Object.assign(entry, await page.evaluate(measure))
        await page.screenshot({ path: `${filename}.png` })
        if (kind) entry.keyboard = await keyboard(page, kind, `${filename}-keyboard.png`, name === 'forgot' ? page.getByRole('dialog') : page)
      } catch (error) {
        entry.error = String(error.message).split('\n')[0]
      } finally {
        results.push(entry)
        await context.close()
      }
    }
  }
} finally {
  await browser.close()
  await writeFile(join(output, `s1-${phase}.json`), JSON.stringify({ results, skipped }, null, 2))
}
console.table(results.map(({ name, width, overflow, small, keyboard, error }) => ({
  name, width, overflow, small: small?.length, keyboard: keyboard?.focused.visible,
  keyboardAfterScroll: keyboard?.afterScroll.visible, error,
})))
if (results.some(entry => entry.error || entry.overflow || entry.keyboard?.afterScroll.visible === false || (['chat', 'inbox'].includes(entry.name) && (!entry.keyboard?.focused.visible || !entry.keyboard?.fieldVisible)))) process.exitCode = 1
