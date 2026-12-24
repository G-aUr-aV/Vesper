import { runStage } from './rehearsal.mjs'
import assert from 'node:assert/strict'

const sizes = [
  [320, 568],
  [360, 640],
  [390, 844],
  [412, 915],
  [375, 667],
  [430, 932],
  [500, 760],
  [550, 770],
  [560, 760],
  [768, 1024],
  [820, 1180],
  [720, 754],
  [768, 768],
  [1366, 1024],
  [568, 320],
  [590, 315],
  [640, 360],
  [667, 375],
  [740, 360],
  [844, 390],
  [915, 412],
  [932, 430],
  [900, 768],
  [1180, 820],
  [1024, 768],
  [1280, 720],
  [1440, 900],
  [1920, 1080],
  [2560, 1080],
]
await runStage(
  async ({ page, c, press, step }) => {
    await c(() => {
      window.vesper.stage.env.render = () => {}
    })
    const verify = async (selectors) => {
      const errors = []
      for (const [width, height] of sizes) {
        await page.setViewportSize({ width, height })
        const issues = await page.evaluate((selectors) => {
          const messages = []
          const boxes = selectors.map((s) => [s, document.querySelector(s).getBoundingClientRect()])
          for (const [i, [name, r]] of boxes.entries()) {
            if (
              r.width < 1 ||
              r.height < 1 ||
              r.top < -0.6 ||
              r.left < -0.6 ||
              r.bottom > innerHeight + 1 ||
              r.right > innerWidth + 1
            )
              messages.push([
                name,
                'bounds',
                Math.round(r.left),
                Math.round(r.top),
                Math.round(r.right),
                Math.round(r.bottom),
              ])
            for (const [n, q] of boxes.slice(i + 1)) {
              const x = Math.min(r.right, q.right) - Math.max(r.left, q.left),
                y = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top)
              if (x > 3 && y > 3) messages.push([name, n, Math.round(x), Math.round(y)])
            }
          }
          return messages
        }, selectors)
        if (issues.length) errors.push([width, height, ...issues])
      }
      console.log(selectors[0], sizes.length, 'sizes', JSON.stringify(errors))
      return errors
    }
    const home = await verify(['.brand', '.selection', '.manual', '.heroPick', '.utilities'])
    await c(async () => window.vesper.select('rumi', 'veyra'))
    const portraits = await verify([
      '.heroName',
      '.rivalPick',
      '.roster',
      '.selection',
      '.manual',
      '.utilities',
    ])
    await press('rivals')
    const rivals = await verify(
      Array.from({ length: 6 }, (_, i) => '.rivalGrid button:nth-child(' + (i + 1) + ')'),
    )
    await press('back')
    await c(async () => window.vesper.select('kaia', 'elara'))
    await press('profile')
    const view = await verify(['.viewer', '.orbitKeys', '.viewer~.sq'])
    await press('lab')
    await step(1)
    const zones = [
      '#stick',
      '#paddash',
      '#padX',
      '#padA',
      '#padB',
      '#padC',
      '#padD',
      '#padguard',
      '#trainer',
      '#labLink',
      '.actions',
    ]
    const trial = await verify(zones)
    assert.equal(await page.textContent('#route'), 'Redline')
    await press('route')
    const lab = await verify(zones)
    await press('route')
    const leap = await verify(zones)
    await press('route')
    const juggle = await verify(zones)
    for (let i = 0; i < 3; i++) await press('route')
    await press('bot')
    assert.equal(await page.locator('#chain kbd').count(), 4)
    const overdrive = await verify(zones)
    await press('route')
    const five = await verify(zones)
    await press('route')
    assert.equal(await page.locator('#chain kbd').count(), 6)
    const six = await verify(zones)
    await press('dojo')
    await press('trace')
    await press('retry-drill')
    for (const key of ['k', 'j', 'i', 'k']) {
      await page.keyboard.press(key)
      await step()
    }
    const history = await verify([...zones, '#history'])
    assert.deepEqual(
      [
        ...home,
        ...portraits,
        ...rivals,
        ...view,
        ...trial,
        ...lab,
        ...leap,
        ...juggle,
        ...overdrive,
        ...five,
        ...six,
        ...history,
      ],
      [],
    )
  },
  { width: 844, height: 390, quality: 'speed', touch: true, motion: false },
)
