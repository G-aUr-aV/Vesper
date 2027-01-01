import { identities } from '../src/sim/moves.ts'
import { runStage } from './rehearsal.mjs'
import { drills, demonstrate, duration } from '../src/training.ts'
import assert from 'node:assert/strict'
const binding = { A: 'j', B: 'k', C: 'u', D: 'i', X: 'l' }
await runStage(
  async ({ page, c, step, press }) => {
    // Exercise the actual HUD and controls. Rendering has its own checks.
    await c(() => {
      window.vesper.stage.env.render = () => {}
    })
    let earned = 0
    for (const hero of identities) {
      await press(hero)
      await page.locator('#stage[aria-busy]').waitFor({ state: 'hidden' })
      await press('lab')
      await step(1)
      for (const [which, [name, route]] of drills(hero).entries()) {
        await press('dojo')
        await press('drill-' + which)
        await press('watch')
        await step(2 * duration(route) + 4)
        const state = () =>
          c(() => {
            const g = window.vesper
            return [g.training.demo, g.progress.career.xp, g.controls.live, g.hud.lesson.route]
          })
        assert.deepEqual(await state(), ['', earned, true, route], 'demonstration ' + name)
        let previous = 0
        // Re-enter every command through the keyboard bindings with precisely
        // the same pauses as the slow motion sample. No simulation edits.
        for (let t = 0; t < duration(route); t++) {
          const input = demonstrate(route, t)
          if (!input.jump && !input.dash && !input.buttons.length) continue
          await step(t - previous)
          if (input.x) await page.keyboard.down('d')
          if (input.block) await page.keyboard.down('Space')
          if (input.jump) await page.keyboard.press('e')
          if (input.dash) await page.keyboard.press('Shift')
          for (const button of input.buttons) await page.keyboard.press(binding[button])
          if (input.block) await page.keyboard.up('Space')
          if (input.x) await page.keyboard.up('d')
          previous = t
        }
        await step(duration(route) - previous)
        earned += 15
        const meta = await c(() => [
          window.vesper.progress.career.drills.at(-1),
          window.vesper.hud.lesson.count,
        ])
        assert.deepEqual(await state(), ['', earned, true, route], name + ' ' + meta)
        assert.equal(meta[0], hero + ':' + route)
        await press('reset')
      }
      await press('dojo')
      assert.equal(await page.textContent('.trophyHead b'), '14/14')
      await press('back')
      await press('pause')
      await press('home')
      await page.waitForFunction(() => !window.vesper.loading)
      console.log(hero, 'all samples and player challenges cleared', earned, 'XP')
    }
    await page.reload()
    await page.waitForFunction(() => !!window.vesper && !window.vesper.loading)
    assert.equal(await c(() => window.vesper.progress.career.drills.length), 14 * identities.length)
    assert.equal(await c(() => window.vesper.progress.career.xp), earned)
  },
  { width: 780, height: 430, motion: false, quality: 'speed' },
)
