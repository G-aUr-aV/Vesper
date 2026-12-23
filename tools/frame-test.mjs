// Run the same test a player can start. Independently observe frame intervals
// using a separate callback; no game hooks or manual stepping are involved.
import { browserFor, serve } from './headless.mjs'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'
const session = process.argv.includes('dev') ? await serve() : undefined
const browser = await browserFor(process.argv.includes('gpu') ? 'gpu' : 'gl')
const touch = !process.argv.includes('desktop')
const width = Number(process.env.W || 1040),
  height = Number(process.env.H || 585)
const page = await browser.newPage({
  viewport: { width, height },
  deviceScaleFactor: Number(process.env.DPR || 1),
  hasTouch: touch,
  isMobile: touch,
})
const errors = []
page.on('pageerror', (e) => errors.push(e.message.slice(0, 340)))
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text().slice(0, 340))
})
try {
  const url = session?.url || pathToFileURL(path.resolve('release/Vesper.html')).href
  if (process.env.QUALITY)
    await page.addInitScript(
      (q) => localStorage.setItem('vesper.1', JSON.stringify({ quality: q })),
      process.env.QUALITY,
    )
  await page.goto(url + (process.argv.includes('gpu') ? '#webgpu' : ''))
  const choose = (id) =>
    page
      .locator('[data-do="' + id + '"]:visible:not([inert] *)')
      .first()
      [touch ? 'tap' : 'click']()
  const snap = (label) =>
    page.screenshot({
      path: '.temp/test-' + (process.env.NAME || 'local') + '-' + label + '.jpg',
      quality: 94,
    })
  await page.locator('#boot').waitFor({ state: 'hidden', timeout: 50000 })
  await choose('settings')
  console.log('Device', await page.textContent('#device'))
  await snap('settings')
  await choose('test')
  await page.locator('#testGauge').waitFor({ state: 'visible' })
  await snap('start')
  await choose('back')
  await page.locator('.settings').waitFor({ state: 'visible' })
  await choose('test')
  await page.locator('#testGauge').waitFor({ state: 'visible' })
  await page.keyboard.press('Enter')
  const actual = await page.evaluate(async () => {
    const wait = () => new Promise((r) => requestAnimationFrame(r))
    const begin = await wait()
    let last = begin,
      t = begin,
      frames = []
    while (!document.querySelector('#testGauge').hidden && t - begin < 60000) {
      last = t
      t = await wait()
      if (t - begin > 1550 && t - begin < 15800) frames.push(t - last)
    }
    return {
      seconds: (t - begin) / 1000,
      callbacks: frames.length,
      fps: (frames.length * 1000) / frames.reduce((x, y) => x + y, 0),
      p95: frames.sort((x, y) => x - y)[Math.ceil(frames.length * 0.95) - 1],
    }
  })
  console.log('Independent sample', actual)
  await page.locator('.report').waitFor({ state: 'visible', timeout: 4000 })
  const text = await page.locator('.report').innerText()
  console.log(text)
  assert.match(text, /frames over 20 ms/i)
  const reported = parseFloat(await page.textContent('#avg'))
  assert.ok(reported > 0 && Math.abs(actual.fps - reported) < Math.max(3, reported * 0.12))
  await page.waitForTimeout(400)
  await snap('result')
  await choose('settings')
  await choose('back')
  await choose('lab')
  await choose('pause')
  await choose('settings')
  assert.equal(await page.locator('[data-do=test]:visible').count(), 0)
  await choose('back')
  await choose('resume')
  await page.locator('#match').waitFor({ state: 'visible' })
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await session?.server.close()
}
