import { webkit } from 'playwright-core'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { preview } from 'vite'
const file = process.argv.includes('file')
const touch = process.argv.includes('touch')
const dir = process.env.VESPER_ROOT || '.'
const web = file
  ? null
  : await preview({
      root: path.resolve(dir),
      preview: { port: 5195, host: '127.0.0.1', open: false },
      logLevel: 'silent',
    })
const location = file
  ? pathToFileURL(path.resolve(dir, 'release/Vesper.html')).href
  : web.resolvedUrls.local[0]
const errors = []
const browser = await webkit.launch({ headless: true })
fs.mkdirSync('.temp', { recursive: true })
try {
  const page = await browser.newPage({
    viewport: touch ? { width: 845, height: 390 } : { width: 960, height: 540 },
    hasTouch: touch,
    isMobile: touch,
  })
  page.setDefaultTimeout(30000)
  page.on('pageerror', (e) => {
    errors.push(e.message.slice(0, 116))
    console.log('Error', e.message.slice(0, 185))
  })
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 216))
  })
  await page.goto(location, { waitUntil: 'domcontentloaded' })
  console.log(
    'Engines',
    await page.evaluate(() => [!!navigator.gpu, !!document.createElement('canvas').getContext('webgl2')]),
  )
  await page.waitForFunction(
    () => document.querySelector('#boot').hidden || !document.querySelector('#failure').hidden,
  )
  const message = await page.textContent('#failure')
  assert.ok(!message, message)
  const click = async (id) => {
    const b = page.locator('[data-do="' + id + '"]:visible:not([inert] *)').first()
    if (touch) await b.tap()
    else await b.click()
  }
  await click('profile')
  assert.equal(await page.locator('#panelTitle').textContent(), 'Kaia')
  await click('preview')
  await click('right')
  await click('back')
  await click('settings')
  console.log('Active:', await page.textContent('#device'))
  await click('back')
  await click('lab')
  if (touch) await page.locator('#padX').tap()
  else await page.keyboard.press('l')
  await page.waitForFunction(() =>
    ['scaleX(0.806)', 'scaleX(.806)'].includes(document.getElementById('hp1').style.transform),
  )
  await page.screenshot({ path: '.temp/webkit-' + (touch ? 'mobile' : 'desktop') + '.jpg', quality: 93 })
  await click('reset')
  await click('route')
  assert.equal(await page.textContent('#route'), 'Tiger knee')
  if (touch) {
    const stick = await page.locator('#stick').boundingBox()
    await page.touchscreen.tap(stick.x + stick.width / 2, stick.y + stick.height * 0.11)
    await page.locator('#padD').tap()
  } else {
    await page.keyboard.press('e')
    await page.keyboard.press('i')
  }
  await page.waitForFunction(() => document.getElementById('route').textContent === 'Connected', null, {
    timeout: 6000,
  })
  assert.equal(await page.locator('#chain .done').count(), 2)
  await page.screenshot({
    path: '.temp/webkit-jump-' + (touch ? 'mobile' : 'desktop') + '.jpg',
    quality: 94,
  })
  await click('pause')
  await click('home')
  assert.ok(await page.isVisible('#front'))
  assert.deepEqual(errors, [])
  console.log(
    'WebKit',
    touch ? 'touch' : 'keyboard',
    file ? 'file' : 'HTTP',
    'practice, Redline, airborne kick drill and return OK',
  )
} finally {
  await browser.close()
  await web?.close()
}
