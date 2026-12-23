import { runStage } from './rehearsal.mjs'
const mobile = process.argv.includes('touch')
const api = process.argv.includes('gpu') ? 'gpu' : 'gl'
const quality = process.argv.includes('speed') ? 'speed' : 'ultra'
const id = mobile ? 'mobile' : api + quality
const screens = mobile
  ? [
      [844, 390],
      [390, 844],
      [680, 430],
      [768, 1024],
    ]
  : [
      [1280, 720],
      [1076, 672],
    ]
await runStage(
  async ({ page, c, press, step, snap, resize, wait }) => {
    await c(() => (window.vesper.stage.mood = 1))
    await step(1)
    await snap(id + 'menu')
    await press('versus')
    await step(2)
    await snap(id + 'intro')
    await page.keyboard.press('Enter')
    await c(() => {
      const a = window.vesper
      a.session.elapsed = 75
      a.stage.roundToken = null
    })
    for (const [w, h] of screens) {
      await resize(w, h)
      await page.waitForTimeout(365)
      await snap(id + 'fight' + w)
    }
    await press('pause')
    await snap(id + 'pause')
    await press('guide')
    await snap(id + 'guide')
    await press('back')
    await press('settings')
    await snap(id + 'settings')
    await press('back')
    await press('home')
    await press('lab')
    await step(2)
    for (const [w, h] of screens) {
      await resize(w, h)
      await page.waitForTimeout(275)
      await snap(id + 'lab' + w)
    }
    console.log(
      await c(() => ({
        audio: window.vesper.sound.ctx.state,
        bank: Object.keys(window.vesper.sound.assets).length,
      })),
    )
  },
  { width: screens[0][0], height: screens[0][1], touch: mobile, api, quality },
)
