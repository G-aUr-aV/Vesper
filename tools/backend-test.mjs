// The two software paths are a deterministic check of renderer selection.
// Never claim that this simulates a particular GPU or mobile device.
import { browserFor, serve } from './headless.mjs'
import assert from 'node:assert/strict'

const { server, url } = await serve()
try {
  for (const api of ['gl', 'gpu']) {
    const browser = await browserFor(api)
    try {
      for (const hash of api === 'gl' ? ['#webgl', ''] : ['', '#webgpu']) {
        const page = await browser.newPage({ viewport: { width: 768, height: 432 } })
        await page.addInitScript(
          (q) => localStorage.setItem('vesper.1', JSON.stringify({ quality: q })),
          hash ? 'ultra' : 'auto',
        )
        const err = []
        page.on('pageerror', (e) => err.push(e.message.slice(0, 130)))
        await page.goto(url + '?rehearse' + hash)
        await page.waitForFunction(() => window.vesper || !document.querySelector('#failure').hidden)
        const info = await page.evaluate(async () => {
          const stage = window.vesper?.stage
          if (!stage) throw Error(document.querySelector('#failure').textContent)
          const adapter = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' })
          return {
            device: stage.info,
            nativeMSAA: stage.gl.getContext().getContextAttributes?.().antialias,
            requestedSamples: stage.gl.currentSamples,
            fallback: adapter?.info?.isFallbackAdapter,
            tier: stage.scaler.tier,
          }
        })
        console.log(api, hash || 'automatic', info)
        assert.deepEqual(err, [])
        if (hash === '#webgl') assert.equal(info.nativeMSAA, true)
        if (hash === '#webgpu') assert.match(info.device, /WebGPU/)
        if (!hash && (info.fallback || api === 'gl')) assert.match(info.device, /WebGL 2/)
        if (!hash && info.device.includes('Software')) {
          assert.equal(info.tier, 0)
          assert.equal(info.nativeMSAA, false)
        }
        await page.close()
      }
    } finally {
      await browser.close()
    }
  }
} finally {
  await server.close()
}
