// Timing by workload. Toggle layers on a fixed recording to isolate bottlenecks.
// Dev-only harness; never injected into the production build or the device test.
import { runStage } from './rehearsal.mjs'
import { writeFileSync } from 'node:fs'

const modes = (process.env.MODES || 'full,no-impacts,clean,full').split(',')
const stats = []
await runStage(
  async ({ page, c }) => {
    await c(() => {
      const a = window.vesper,
        st = a.stage
      const base = st.env.render,
        update = st.fx.update.bind(st.fx)
      st.env.render = (gl, cam) => {
        if (window.parts !== 'idle') base(gl, cam)
      }
      st.fx.update = (...args) => {
        if (window.parts === 'no-impacts') st.fx.reset()
        else update(...args)
      }
      a.controls.live = false
    })
    for (const mode of modes) {
      const list = await page.evaluate(async (mode) => {
        const a = window.vesper,
          st = a.stage
        window.parts = mode
        const css = document.createElement('style')
        document.head.appendChild(css)
        if (mode === 'clean' || mode === 'bare') css.textContent = '#match{display:none!important}'
        if (mode === 'bars') css.textContent = '.combo,#notify{display:none!important}'
        if (mode === 'text') css.textContent = '.player,.clock{display:none!important}'
        const next = () => new Promise((r) => requestAnimationFrame(r))
        const data = []
        if (mode === 'silence' || mode === 'bare') a.sound.enabled = false
        a.start('duel', true)
        let last = await next()
        for (let i = 0; i < 3500 && a.session && a.session.phase !== 'finish'; i++) {
          const now = await next()
          const raw = (now - last) * 0.001
          const t = performance.now()
          const menu = a.session.phase !== 'fight'
          a.tick(Math.min(0.128, raw), raw)
          const main = performance.now() - t
          const info = st.gl.info.render
          if (!menu)
            data.push({
              tick: a.reelFrame,
              dt: now - last,
              main,
              latency: t - now,
              calls: info.drawCalls,
              triangles: info.triangles,
              freeze: a.session.freeze > 0,
            })
          last = now
        }
        a.home()
        a.sound.enabled = a.config.audio
        css.remove()
        return data
      }, mode)
      stats.push({ mode, list })
      const timing = (arr) => {
        const avg = (key) => arr.reduce((n, f) => n + f[key], 0) / arr.length
        return [
          arr.length,
          (1000 / avg('dt')).toFixed(1) + 'fps',
          +avg('main').toFixed(2) + 'ms',
          avg('calls').toFixed(1) + ' calls',
          arr.filter((v) => v.dt > 20).length + ' slow',
          arr.filter((v) => v.dt > 40).length + ' >40ms',
          arr.filter((v) => v.main > 8).length + ' main >8ms',
        ].join('  ')
      }
      console.log(mode, timing(list))
      for (const [sub, filter] of Object.entries({
        quiet: (f) => f.calls <= 5,
        action: (f) => f.calls > 5,
        impact: (f) => f.freeze,
      })) {
        const part = list.filter((f, i) => i > 1 && filter(list[i - 2]))
        if (part.length) console.log('  ' + sub, timing(part))
      }
      console.log(
        '  slowest',
        list
          .sort((a, b) => b.dt - a.dt)
          .slice(0, 7)
          .map((o) => o.tick + ':' + Math.round(o.dt))
          .join(' '),
      )
      writeFileSync('.temp/' + (process.env.NAME || 'timeline') + '.json', JSON.stringify(stats))
    }
  },
  {
    api: process.argv.includes('gpu') ? 'gpu' : 'gl',
    width: Number(process.env.W || 1040),
    height: Number(process.env.H || 585),
    quality: process.env.QUALITY || 'speed',
    touch: true,
  },
)
