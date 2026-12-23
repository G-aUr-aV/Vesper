// Controlled frame-budget comparison. These figures describe the local renderer only.
import { runStage } from './rehearsal.mjs'
const api = process.argv.includes('gpu') ? 'gpu' : 'gl'
await runStage(
  async ({ page, c, step, snap }) => {
    await c(() => {
      const app = window.vesper
      app.start('lab')
      app.manual = true
      document.querySelector('#wipe').hidden = true
      const s = app.stage
      const commit = s.env.render.bind(s.env)
      window.sceneMode = 'full'
      s.env.render = (gl, camera) => {
        const m = window.sceneMode
        const hidden = s.scene.children.filter((o) => {
          if (!o.visible || m === 'full') return false
          const actor = s.pair.some((p) => p.figure === o)
          return (
            (m === 'stage' && actor) ||
            (m === 'actors' && !actor) ||
            (m === 'raw' && !actor && o !== s.env.deck) ||
            m === 'empty' ||
            (m === 'no-deck' && o === s.env.deck)
          )
        })
        for (const o of hidden) o.visible = false
        if (m !== 'cpu') commit(gl, camera)
        for (const o of hidden) o.visible = true
      }
    })
    await step(4)
    const list = (process.env.MODES || 'full,actors,stage,no-deck,empty,cpu').split(',')
    for (const mode of list) {
      const r = await page.evaluate(
        async ([mode, n]) => {
          const a = window.vesper
          window.sceneMode = mode
          const { gl } = a.stage,
            b = gl.backend
          const next = () => new Promise((resolve) => requestAnimationFrame(resolve))
          const list = [],
            sim = []
          let last
          for (let i = 0; i < n + 6; i++) {
            const now = await next()
            const t = performance.now()
            a.tick(1 / 60)
            const dt = performance.now() - t
            if (i > 5) {
              list.push(now - last)
              sim.push(dt)
            }
            last = now
          }
          const avg = (a) => Math.round((a.reduce((s, n) => s + n) / a.length) * 10) / 10
          const frames = list.sort((a, b) => a - b)
          const mesh = gl.info.render
          return [
            mode,
            Math.round((1000 / avg(list)) * 10) / 10 + ' fps',
            avg(list) + ' ms',
            frames[Math.floor(n * 0.95)].toFixed(0) + ' p95',
            avg(sim) + ' main',
            mesh.drawCalls,
            mesh.triangles,
          ]
        },
        [mode, Number(process.env.TICKS || 40)],
      )
      console.log(r.join('  '))
      if (process.env.CAPTURE && mode === 'full') await snap(process.env.CAPTURE)
    }
  },
  { api, width: 1040, height: 585, touch: true, quality: process.env.QUALITY || 'speed' },
)
