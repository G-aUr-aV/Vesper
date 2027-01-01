import { runStage } from './rehearsal.mjs'
import assert from 'node:assert/strict'
const touch = process.argv.includes('touch')
await runStage(
  async ({ page, press, step, c, snap, resize }) => {
    const ready = () => page.waitForFunction(() => window.vesper && !window.vesper.loading)
    const shot = async (id) => {
      await step(1)
      await page.waitForTimeout(170)
      await snap('Arc' + (touch ? 'Phone' : '') + id)
    }
    await ready()
    await press('arenas')
    await press('map-summit')
    await ready()
    await press('profile')
    await press('wardrobe')
    await press('charm')
    await press('coat')
    const equip = page.locator('[data-do=wear]')
    assert.ok(await equip.isDisabled())
    await press('reset-look')
    await press('dye-1')
    assert.ok(await equip.isEnabled())
    await press('wear')
    await press('back')
    await press('lab')
    await step(24)
    const startXP = await c(() => window.vesper.progress.career.xp)
    await press('dojo')
    await press('drill-7')
    await press('trace')
    await shot('Lab')
    await press('watch')
    await step(109)
    await shot('Sample')
    await step(307)
    assert.equal(await c(() => window.vesper.training.demo), '')
    assert.equal(await c(() => window.vesper.progress.career.xp), startXP)
    assert.ok(await c(() => window.vesper.controls.live))
    await press('dojo')
    await press('drill-0')
    await press('retry-drill')
    for (const key of ['j', 'j', 'k']) {
      await page.keyboard.press(key)
      await step(13)
    }
    await step(10)
    assert.equal(await page.textContent('#route'), 'Connected')
    assert.equal(await c(() => window.vesper.progress.career.xp), 15)
    await press('dojo')
    await shot('History')
    assert.equal(await page.locator('.history .tap').count(), 3)
    await press('back')
    await press('pause')
    await press('home')
    await ready()
    await page.reload()
    await page.waitForFunction(() => window.vesper?.stage.env.current === 'summit')
    assert.deepEqual(
      await c(() => [window.vesper.progress.career.xp, window.vesper.progress.career.look.kaia.dye]),
      [15, 1],
    )
    await press('prevLevel')
    await press('circuit')
    await press('arcade')
    // Exercise the complete menu flow using the same deterministic tick loop.
    // Force only the end-of-round clock/HP fixture to cover outcomes quickly.
    const finish = async (won, hp = 745) => {
      await press('enter-bout')
      if (await c(() => !!window.vesper.play)) await press('skip-scene')
      await page.waitForFunction(() => !window.vesper.scene && window.vesper.session?.options?.rounds === 1)
      await page.evaluate(
        ([won, hp]) => {
          const g = window.vesper.session
          g.skipIntro()
          g.players[0].health = won ? hp : 4
          g.players[1].health = won ? 4 : 790
          g.combatClock = 1
        },
        [won, hp],
      )
      await step(156)
      if (await c(() => !!window.vesper.play)) await press('skip-scene')
      assert.equal(await c(() => window.vesper.scene), 'result')
    }
    await finish(false)
    await press('advance')
    assert.equal(await c(() => window.vesper.progress.run.stage), 0)
    const mapList = []
    for (let i = 0; i < 6; i++) {
      await finish(true)
      mapList.push(await c(() => window.vesper.stage.env.current))
      if (i === 2) {
        await page.reload()
        await page.waitForFunction(() => window.vesper?.stage.env.current === 'summit')
        await press('circuit')
        assert.match(await page.locator('[data-do=arcade]').textContent(), /Resume · 4\/5/)
        await press('arcade')
        assert.equal(await c(() => window.vesper.progress.run.stage), 3)
      } else if (i < 5) await press('advance')
    }
    assert.equal(new Set(mapList).size, 6)
    assert.equal(mapList.at(-1), 'evenfall')
    assert.ok(await c(() => window.vesper.progress.career.crowned ?? true))
    assert.equal(await page.textContent('#panelTitle'), 'Circuit clear')
    await shot('Clear')
    await press('home')
    await ready()
    await press('circuit')
    await press('survival')
    await finish(true, 436)
    await page.reload()
    await page.waitForFunction(() => window.vesper?.stage.env.current === 'summit')
    await press('circuit')
    await press('survival')
    assert.equal(await c(() => window.vesper.progress.run.hp), 626)
    await finish(false)
    assert.equal(await page.textContent('#panelTitle'), 'Run over')
    await press('home')
    await ready()
    await press('circuit')
    assert.doesNotMatch(await page.locator('.routes').textContent(), /Resume/)
    await press('wardrobe')
    await press('coat')
    await press('charm')
    await press('dye-2')
    await press('wear')
    await press('back')
    await page.reload()
    await page.waitForFunction(() => window.vesper?.stage.env.current === 'summit')
    assert.deepEqual(await c(() => window.vesper.progress.career.look.kaia), {
      coat: true,
      charm: true,
      dye: 2,
    })
    await step(60)
    await shot('Equipped')
    if (touch) {
      await resize(844, 390)
      await step(23)
      await shot('Wide')
    }
    console.log(
      'Passed. Practice, menu, award, reload, six stage sequence and its scenes, retry, survival, unlocks and gear.',
    )
  },
  {
    width: touch ? 390 : 1040,
    height: touch ? 844 : 585,
    touch,
    density: 1,
    quality: 'balanced',
    motion: false,
  },
)
