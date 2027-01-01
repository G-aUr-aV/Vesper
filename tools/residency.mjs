// Cycle through the entire cast twice on a live renderer. Revisiting a
// texture released from GPU memory must reproduce the same visible pixels.
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { runStage } from './rehearsal.mjs'
import { identities, counterpart } from '../src/sim/moves.ts'
const api = process.argv.includes('gpu') ? 'gpu' : 'gl'
await runStage(
  async ({ page }) => {
    const screenshots = new Map()
    const counts = []
    const play = async (hero, rival) => {
      const count = await page.evaluate(
        async ([hero, rival]) => {
          const a = window.vesper
          const stage = a.stage
          if (a.session) a.home()
          await a.select(hero, rival)
          a.start('lab')
          stage.time = 0
          a.tick(1 / 60)
          await stage.gl.backend.device?.queue.onSubmittedWorkDone()
          return stage.gl.info.memory.textures
        },
        [hero, rival],
      )
      counts.push(count)
      // The scene is stopped in rehearsal. Capture only its canvas without HUD.
      const png = await page.screenshot({ style: '#game {visibility:hidden}' })
      const pixels = await sharp(png).removeAlpha().raw().toBuffer()
      const key = hero + '-' + rival
      if (!screenshots.has(key)) screenshots.set(key, pixels)
      else {
        const before = screenshots.get(key)
        let mismatch = 0
        for (let i = 0; i < pixels.length; i++) if (Math.abs(pixels[i] - before[i]) > 1) mismatch++
        assert.equal(mismatch, 0, 'Changed colors after returning to ' + key)
      }
    }
    for (let pass = 0; pass < 2; pass++) {
      for (const hero of identities) {
        await play(hero, counterpart(hero))
        await play(hero, hero)
      }
    }
    console.log('Textures per bout', counts.join(' '), 'including stage and effects')
    if (!process.argv.includes('measure'))
      assert.ok(
        Math.max(...counts) <= counts[0] + 2,
        'More than three resident fighters, each with two pictures',
      )
  },
  { api, width: 700, height: 394, quality: 'balanced', motion: false },
)
