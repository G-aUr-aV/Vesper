import { browserFor, serve } from './headless.mjs'
import assert from 'node:assert/strict'

export const runStage = async (
  callback,
  {
    api = 'gl',
    width = 1260,
    height = 708,
    touch = false,
    quality = 'ultra',
    trace = false,
    motion = true,
    density = 1,
  } = {},
) => {
  const { server, url } = await serve()
  const browser = await browserFor(api)
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: density,
    isMobile: touch,
    hasTouch: touch,
  })
  const errors = []
  page.on('pageerror', (e) => {
    console.error(e.stack?.slice(0, 450))
    errors.push(e.message)
  })
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type()) || trace) console.log(m.type(), m.text().slice(0, 415))
    if (m.type() === 'error') errors.push(m.text())
  })
  const c = async (expr) => page.evaluate(expr)
  const step = async (t = 1) =>
    page.evaluate((n) => {
      const app = window.vesper
      if (n === 0) app.tick(0)
      while (n > 0) {
        const ticks = Math.min(n, 7)
        app.tick(ticks / 60)
        n -= ticks
      }
    }, t)
  const wait = async () => {
    await c(async () => {
      const b = window.vesper.stage.gl.backend
      await b.device?.queue.onSubmittedWorkDone()
    })
    await page.waitForTimeout(130)
  }
  const snap = async (name) => {
    await wait()
    await page.screenshot({ path: '.temp/' + name + '.jpg', quality: 95 })
  }
  const press = async (id) =>
    page
      .locator('[data-do="' + id + '"]:visible:not([inert] *)')
      .first()
      .click({ timeout: 4500 })
  const resize = async (w, h) => {
    await page.setViewportSize({ width: w, height: h })
    await c(() => window.vesper.resize())
    await step(1)
  }
  try {
    await page.addInitScript(
      (config) => {
        if (!localStorage.getItem('vesper.1')) localStorage.setItem('vesper.1', JSON.stringify(config))
      },
      {
        quality,
        motion,
      },
    )
    await page.goto(url + '?rehearse&' + api, { waitUntil: 'domcontentloaded' })
    await page.waitForFunction(() => window.vesper || !document.querySelector('#failure').hidden, null, {
      timeout: 30000,
    })
    const boot = await c(
      () => window.vesper?.stage.info || 'error ' + document.querySelector('#failure').innerText,
    )
    console.log(boot)
    assert.match(boot, api === 'gl' ? /WebGL 2/ : /WebGPU/)
    await callback({ page, c, step, snap, press, resize, wait })
    assert.deepEqual(errors, [])
  } finally {
    await browser.close()
    await server.close()
  }
}
