// Compare two offline releases or the three rivalries. Each run gets a fresh
// browser, the same viewport and a fixed wall-time window after the intro.
import { browserFor } from './headless.mjs'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const previous = process.argv[2]
assert.ok(previous, 'Supply the previous Vesper.html or "roster" as the first argument.')
const demos = previous === 'roster'
const mobile = !process.argv.includes('desktop')
const dpr = Number(process.env.DPR || 1)
const quality = process.env.QUALITY || 'auto'
assert.ok(['auto', 'speed', 'balanced', 'ultra'].includes(quality))
const viewport = { width: Number(process.env.W || 1040), height: Number(process.env.H || 585) }
const current = resolve('release/Vesper.html')
const files = { previous: resolve(previous), current }
assert.notEqual(files.previous, current)
const results = []
mkdirSync('.temp', { recursive: true })
for (const which of demos ? ['kaia', 'rumi', 'veyra'] : ['previous', 'current', 'current', 'previous']) {
  const browser = await browserFor('gl')
  try {
    const page = await browser.newPage({
      viewport,
      hasTouch: mobile,
      isMobile: mobile,
      deviceScaleFactor: dpr,
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 140)))
    await page.context().setOffline(true)
    await page.addInitScript(
      (q) => localStorage.setItem('vesper.1', JSON.stringify({ quality: q })),
      quality,
    )
    await page.goto(pathToFileURL(demos ? current : files[which]).href + '#webgl', {
      waitUntil: 'domcontentloaded',
    })
    await page.locator('#boot').waitFor({ state: 'hidden', timeout: 60000 })
    const hit = (id) =>
      page
        .locator('[data-do="' + id + '"]:visible:not([inert] *)')
        .first()
        [mobile ? 'tap' : 'click']()
    if (demos) {
      await hit(which)
      await page.locator('#stage[aria-busy]').waitFor({ state: 'hidden' })
    }
    await hit('settings')
    const info = await page.textContent('#device')
    assert.match(info, /WebGL 2/)
    if (demos) {
      await hit('back')
      await hit('demo')
      await page.locator('#match').waitFor({ state: 'visible' })
      assert.equal((await page.textContent('#fighter0')).toLowerCase(), which)
    } else {
      await hit('test')
      await page.locator('#testGauge').waitFor({ state: 'visible' })
    }
    const sample = await page.evaluate(async (demos) => {
      const next = () => new Promise((cb) => requestAnimationFrame(cb))
      let t = await next()
      const start = t
      while (t - start < (demos ? 3550 : 1450)) t = await next()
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
    }, demos)
    assert.ok(sample.active && sample.damaged)
    assert.deepEqual(errors, [])
    const { data, ...summary } = sample
    const result = { which, quality, viewport, mobile, dpr, browser: browser.version(), info, ...summary }
    console.log(JSON.stringify(result))
    results.push({ ...result, data })
    writeFileSync(
      '.temp/' + (demos ? 'roster-' + (mobile ? 'phone-' : 'desktop-') : 'comparison-') + quality + '.json',
      JSON.stringify(results, null, 2),
    )
  } finally {
    await browser.close()
  }
}
