import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import path from 'node:path'
import fs from 'node:fs'
import { browserFor } from './headless.mjs'

const browser = await browserFor('gl')
const errors = [],
  events = []
try {
  fs.mkdirSync('.temp', { recursive: true })
  const page = await browser.newPage({ viewport: { width: 840, height: 493 } })
  const dest = path.resolve(process.env.VESPER_BUILD || 'release/Vesper.html')
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 124))
  })
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 190)))
  await page.context().setOffline(true)
  await page.exposeFunction('roundCard', (s) => {
    events.push(s)
    console.log(s)
  })
  await page.goto(pathToFileURL(dest).href + '#webgl', { timeout: 40000 })
  await page.locator('#boot').waitFor({ state: 'hidden', timeout: 40000 })
  const act = async (id) =>
    page
      .locator('[data-do="' + id + '"]:visible')
      .first()
      .click({ timeout: 15000 })
  await page.evaluate(() => {
    new MutationObserver(() => window.roundCard(document.querySelector('#shout').textContent)).observe(
      document.querySelector('#shout'),
      { childList: true },
    )
  })
  await act('versus')
  await page.keyboard.press('Enter')
  await page.keyboard.down('KeyD')
  await page.waitForTimeout(860)
  await page.keyboard.up('KeyD')
  for (const key of ['j', 'k', 'i']) await page.keyboard.press(key)
  await page.locator('#match #hp0').waitFor({ state: 'visible' })
  await act('pause')
  await page.waitForTimeout(400)
  const clock = await page.textContent('#seconds')
  await page.waitForTimeout(900)
  assert.equal(await page.textContent('#seconds'), clock)
  await act('resume')
  await page.screenshot({ path: '.temp/live-duel.jpg', quality: 91, timeout: 16000 })
  await page.locator('.panel.result').waitFor({ state: 'visible', timeout: 340000 })
  await page.waitForTimeout(680)
  await page.screenshot({ path: '.temp/live-result.jpg', quality: 95, timeout: 16000 })
  console.log('Result:', await page.locator('.resultLine').textContent())
  assert.equal(await page.locator('.p1 .won').count(), 2)
  assert.ok(events.filter((e) => e === 'K.O.').length >= 2, events.join('/'))
  await act('again')
  await page.locator('#match').waitFor({ state: 'visible' })
  assert.equal(await page.locator('#round').textContent(), 'Round 1')
  assert.equal(await page.locator('.won').count(), 0)
  await page.keyboard.press('Escape')
  await act('home')
  assert.ok(await page.isVisible('#front'))
  assert.deepEqual(errors, [])
  console.log('File URL match to conclusion, pause clock, two KOs, result, rematch and return verified')
} finally {
  await browser.close()
}
