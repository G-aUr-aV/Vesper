import assert from 'node:assert/strict'
import { identities, roster } from '../src/sim/moves.ts'
import { signalFrame, duration } from '../src/training.ts'
import { runStage } from './rehearsal.mjs'

await runStage(
  async ({ page, c, step, snap, resize }) => {
    const tap = (key) =>
      page
        .locator('[data-do="' + key + '"]:visible:not([inert] *)')
        .first()
        .tap()
    const attack = () => page.locator('#padX').tap()
    let xp = 0
    for (const [i, id] of identities.entries()) {
      await resize(...(i % 2 ? [393, 852] : [852, 393]))
      await tap(id)
      await page.locator('#stage[aria-busy]').waitFor({ state: 'hidden' })
      await tap('profile')
      await step(18)
      await snap('profile-' + id)
      await tap('lab')
      await step(1)
      assert.equal(await page.textContent('#route'), roster[id].special)
      if (!i) {
        // An early signature still hits. It should not earn any credit,
        // and the exercise should replay without a visit to the menus.
        await attack()
        await step(duration('X') + 8)
        assert.equal(await c(() => window.vesper.progress.career.xp), 0)
        assert.ok(await c(() => window.vesper.training.frame < 15))
      }
      const t = await c(() => window.vesper.training.frame)
      await step(signalFrame - t)
      assert.equal(await page.textContent('#bot'), 'Now!')
      await snap('signal-' + id)
      // Exercise early and late taps, including the very last gold frame.
      await step([1, 4, 9, 11, 15, 19][i])
      assert.equal(await page.textContent('#bot'), 'Now!')
      await attack()
      await step(38)
      assert.equal(await page.textContent('#route'), 'Connected', id)
      assert.equal(await page.textContent('#bot'), 'Cleared')
      xp += 15
      assert.equal(await c(() => window.vesper.progress.career.xp), xp)
      if (i % 2) {
        const horizontal = await c(() => {
          const { cam, pair } = window.vesper.stage
          return pair.map((actor) =>
            Math.abs(
              actor.figure.position.clone().setFromMatrixPosition(actor.bones.Head.matrixWorld).project(cam)
                .x,
            ),
          )
        })
        assert.ok(
          horizontal.every((x) => x < 0.96),
          id + ' fell out of frame ' + horizontal,
        )
      }
      await snap('clear-' + id)
      await tap('route')
      await step(1)
      assert.equal(await page.textContent('#route'), roster[id].routes[0][0])
      assert.ok(await page.locator('#partner').isEnabled())
      await tap('pause')
      await tap('home')
      await page.waitForFunction(() => !window.vesper.loading)
      console.log(id, 'touch signature passed', xp)
    }
  },
  {
    width: 852,
    height: 393,
    quality: 'balanced',
    touch: true,
    motion: false,
    api: process.argv.includes('gpu') ? 'gpu' : 'gl',
  },
)
