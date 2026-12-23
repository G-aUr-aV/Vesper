import assert from 'node:assert/strict'
import { runStage } from './rehearsal.mjs'
const mobile = process.argv.includes('touch')
const api = process.argv.includes('gpu') ? 'gpu' : 'gl'
await runStage(
  async ({ page, c, step, press, snap, resize }) => {
    const shot = (label) => snap((mobile ? 'Phone' : '') + label)
    const settle = async () => {
      await c(() => {
        window.vesper.stage.mood = 1
      })
      await step(1)
    }
    await settle()
    await shot('Title')
    await press('profile')
    await step(2)
    assert.equal(await page.isVisible('#front'), false)
    await shot('Kaia')
    await press('preview')
    await step(38)
    await shot('Redline')
    const box = await page.locator('#turntable').boundingBox()
    await page.mouse.move(box.x + box.width * 0.27, box.y + box.height * 0.38)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.46, box.y + box.height * 0.38, { steps: 4 })
    await page.mouse.up()
    await step(12)
    assert.ok(await c(() => window.vesper.stage.view.angle > 1))
    await press('swap')
    await step(2)
    await page.waitForTimeout(280)
    await shot('Elara')
    assert.equal(await page.locator('#panelTitle').textContent(), 'Elara')
    await press('preview')
    await step(45)
    assert.ok(await c(() => window.vesper.stage.fx.sparks.mesh.visible))
    await shot('Moonfall')
    if (mobile) {
      await resize(852, 393)
      await step(93)
      await shot('Wide')
    }
    await page.keyboard.press('Escape')
    await settle()
    assert.ok(await c(() => !window.vesper.stage.view))
    await shot('Second')
    await press('profile')
    await press('lab')
    await step(1)
    assert.equal(await c(() => window.vesper.session.players[0].id), 'elara')
    assert.ok(await c(() => !window.vesper.stage.view))
    await shot('Practice')
    await page.keyboard.press('l')
    await step(4)
    assert.equal(await page.textContent('#special0'), 'Moonfall')
    await step(79)
    assert.match(await page.textContent('#special0'), mobile ? /Arts/ : / · L/)
    console.log('Fighter view, rotation, Moonfall, practice and refill OK')
  },
  {
    width: mobile ? 390 : 1366,
    height: mobile ? 844 : 768,
    touch: mobile,
    density: mobile ? 3 : 1,
    quality: mobile ? 'balanced' : 'ultra',
    api,
  },
)
