import { runStage } from './rehearsal.mjs'
import assert from 'node:assert/strict'

await runStage(
  async ({ page, step, c, snap, resize }) => {
    const hit = (sel) =>
      page
        .locator(sel + ':visible')
        .first()
        .tap()
    const pos = async (selector, id, sx = 0.5, sy = 0.5) => {
      const b = await page.locator(selector).boundingBox()
      return { id, x: b.x + b.width * sx, y: b.y + b.height * sy, radiusX: 3, radiusY: 3 }
    }
    const chrome = await page.context().newCDPSession(page)
    const send = (type, ...touchPoints) => chrome.send('Input.dispatchTouchEvent', { type, touchPoints })
    const action = () => c(() => window.vesper.session.players[0].action)
    await hit('[data-do=lab]')
    await step()
    assert.equal(await page.locator('[data-game=jump]').count(), 0)
    const stick = await pos('#stick', 1, 0.5, 0.87)
    const guard = await pos('#padguard', 2)
    await send('touchStart', stick)
    await send('touchStart', stick, guard)
    await step(5)
    assert.equal(await action(), 'guard')
    assert.equal(await c(() => window.vesper.session.players[0].guardLow), true)
    await send('touchMove', { ...stick, y: stick.y - 84 }, guard)
    await step(6)
    assert.equal(await c(() => window.vesper.session.players[0].guardLow), false)
    await send('touchEnd')
    await step()
    assert.equal(await action(), 'ready')
    const si = await pos('#stick', 1, 0.5, 0.115)
    await send('touchStart', si)
    await send('touchStart', si, await pos('#paddash', 2))
    await step(7)
    assert.equal(await action(), 'step')
    await send('touchEnd')
    await step(14)
    assert.ok(await c(() => window.vesper.session.players[0].z < -0.44))
    await hit('[data-do=reset]')
    for (const command of ['A', 'A', 'B']) {
      await hit('#pad' + command)
      await step(12)
    }
    await step(33)
    assert.equal(await c(() => window.vesper.session.best), 3)
    assert.equal(await page.textContent('#route'), 'Connected')
    await snap('touch-combo')
    await hit('[data-do=reset]')
    await hit('[data-do=route]')
    assert.equal(await page.textContent('#route'), 'Tiger knee')
    assert.deepEqual(await page.locator('#chain kbd').allTextContents(), ['↑', 'Kick'])
    // Roll from walking to a diagonal leap; the other thumb can now stay on Kick.
    const ahead = await pos('#stick', 1, 0.878, 0.5)
    await send('touchStart', ahead)
    const diagonal = await pos('#stick', 1, 0.8, 0.2)
    await send('touchMove', diagonal)
    await step(4)
    assert.equal(await action(), 'jump')
    assert.equal(await page.locator('#chain .done').count(), 1)
    assert.ok(await c(() => window.vesper.session.players[0].airForward > 2))
    await send('touchStart', diagonal, await pos('#padD', 2))
    await step(10)
    assert.equal(await action(), 'meteor')
    assert.ok(await c(() => window.vesper.session.players[0].height > 0.58))
    assert.equal(await c(() => window.vesper.session.log[0]?.move), 'meteor')
    assert.equal(await page.textContent('#route'), 'Connected')
    await snap('touch-jump')
    await send('touchEnd')
    await step(33)
    assert.equal(await action(), 'ready')
    await hit('[data-do=reset]')
    await hit('[data-do=route]')
    assert.equal(await page.textContent('#route'), 'Air juggle')
    await send('touchStart', ahead)
    await send('touchStart', ahead, await pos('#padB', 2))
    await step(15)
    await send('touchEnd')
    assert.ok(await c(() => window.vesper.session.players[1].action === 'tumble'))
    assert.equal(await page.locator('#chain .done').count(), 2)
    await hit('#padA')
    await step(16)
    assert.equal(await page.textContent('#route'), 'Connected')
    assert.ok(await c(() => window.vesper.session.best === 2))
    await snap('touch-juggle')
    await hit('[data-do=reset]')
    // Holding up through landing cannot cause repeated jumps or lateral drift.
    await send('touchStart', si)
    await step(5)
    assert.equal(await action(), 'jump')
    assert.equal(await c(() => window.vesper.session.players[0].airSide), 0)
    await step(47)
    assert.equal(await action(), 'ready')
    await send('touchMove', await pos('#stick', 1, 0.5, 0.38))
    await send('touchMove', si)
    await step(3)
    assert.equal(await action(), 'ready')
    await send('touchMove', await pos('#stick', 1))
    await send('touchMove', si)
    await step(4)
    assert.equal(await action(), 'jump')
    await send('touchStart', si, await pos('#padC', 2))
    await send('touchEnd')
    await step(14)
    assert.equal(await action(), 'meteor')
    assert.ok(
      await c(
        () =>
          window.vesper.session.log.length === 1 && window.vesper.session.players[0].buffer.length === 0,
      ),
    )
    assert.equal(await page.locator('#touch button.pressed').count(), 0)
    await hit('[data-do=reset]')
    for (const [key, name] of [
      ['A', 'clinch'],
      ['B', 'parry'],
      ['dash', 'roll'],
      ['X', 'ultimate'],
    ]) {
      await hit('[data-do=reset]')
      await send('touchStart', guard)
      await step(2)
      await send('touchStart', guard, await pos('#pad' + key, 3))
      await send('touchEnd')
      await step(name === 'ultimate' ? 25 : 2)
      if (name === 'ultimate') {
        assert.equal(await c(() => window.vesper.session.sequence?.kind), 'ultimate')
        await snap('touch-finisher')
      } else assert.equal(await action(), name)
    }
    for (const key of ['A', 'B']) {
      await hit('[data-do=reset]')
      await send('touchStart', guard)
      await step(2)
      await send('touchMove', await pos('#padA', 2))
      if (key === 'B') await send('touchMove', await pos('#padB', 2))
      assert.equal(await page.locator('#touch .targeted').getAttribute('id'), 'pad' + key)
      await send('touchEnd')
      await step(2)
      assert.equal(await action(), key === 'A' ? 'clinch' : 'parry')
      assert.equal(await page.locator('#touch .targeted').count(), 0)
    }
    await hit('[data-do=reset]')
    await send('touchStart', guard)
    await send('touchMove', await pos('#padA', 2))
    await send('touchCancel')
    await step(2)
    assert.equal(await action(), 'ready')
    await hit('[data-do=bot]')
    await step()
    await hit('#padA')
    await step(19)
    assert.equal(await c(() => window.vesper.session.log[0]?.blocked), true)
    await resize(390, 844)
    await snap('touch-portrait')
    await page.locator('[data-do=pause]').tap()
    await hit('[data-do=home]')
    await step(7)
    await snap('touch-home')
    await hit('[data-do=elara]')
    await hit('[data-do=versus]')
    await step(5)
    assert.equal(await c(() => window.vesper.session.phase), 'intro')
    await send('touchStart', await pos('#stick', 1, 0.5, 0.08))
    await send('touchEnd')
    await step(4)
    assert.equal(await action(), 'jump')
    assert.equal(await c(() => window.vesper.session.phase), 'fight')
    assert.ok(await page.locator('#callout').isHidden())
    await hit('#padD')
    await step(12)
    assert.equal(await action(), 'scissor')
    await snap('touch-starfall')
    await hit('[data-do=pause]')
    await hit('[data-do=home]')
    console.log(
      'Multitouch guard, high/low switch, lateral dash, jumping knee, launcher + air juggle, three-hit Ignition, training reset, CPU guard rotate, intro skip, Elara Starfall OK',
    )
  },
  {
    width: 840,
    height: 393,
    density: Number(process.env.DPR || 1),
    quality: 'balanced',
    api: process.argv.includes('gl') ? 'gl' : 'gpu',
    touch: true,
    motion: false,
  },
)
