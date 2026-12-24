import assert from 'node:assert/strict'
import { identities, roster } from '../src/sim/moves.ts'

// No rehearsal globals. Exercise the real zipped client with WebAssembly
// disabled, including slow and out-of-order fighter downloads.
export async function castTest(browser, url) {
  const page = await browser.newPage({ viewport: { width: 1060, height: 632 } })
  const errors = [],
    requested = []
  const click = (id) => page.locator(`[data-do="${id}"]:visible:not([inert] *)`).first().click()
  const ready = () => page.locator('#stage[aria-busy="true"]').waitFor({ state: 'hidden' })
  const visible = (selector) => page.locator(selector).waitFor({ state: 'visible' })
  const match = async (p1, p2) => {
    await visible('#match')
    for (const [i, hero] of [p1, p2].entries()) {
      assert.equal(await page.textContent('#fighter' + i), roster[hero].name)
      assert.equal(await page.getAttribute('#p' + i, 'data-mirror'), String(p1 === p2))
    }
  }
  const boot = async () => {
    await page.locator('#boot').waitFor({ state: 'hidden', timeout: 45000 })
    assert.equal(await page.evaluate(() => typeof WebAssembly), 'undefined')
    assert.equal(await page.evaluate(() => !!window.vesper), false)
    assert.equal(await page.locator('.fighter').count(), identities.length)
  }
  const models = () => requested.filter((f) => f.endsWith('.glb')).sort()
  const voices = () => requested.filter((f) => /-(intro|ult|attack|hurt|win)\.mp3$/.test(f))
  page.setDefaultTimeout(16000)
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200))
  })
  page.on('request', (r) => {
    if (r.url().startsWith(url)) requested.push(new URL(r.url()).pathname.split('/').at(-1))
  })
  await page.addInitScript(() => {
    Object.defineProperty(window, 'WebAssembly', { value: undefined })
    if (!localStorage.getItem('vesper.1'))
      localStorage.setItem('vesper.1', JSON.stringify({ motion: false }))
  })
  const slow = Promise.withResolvers(),
    late = Promise.withResolvers()
  try {
    // Keep interception enabled until both queued requests have completed.
    await page.route('**/art/*.glb*', async (route) => {
      const file = new URL(route.request().url()).pathname
      if (file.endsWith('/zuri.glb')) await slow.promise
      if (file.endsWith('/rumi.glb')) await late.promise
      await route.continue()
    })
    await page.goto(url + '#webgl')
    await boot()
    assert.deepEqual(models(), ['elara.glb', 'kaia.glb'])
    assert.deepEqual(voices(), [])
    await click('profile')
    await visible('.fighterFile')
    await page.waitForFunction(
      () =>
        performance.getEntriesByType('resource').filter((r) => /-[a-z]+\.mp3/.test(r.name)).length >= 12,
    )
    assert.deepEqual(requested.filter((f) => f.endsWith('-art.mp3')).sort(), [
      'elara-art.mp3',
      'kaia-art.mp3',
    ])
    assert.equal(voices().length, 10)
    assert.ok(voices().every((f) => /^(kaia|elara)-/.test(f)))
    await click('back')
    await click('rumi')
    await click('zuri')
    await click('lab')
    assert.equal(await page.getAttribute('#stage', 'aria-busy'), 'true')
    assert.ok(await page.isHidden('#match'))
    slow.resolve()
    await match('zuri', 'elara')
    const complete = page.waitForResponse('**/art/rumi.glb*')
    late.resolve()
    await (await complete).finished()
    await click('pause')
    await click('home')
    assert.equal(await page.textContent('#heroName'), 'Zuri')
    for (const id of identities) {
      await click(id)
      await ready()
      assert.equal(await page.textContent('#discipline'), roster[id].school)
      await click('profile')
      assert.equal(await page.textContent('#panelTitle'), roster[id].name)
      assert.equal((await page.textContent('[data-do=preview]')).trim(), roster[id].special)
      await click('preview')
      await click('wardrobe')
      await click('coat')
      await click('charm')
      await click('dye-2')
      assert.equal(await page.getAttribute('[data-do="dye-2"]', 'aria-pressed'), 'true')
      await click('back')
      await click('back')
    }
    assert.deepEqual(models(), identities.map((id) => id + '.glb').sort())
    assert.equal(voices().length, identities.length * 5)
    assert.equal(requested.filter((f) => f.endsWith('-art.mp3')).length, identities.length)
    await click('rivals')
    await click('rival-tara')
    await click('lab')
    await match('tara', 'tara')
    await click('pause')
    await click('home')
    requested.length = 0
    await page.reload()
    await boot()
    assert.deepEqual(models(), ['tara.glb'])
    assert.equal(await page.textContent('#rivalName'), 'Tara')
    await click('duel')
    await click('rivals')
    await click('rival-rumi')
    await click('start-duel')
    await match('tara', 'rumi')
    assert.equal(await page.textContent('#side1'), 'P2')
    await click('pause')
    await click('guide')
    await click('key-second')
    assert.ok((await page.textContent('#overlay')).includes(roster.rumi.ultimate))
    await click('back')
    await click('home')
    await click('demo')
    await match('veyra', 'tara')
    await click('home')
    assert.equal(await page.textContent('#heroName'), 'Tara')
    assert.equal(await page.textContent('#rivalName'), 'Rumi')
    assert.deepEqual(errors, [])
    console.log(
      'Six fighters, streamed assets, JS fallback, delayed selection, outfits, mirror reload, local P2 guide and rival demo passed.',
    )
  } catch (e) {
    console.error(e.message, models(), errors)
    await page.screenshot({ path: '.temp/roster-failure.jpg' })
    throw e
  } finally {
    late.resolve()
    slow.resolve()
    await page.unrouteAll({ behavior: 'wait' })
    await page.close()
  }
}
