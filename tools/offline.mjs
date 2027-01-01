import assert from 'node:assert/strict'
import fs from 'node:fs'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import { browserFor } from './headless.mjs'

const api = process.argv.includes('gl') ? 'gl' : 'gpu'
const touch = process.argv.includes('touch')
const width = touch ? 850 : 1160,
  height = touch ? 393 : 656
const file = pathToFileURL(path.resolve(process.env.VESPER_BUILD ?? 'release/Vesper.html'))
file.hash = api === 'gl' ? 'webgl' : 'webgpu'
fs.mkdirSync('.temp', { recursive: true })
const browser = await browserFor(api)
const errors = [],
  remote = []
try {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch })
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) remote.push(r.url())
  })
  page.on('pageerror', (e) => {
    console.log('error', e.message.substring(0, 258))
    errors.push(String(e))
  })
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) console.log(m.type(), m.text().slice(0, 180))
    if (m.type() === 'error') errors.push(m.text())
  })
  const snap = async (tag) =>
    page.screenshot({ path: '.temp/offline-' + api + '-' + tag + '.jpg', quality: 94, timeout: 12000 })
  const button = (id) => page.locator('[data-do="' + id + '"]:visible:not([inert] *)').first()
  const click = async (id) =>
    touch ? button(id).tap({ timeout: 12000 }) : button(id).click({ timeout: 12000 })
  await page.context().setOffline(true)
  await page.goto(file.href, { timeout: 44000 })
  await page.locator('#boot').waitFor({ state: 'hidden', timeout: 36000 })
  await snap('start')
  await click('profile')
  await click('swap')
  assert.equal(await page.locator('#panelTitle').textContent(), 'Elara')
  await click('preview')
  await click('left')
  await click('back')
  assert.equal(await button('elara').getAttribute('aria-pressed'), 'true')
  await click('settings')
  const info = await page.textContent('#device')
  console.log(info)
  const release = JSON.parse(fs.readFileSync('package.json', 'utf8')).version.replace(/\.0$/, '')
  assert.ok(info.includes('Aftershock ' + release))
  assert.ok(info.includes(api === 'gl' ? 'WebGL 2' : 'WebGPU'))
  await click('back')
  await click('lab')
  const state = page.locator('#match')
  await state.waitFor({ state: 'visible' })
  assert.equal(
    await page
      .locator('#fighter0')
      .innerText()
      .then((x) => x.toLowerCase()),
    'elara',
  )
  if (touch) await page.locator('#padX').tap()
  else await page.keyboard.press('l')
  await page.waitForFunction(
    () =>
      document.getElementById('hp1').style.transform &&
      !['scaleX(1)', 'scaleX(1.000)'].includes(document.getElementById('hp1').style.transform),
    null,
    { timeout: 32000 },
  )
  console.log('Connected', await page.locator('#hp1').getAttribute('style'))
  await snap('hit')
  await click('pause')
  await click('guide')
  await snap('guide')
  await click('back')
  await click('home')
  // A file has no lobby to ring, so the title offers the wardrobe in its place.
  assert.equal(await button('online').isVisible(), false)
  await click('wardrobe')
  await button('wear').waitFor({ state: 'visible' })
  await click('back')
  await click('duel')
  await click('start-duel')
  await state.waitFor({ state: 'visible' })
  await page.keyboard.press('Enter')
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await page.locator('.panel.paused').waitFor({ timeout: 4500 })
  await click('home')
  await page.reload()
  await page.locator('#boot').waitFor({ state: 'hidden', timeout: 36000 })
  assert.equal(await button('elara').getAttribute('aria-pressed'), 'true')
  assert.deepEqual(remote, [])
  assert.deepEqual(errors, [])
  console.log(
    'Offline boot, profile, Elara, settings, live touch/keyboard hit, pause, guide, home, saved choice and reload OK',
  )
} finally {
  await browser.close()
}
