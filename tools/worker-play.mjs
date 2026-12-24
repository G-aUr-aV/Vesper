import { browserFor } from './headless.mjs'
import { webkit } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'

// No rehearsal hooks, clocks or game-state injection. Use two isolated
// browser profiles with the private Worker and locally provisioned D1.
export async function playWorker(url) {
  const browser = await browserFor('gl')
  let guest
  const pages = []
  const errors = []
  const syncs = [0, 0]
  const relayed = [0, 0]
  const games = [new Set(), new Set()]
  const reports = [[], []]
  const click = (page, id) =>
    page
      .locator('[data-do="' + id + '"]:visible:not([inert] *)')
      .first()
      .click({ timeout: 18000 })
  const wait = (page, sel, timeout = 25000) =>
    page.locator(sel).first().waitFor({ state: 'visible', timeout })
  mkdirSync('.temp', { recursive: true })
  try {
    if (process.argv.includes('webkit')) guest = await webkit.launch({ headless: true })
    for (let i = 0; i < 2; i++) {
      const page = await (i && guest ? guest : browser).newPage({
        viewport: i ? { width: 844, height: 390 } : { width: 865, height: 490 },
        isMobile: !!i,
        hasTouch: !!i,
        reducedMotion: 'reduce',
      })
      page.on('pageerror', (err) => errors.push(err.message))
      page.on('request', (req) => {
        if (!req.url().endsWith('/api/arena') || req.method() !== 'POST') return
        const msg = req.postDataJSON()
        if (msg.action === 'report') reports[i].push(msg.summary)
        if (msg.action !== 'sync' || !msg.connected) return
        games[i].add(msg.game)
        syncs[i]++
        if (msg.packet) relayed[i]++
      })
      page.on('response', (res) => {
        if (res.status() >= 400) errors.push([res.status(), new URL(res.url()).pathname])
      })
      pages.push(page)
      await page.goto(url + '?gl', { waitUntil: 'domcontentloaded' })
      await page.locator('#boot').waitFor({ state: 'hidden', timeout: 60000 })
      assert.equal(await page.evaluate(() => Object.hasOwn(window, 'vesper')), false)
      if (!i) {
        await click(page, 'arenas')
        await click(page, 'map-neon')
        await page.locator('#overlay').waitFor({ state: 'hidden' })
      }
      await click(page, i ? 'tara' : 'veyra')
      await page.locator('#stage[aria-busy]').waitFor({ state: 'hidden' })
      await click(page, 'online')
      await wait(page, '.rankCard')
      await page.screenshot({ path: '.temp/worker-lobby' + i + '.jpg', quality: 93 })
    }
    const [a, b] = pages
    await click(a, 'room')
    await wait(a, '#roomCode')
    const code = await a.textContent('#roomCode')
    assert.match(code, /^[A-Z2-9]{6}$/)
    await b.locator('#roomInput').fill(code)
    await b.locator('[data-do="join"]:visible').tap()
    await Promise.all(pages.map((p) => wait(p, '#match.online #sessionInfo')))
    for (const page of pages) {
      assert.equal(await page.textContent('#fighter0'), 'Veyra')
      assert.equal(await page.textContent('#fighter1'), 'Tara')
    }
    await a.keyboard.down('d')
    let swings = 0
    const end = Date.now() + 125000
    while (Date.now() < end && !(await a.locator('.panel.result').isVisible())) {
      await a.keyboard.press('i')
      await a.waitForTimeout(180)
      swings++
      if (swings === 9 || swings === 13) await b.locator('#padD').tap({ timeout: 6000 })
      if (swings === 19) {
        await Promise.all(
          pages.map((p, i) => p.screenshot({ path: '.temp/worker-play' + i + '.jpg', quality: 93 })),
        )
        for (const p of pages) {
          const route = await p.textContent('#sessionInfo')
          assert.match(route, guest ? /Direct|Relay|Syncing/ : /Direct|Syncing/)
          console.log('Transport', route)
        }
      }
    }
    await a.keyboard.up('d')
    await Promise.all(pages.map((p) => wait(p, '.panel.result', 8000)))
    const titles = await Promise.all(pages.map((p) => p.textContent('#panelTitle')))
    assert.deepEqual(titles, ['Victory', 'Defeat'])
    for (const p of pages) assert.match(await p.textContent('#overlay'), /Private room · Unrated/)
    await Promise.all(
      pages.map((p, i) => p.screenshot({ path: '.temp/worker-end' + i + '.jpg', quality: 93 })),
    )
    if (process.argv.includes('series')) {
      await click(a, 'pick-kaia')
      await b.locator('[data-do="pick-elara"]').tap()
      await click(a, 'next-arena')
      await b.waitForFunction(() =>
        document.querySelector('.seriesArena')?.textContent.includes('Cloudbreak'),
      )
      await b.locator('[data-do="rematch"]').tap()
      await wait(a, '.seriesStatus .locked')
      await a.screenshot({ path: '.temp/worker-series.jpg', quality: 94 })
      await click(a, 'rematch')
      await Promise.all(
        pages.map(async (p) => {
          await p.waitForFunction(
            () =>
              document.querySelector('#fighter0')?.textContent === 'Kaia' &&
              document.querySelector('#fighter1')?.textContent === 'Elara' &&
              document.querySelector('#overlay').hidden,
            undefined,
            { timeout: 24000 },
          )
        }),
      )
      await a.keyboard.down('d')
      const until = Date.now() + 100000
      while (Date.now() < until && !(await a.locator('.panel.result').isVisible())) {
        await a.keyboard.press('i')
        await a.waitForTimeout(180)
      }
      await a.keyboard.up('d')
      await Promise.all(pages.map((p) => wait(p, '.seriesScore')))
      assert.match(await a.textContent('.seriesScore'), /You 2/)
      assert.match(await b.textContent('.seriesScore'), /You 0/)
      for (const [i, p] of pages.entries()) {
        assert.deepEqual(Array.from(games[i]), [1, 2])
        assert.ok(reports[i].length >= 2 && reports[i].every((r) => r.ticks > 0 && r.fps > 0))
        await click(p, 'details')
        await wait(p, '.netBreakdown')
        await p.screenshot({ path: '.temp/worker-series-end' + i + '.jpg', quality: 94 })
      }
      console.log(
        'Two completed games. Guest picked Elara by touch, host picked Kaia and Cloudbreak. Score 2–0.',
      )
    }
    await click(a, 'online')
    await wait(a, '.rankCard')
    if (process.argv.includes('series')) {
      await b.waitForFunction(() =>
        document.querySelector('#overlay').textContent.includes('Your rival left'),
      )
      await click(a, 'recent')
      assert.equal(await a.locator('.netBreakdown').count(), 2)
    }
    assert.match(await a.textContent('.rankCard'), /0 ranked/)
    await click(a, 'back')
    await a.reload()
    await a.locator('#boot').waitFor({ state: 'hidden', timeout: 60000 })
    await a.waitForFunction(() => document.querySelector('#mapName')?.textContent === 'Koi Express')
    assert.deepEqual(errors, [])
    assert.ok(syncs.every((n) => n > 0))
    if (!guest) assert.deepEqual(relayed, [0, 0])
    console.log('Connected syncs', syncs, 'carrying gameplay inputs', relayed)
    console.log(
      guest ? 'Chromium vs WebKit private match passed' : 'Chromium private match passed',
      titles,
      swings,
      'key presses and two touch kicks. No rank change. Host stage persisted.',
    )
  } catch (err) {
    for (const [i, p] of pages.entries()) {
      console.log(
        'Browser',
        i,
        await p
          .locator('body')
          .innerText({ timeout: 1000 })
          .then((t) => t.slice(-410))
          .catch(() => 'unavailable'),
      )
      await p.screenshot({ path: '.temp/worker-failed' + i + '.jpg', quality: 92 }).catch(() => {})
    }
    console.log('Browser failures', errors.slice(0, 4))
    throw err
  } finally {
    await Promise.all([browser.close(), guest?.close()])
  }
}
