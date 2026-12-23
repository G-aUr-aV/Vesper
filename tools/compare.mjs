// Compare two offline releases on the same machine. Each run gets a fresh
// browser, the same viewport and a fixed wall-time window after the intro.
import { browserFor } from './headless.mjs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const previous = process.argv[2]
assert.ok(previous, 'Supply the previous Vesper.html as the first argument.')
const quality = process.env.QUALITY || 'auto'
assert.ok(['auto', 'speed', 'balanced', 'ultra'].includes(quality))
const viewport = { width: Number(process.env.W || 1040), height: Number(process.env.H || 585) }
const current = resolve('release/Vesper.html')
const files = { previous: resolve(previous), current }
assert.notEqual(files.previous, current)
const results = []
mkdirSync('.temp', { recursive: true })
for (const which of ['previous', 'current', 'current', 'previous']) {
  const browser = await browserFor('gl')
  try {
    const page = await browser.newPage({ viewport, hasTouch: true, isMobile: true, deviceScaleFactor: 1 })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 140)))
    await page.context().setOffline(true)
    await page.addInitScript(
      (q) => localStorage.setItem('vesper.1', JSON.stringify({ quality: q })),
      quality,
    )
    await page.goto(pathToFileURL(files[which]).href + '#webgl', { waitUntil: 'domcontentloaded' })
    await page.locator('#boot').waitFor({ state: 'hidden', timeout: 60000 })
    const hit = (id) =>
      page
        .locator('[data-do="' + id + '"]:visible:not([inert] *)')
        .first()
        .tap()
    await hit('settings')
    const info = await page.textContent('#device')
    assert.match(info, /WebGL 2/)
    await hit('test')
    await page.locator('#testGauge').waitFor({ state: 'visible' })
    const sample = await page.evaluate(async () => {
      const next = () => new Promise((cb) => requestAnimationFrame(cb))
      let t = await next()
      const start = t
      while (t - start < 1450) t = await next()
      const begin = t,
        data = []
      while (t - begin < 14100) {
        const prev = t
        t = await next()
        data.push(t - prev)
      }
      const sorted = data.slice().sort((a, b) => a - b)
      const n = sorted.length,
        pct = (q) => Number(sorted[Math.ceil(n * q) - 1].toFixed(2))
      const c = document.querySelector('#scene')
      return {
        active: !document.querySelector('#match').hidden,
        frames: n,
        elapsed: +((t - begin) / 1000).toFixed(3),
        fps: +((1000 * n) / (t - begin)).toFixed(2),
        p50: pct(0.5),
        p95: pct(0.95),
        p99: pct(0.99),
        worst: pct(1),
        over20: data.filter((x) => x > 20).length,
        over40: data.filter((x) => x > 40).length,
        resolution: c.width + ' × ' + c.height,
        damaged: document.querySelector('#hp1').style.transform !== 'scaleX(1)',
        data,
      }
    })
    assert.ok(sample.active && sample.damaged)
    assert.deepEqual(errors, [])
    const { data, ...summary } = sample
    const result = { which, quality, viewport, browser: browser.version(), info, ...summary }
    console.log(JSON.stringify(result))
    results.push({ ...result, data })
    writeFileSync('.temp/comparison-' + quality + '.json', JSON.stringify(results, null, 2))
  } finally {
    await browser.close()
  }
}
