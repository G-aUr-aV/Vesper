import { castTest } from './roster-test.mjs'
import { browserFor } from './headless.mjs'
import { identities, roster, moves } from '../src/sim/moves.ts'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import path from 'node:path'
import { mkdtempSync, readFileSync, existsSync, rmSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import os from 'node:os'
const root = mkdtempSync(path.join(os.tmpdir(), 'vesper-test-'))
const archive = process.env.VESPER_SITE ?? 'release/Vesper-Sites.zip'
const members = execFileSync('unzip', ['-Z1', archive], { encoding: 'utf-8' }).trim().split('\n')
assert.ok(
  members.every(
    (f) =>
      !f.includes('..') &&
      !path.isAbsolute(f) &&
      /^(art\/|assets\/|index.html$|credits.txt$|share.jpg$|manifest.webmanifest$|icon-(192|512|mask).png$)/.test(
        f,
      ),
  ),
  'Unexpected archive member',
)
execFileSync('unzip', ['-qo', archive, '-d', root])
const served = [],
  failed = []
const types = {
  '.html': 'text/html',
  '.mp3': 'audio/mpeg',
  '.glb': 'model/gltf-binary',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.jpg': 'image/jpeg',
  '.webmanifest': 'application/manifest+json',
}
const server = createServer((req, res) => {
  const uri = new URL(req.url, 'http://localhost')
  const name = uri.pathname.slice('/preview/game/'.length) || 'index.html'
  const file = path.resolve(root, name)
  if (
    !file.startsWith(root + path.sep) ||
    !existsSync(file) ||
    !uri.pathname.startsWith('/preview/game/')
  ) {
    failed.push(name)
    res.writeHead(404).end()
    return
  }
  served.push(name)
  res.setHeader('Content-Type', types[path.extname(file)] || 'text/plain')
  res.end(readFileSync(file))
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const gpu = process.argv.includes('gpu')
const browser = await browserFor(gpu ? 'gpu' : 'gl')
const url = 'http://127.0.0.1:' + server.address().port + '/preview/game/'
const errors = []
mkdirSync('.temp', { recursive: true })
// Test the packaged game in wall time. The browser dispatches two physical
// touch points and the HUD confirms the connection without dev hooks.
async function phonePractice() {
  const mobile = await browser.newPage({
    viewport: { width: 852, height: 393 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 3,
  })
  mobile.on('pageerror', (e) => errors.push(e.message.slice(0, 180)))
  mobile.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 180))
  })
  mobile.on('request', (r) => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith(url)) failed.push(r.url().slice(0, 126))
  })
  const input = await mobile.context().newCDPSession(mobile)
  const touch = (type, ...touchPoints) => input.send('Input.dispatchTouchEvent', { type, touchPoints })
  const tap = (id) =>
    mobile
      .locator('[data-do="' + id + '"]:visible:not([inert] *)')
      .first()
      .tap()
  const point = async (id, selector, u, v) => {
    const b = await mobile.locator(selector).boundingBox()
    assert.ok(b, selector)
    return { id, x: b.x + u * b.width, y: b.y + v * b.height }
  }
  await mobile.goto(url)
  await mobile.locator('#boot').waitFor({ state: 'hidden', timeout: 45000 })
  assert.equal(await mobile.evaluate(() => !!window.vesper), false)
  await tap('settings')
  await tap('quality')
  await tap('quality')
  assert.match(await mobile.textContent('#device'), /1491 × 688/)
  await tap('back')
  for (const [i, hero] of identities.entries()) {
    const name = moves[roster[hero].airKick].name
    await mobile.setViewportSize(i % 2 ? { width: 393, height: 852 } : { width: 852, height: 393 })
    await tap(hero)
    await tap('lab')
    await mobile.locator('#match').waitFor({ state: 'visible' })
    await tap('route')
    assert.equal(await mobile.textContent('#route'), name)
    assert.equal(await mobile.locator('[data-game=jump]').count(), 0)
    const stick = await point(1, '#stick', 0.8, 0.2)
    const kick = await point(2, '#padD', 0.5, 0.5)
    await touch('touchStart', await point(1, '#stick', 0.5, 0.5))
    // Queue both fingers before waiting for a render. On software WebGL, a
    // round trip through the HUD can outlast the aerial attack window.
    await Promise.all([touch('touchMove', stick), touch('touchStart', stick, kick)])
    await mobile.waitForFunction(() => document.querySelector('#route').textContent === 'Connected', null, {
      timeout: 3000,
    })
    await touch('touchEnd')
    assert.equal(await mobile.locator('#chain .done').count(), 2, name)
    assert.match(await mobile.locator('#hp1').getAttribute('style'), /scaleX\(0\./)
    await mobile.screenshot({ path: '.temp/packaged-' + hero + '.jpg', quality: 93 })
    await tap('pause')
    await tap('home')
    console.log('Packaged', name, 'connected with joystick and a second touch at DPR 3')
  }
  await mobile.close()
}
try {
  const page = await browser.newPage({ viewport: { width: 1040, height: 585 } })
  page.on('pageerror', (e) => {
    errors.push(e.message.slice(0, 220))
    console.log(e.message.slice(0, 160))
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text().slice(0, 183))
      console.log(m.text().slice(0, 175))
    }
  })
  page.on('request', (r) => {
    if (/^https?:/.test(r.url()) && !r.url().startsWith(url)) failed.push(r.url().slice(0, 126))
  })
  page.setDefaultTimeout(30000)
  if (!gpu)
    await page.addInitScript(() =>
      Object.defineProperty(navigator, 'gpu', { get: () => undefined, configurable: true }),
    )
  await page.goto(gpu ? url + '#webgpu' : url)
  await page.locator('#boot').waitFor({ state: 'hidden' })
  assert.deepEqual(served.filter((f) => f.endsWith('.glb')).sort(), ['art/elara.glb', 'art/kaia.glb'])
  const click = async (id) =>
    page
      .locator('[data-do="' + id + '"]:visible:not([inert] *)')
      .first()
      .click()
  await click('settings')
  const status = await page.textContent('#device')
  console.log('unpacked ZIP', status)
  assert.match(status, gpu ? /WebGPU/ : /WebGL 2/)
  await click('metrics')
  await click('back')
  await click('demo')
  await page.waitForFunction(() => document.querySelector('#stage').dataset.state === 'demo')
  await page.waitForFunction(
    () =>
      document.querySelector('#hp1').style.transform !== 'scaleX(1)' &&
      document.querySelector('#hp1').style.transform !== 'scaleX(1.000)' &&
      document.querySelector('#hp1').style.transform !== '',
    null,
    { timeout: 75000 },
  )
  console.log('Demo hit', await page.getAttribute('#hp1', 'style'))
  await page.screenshot({ path: '.temp/zipped-' + (gpu ? 'gpu' : 'gl') + '.jpg', quality: 94 })
  if (process.argv.includes('complete')) {
    await page.waitForFunction(() => document.querySelector('#stage').dataset.state === 'menu', null, {
      timeout: 290000,
    })
    await click('demo')
    await page.waitForFunction(() => document.querySelector('#stage').dataset.state === 'demo')
  }
  await click('versus')
  await page.waitForFunction(() => document.querySelector('#stage').dataset.state === 'match')
  await page.keyboard.press('Escape')
  await click('home')
  assert.ok(
    served.includes('art/midnight.mp3') &&
      served.includes('art/kaia.glb') &&
      served.includes('art/elara.glb'),
  )
  if (!gpu) {
    await page.close()
    await phonePractice()
    await castTest(browser, url)
  }
  assert.deepEqual(failed, [])
  assert.deepEqual(errors, [])
  console.log(
    'Loaded',
    new Set(served).size,
    'same-origin assets in a nested path. Demo, live match and back passed.',
  )
} finally {
  await browser.close()
  server.close()
  rmSync(root, { recursive: true, force: true })
}
