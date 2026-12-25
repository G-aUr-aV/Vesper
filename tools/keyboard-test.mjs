import { runStage } from './rehearsal.mjs'
import assert from 'node:assert/strict'
await runStage(
  async ({ page, c, step, press, snap }) => {
    const down = (key) => page.keyboard.down(key)
    const up = (key) => page.keyboard.up(key)
    const tap = (key) => page.keyboard.press(key)
    await press('duel')
    await press('start-duel')
    await step(1)
    await tap('Enter')
    await down('d')
    await down('ArrowLeft')
    await step(16)
    await up('d')
    await up('ArrowLeft')
    const distance = await c(() => window.vesper.session.distance)
    assert.ok(distance < 1.1 && distance > 0.84, 'distance ' + distance)
    await down('6')
    await tap('j')
    await step(11)
    const hit = await c(() => window.vesper.session.log[0])
    assert.equal(hit.blocked, true)
    // Keep P2's Guard down through sustained mixed pressure on the shared keyboard.
    await step(19)
    for (let i = 0; i < 16; i++) {
      await tap(i % 2 ? 'j' : 'k')
      await step(30)
    }
    const held = await c(() => window.vesper.session.log)
    assert.equal(held.length, 17)
    assert.ok(held.every((h) => h.blocked && !h.damage && h.defense !== 'shatter'))
    assert.ok(await page.locator('#guard1.warning').count())
    await up('6')
    await step(96)
    assert.equal(await page.locator('#guard1.warning').count(), 0)
    await tap('5')
    await step(18)
    assert.ok(await c(() => window.vesper.session.players[0].health < 1000))
    await snap('duel')
    await step(32)
    await tap('8')
    await step(5)
    await tap('5')
    await step(11)
    assert.equal(await c(() => window.vesper.session.players[1].action), 'scissor')
    assert.equal(await c(() => window.vesper.session.log.at(-1).move), 'scissor')
    await snap('duel-air')
    await step(35)
    await tap('e')
    await step(6)
    await tap('j')
    await step(7)
    assert.equal(await c(() => window.vesper.session.players[0].action), 'hammer')
    await tap('Escape')
    await press('guide')
    await press('key-second')
    assert.match(await page.textContent('.columns'), /Elara/)
    await tap('Escape')
    await press('settings')
    await press('motion')
    await press('quality')
    await press('metrics')
    await press('audio')
    await press('back')
    await press('resume')
    await step(1)
    assert.equal(await c(() => window.vesper.controls.held.size), 0)
    await page.evaluate(() => window.dispatchEvent(new Event('blur')))
    await page.locator('.panel.paused').waitFor()
    await press('home')
    await press('elara')
    await step(1)
    const store = await c(() => JSON.parse(localStorage.getItem('vesper.1')))
    assert.deepEqual(
      [store.audio, store.metrics, store.hero, store.motion, store.quality],
      [false, true, 'elara', false, 'ultra'],
    )
    await press('lab')
    await step()
    for (const [key, name] of [
      ['j', 'clinch'],
      ['k', 'parry'],
      ['Shift', 'roll'],
      ['l', 'ultimate'],
    ]) {
      await press('reset')
      await down('Space')
      await tap(key)
      await up('Space')
      await step(name === 'ultimate' ? 24 : 1)
      assert.equal(
        await c(() => window.vesper.session.sequence?.kind || window.vesper.session.players[0].action),
        name,
      )
    }
    console.log(
      'Guard chords, shared keyboard, cross-block, P2 kick, pause, guide, live graphics change, focus loss and preferences OK',
    )
  },
  { width: 970, height: 540, api: 'gl', quality: 'balanced' },
)
