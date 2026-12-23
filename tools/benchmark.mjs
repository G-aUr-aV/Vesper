import { browserFor } from './headless.mjs'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
const url = process.env.FIGHT_URL || pathToFileURL(path.resolve('release/Vesper.html')).href
const api = process.argv.includes('gpu') ? 'gpu' : 'gl'
const browser = await browserFor(api)
try {
  const page = await browser.newPage({
    viewport: { width: 1040, height: 585 },
    isMobile: true,
    hasTouch: true,
  })
  page.setDefaultTimeout(45000)
  page.on('pageerror', (e) => console.log('error', e.message.slice(0, 300)))
  const b = (s) => page.locator('[data-do="' + s + '"]:visible:not([inert] *)').first()
  await page.goto(url + (api === 'gl' ? '#webgl' : '#webgpu'), { waitUntil: 'domcontentloaded' })
  await page.locator('#boot').waitFor({ state: 'hidden' })
  await b('settings').tap()
  console.log(await page.textContent('#device'))
  await b('metrics').tap()
  await b('back').tap()
  await b('demo').tap()
  const timing = await page.evaluate(async () => {
    const waits = []
    const frame = async () => new Promise((r) => requestAnimationFrame(r))
    let last = await frame()
    for (let i = 0; i < 120; i++) {
      const now = await frame()
      if (i > 9) waits.push(now - last)
      last = now
    }
    const sorted = waits.sort((a, b) => a - b)
    return {
      fps: (1000 * waits.length) / waits.reduce((a, b) => a + b, 0),
      p50: sorted[55],
      p95: sorted[104],
      status: document.querySelector('#metrics').textContent,
    }
  })
  console.log(timing)
  if (process.env.BENCH_SHOT)
    await page.screenshot({ path: '.temp/bench-' + (process.env.LABEL || 'current') + '.jpg', quality: 94 })
} finally {
  await browser.close()
}
