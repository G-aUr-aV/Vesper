import { runStage } from './rehearsal.mjs'
import { mkdirSync, writeFileSync, existsSync } from 'node:fs'

const reel = process.argv.includes('reel')
const frames = process.env.CHOSEN?.split(',').map(Number) || [
  9, 37, 55, 62, 67, 71, 73, 77, 83, 89, 97, 117, 126, 133, 136, 149, 202, 210, 214, 228, 270, 291, 388,
  423, 504, 584, 666, 672, 732, 798, 893, 958, 1020,
]
const folder = process.env.LOCATION || '.temp/takes'
const api = process.argv.includes('gpu') ? 'gpu' : 'gl'
const mobile = process.argv.includes('touch')
const width = Number(process.env.W || (mobile ? 852 : 910))
const end = Number(process.env.END || 1278)
const start = Number(process.env.START ?? -176)
const stride = Number(process.env.EVERY || 1)
const height = Number(process.env.H || (mobile ? 393 : Math.round((width * 9) / 16)))
mkdirSync(folder, { recursive: true })
const label = (t) => folder + '/f' + String(t + 176).padStart(4, '0') + '.jpg'
await runStage(
  async ({ page, c }) => {
    await page.waitForFunction(() => !window.vesper.loading)
    const arena = process.env.ARENA || 'panorama'
    await page.evaluate(async (id) => {
      if (!(await window.vesper.map(id))) throw Error('Could not load capture stage')
    }, arena)
    await page.evaluate(async (hero) => {
      const a = window.vesper
      const s = a.stage
      if (hero) {
        const { counterpart, isIdentity } = await import('/src/sim/moves.ts')
        if (!isIdentity(hero)) throw Error('Unknown fighter ' + hero)
        await a.select(hero, counterpart(hero))
      }
      window.showcase = { render: s.env.render, events: [], frame: -176, capture: new Map() }
      const take = window.showcase
      let seed = 1278
      Math.random = () => {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
        return seed / 4294967296
      }
      // Index audio events and animations by simulation frame, so a slow
      // software renderer cannot change the rhythm of the captured performance.
      a.sound.unlock = () => {}
      for (const k of ['sample', 'beep'])
        a.sound[k] = (...args) => {
          const sample = [take.frame, k, args, null]
          take.events.push(sample)
          return {
            stop: () => {
              sample[3] ??= take.frame
            },
          }
        }
      a.start('duel', true)
      if (a.session.limit !== 176) throw Error('Capture requires the full entrance')
      document.querySelector('#wipe').hidden = true
      window.film = (t) => {
        while (take.frame <= t) {
          const i = take.frame
          s.env.render = i === t ? take.render : () => {}
          a.tick(1 / 60)
          const running = document.getAnimations()
          for (const anim of running) {
            let began = take.capture.get(anim)
            if (began === undefined) {
              began = i
              anim.pause()
              take.capture.set(anim, i)
            }
            anim.currentTime = ((i - began) * 1000) / 60
          }
          take.frame++
        }
      }
    }, process.env.HERO)
    const list = reel
      ? Array.from({ length: 1 + Math.floor((end - start) / stride) }, (_, i) => start + i * stride)
      : frames
    const now = Date.now()
    for (const [i, t] of list.entries()) {
      const snapshot = !reel || !existsSync(label(t))
      if (snapshot || i % 40 === 0 || i === list.length - 1) {
        await page.evaluate(async (t) => {
          window.film(t)
          const { backend } = window.vesper.stage.gl
          await backend.device?.queue.onSubmittedWorkDone()
        }, t)
        if (snapshot)
          await page.screenshot({ path: label(t), type: 'jpeg', quality: reel ? 97 : 93, timeout: 15000 })
      }
      if (i % 40 === 0 || i === list.length - 1) {
        const trace = await c(() => {
          const a = window.vesper
          return {
            audio: window.showcase.events,
            intro: 176,
            score: a.session.players.map((p) => p.health),
            finished: a.session.phase,
          }
        })
        writeFileSync(folder + '/log.json', JSON.stringify(trace))
        console.log(
          i + 1,
          '/',
          list.length,
          trace.score,
          trace.finished,
          Math.round((Date.now() - now) / 1000) + 's',
        )
      }
    }
  },
  { api, width, height, quality: mobile ? 'balanced' : 'ultra', touch: mobile, density: mobile ? 3 : 1 },
)
