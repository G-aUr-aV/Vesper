import assert from 'node:assert/strict'
import { browserFor, serve } from './headless.mjs'

const ranked = process.argv.includes('ranked')
const manual = process.argv.includes('relay') && !ranked
const blocked = process.argv.includes('blocked')
const noRTC = process.argv.includes('no-rtc')
const relay = manual || ranked || blocked || noRTC
const outage = process.argv.includes('outage')
const silence = process.argv.includes('silence')
let missed = 0
const dropout = process.argv.includes('dropout')
const { url, server } = await serve()
const browser = await browserFor('gl')
const errors = []
const click = (p, id) =>
  p
    .locator('[data-do="' + id + '"]:visible')
    .first()
    .click({ timeout: 12000 })
const idle = async (p) =>
  p.waitForFunction(() => window.vesper?.connection?.status === 'idle', {}, { timeout: 11000 })
const picks = relay ? ['tara', 'veyra'] : dropout ? ['zuri', 'zuri'] : ['rumi', 'zuri']
const pair = await Promise.all(
  [0, 1].map(async (i) => {
    const p = await browser.newPage({ viewport: { width: 700, height: 399 } })
    p.on('pageerror', (e) => {
      errors.push(e.message)
      console.log('page error', e.message.slice(0, 200))
    })
    p.on('console', (m) => {
      if (m.type() === 'error') console.log('console', m.text().slice(0, 160))
    })
    await p.addInitScript(() =>
      localStorage.setItem('vesper.1', JSON.stringify({ motion: false, quality: 'speed', audio: false })),
    )
    if (i && noRTC)
      await p.addInitScript(() => {
        Object.defineProperty(window, 'RTCPeerConnection', { value: undefined })
      })
    if (i && blocked)
      await p.addInitScript(() => {
        window.RTCPeerConnection = class {
          constructor() {
            throw new Error('WebRTC disabled')
          }
        }
      })
    await p.goto(url + '?gl&rehearse', { waitUntil: 'domcontentloaded' })
    await p.waitForFunction(() => window.vesper)
    await click(p, picks[i])
    await p.locator('#stage[aria-busy]').waitFor({ state: 'hidden' })
    await click(p, 'online')
    await idle(p)
    if (!(i && noRTC)) {
      assert.match(await p.textContent('[data-do=transport]'), /Direct/)
      assert.match(await p.textContent('[data-do=ranked-transport]'), /Relay/)
    } else assert.equal(await p.locator('[data-do=transport]').count(), 0)
    if (manual && i) await click(p, 'transport')
    if (i === 0) await p.screenshot({ path: '.temp/lobby.jpg' })
    return p
  }),
)
const [a, b] = pair
try {
  await click(a, ranked ? 'queue' : 'room')
  await a.waitForFunction(() => window.vesper.connection.room?.status === 'open')
  if (!ranked) await b.locator('#roomInput').fill(await a.textContent('#roomCode'))
  await click(b, ranked ? 'queue' : 'join')
  await Promise.all(
    pair.map((p) => p.waitForFunction(() => window.vesper.connection?.played, {}, { timeout: 20000 })),
  )
  console.log(
    'Room joined',
    await Promise.all(
      pair.map((p) =>
        p.evaluate(() => {
          const g = window.vesper
          return [g.sound.localSide, g.connection.direct, g.connection.room.status, g.session.players[0].id]
        }),
      ),
    ),
  )
  for (const p of pair) {
    assert.equal(await p.evaluate(() => window.vesper.connection.direct), !relay)
    assert.equal(await p.evaluate(() => window.vesper.connection.match.delay), relay ? 5 : 1)
    if (!ranked && relay && p === a)
      assert.equal(await p.evaluate(() => window.vesper.connection.route), 'Relay fallback')
    assert.deepEqual(await p.evaluate(() => window.vesper.session.players.map((f) => f.id)), picks)
    assert.deepEqual(await p.evaluate(() => window.vesper.stage.pair.map((f) => f.id)), picks)
  }
  // Drive both real animation/simulation loops at 60 ticks. Keyboard presses
  // come through the game's own bindings. The second player joins and blocks.
  await Promise.all(
    pair.map(async (p, i) => {
      await p.evaluate((side) => {
        const g = window.vesper
        let last = performance.now(),
          step = 0
        window.onlineTick = setInterval(() => {
          const now = performance.now()
          const s = g.connection?.match
          if (!s || g.scene === 'netResult') return clearInterval(window.onlineTick)
          if (!side) {
            g.controls.down('KeyD')
            if (step++ % 6 === 0) {
              g.controls.down('KeyI')
              g.controls.release('KeyI')
            }
          } else if (s.head < 115) {
            g.controls.down('Space')
          } else g.controls.release('Space')
          g.tick(Math.min(0.067, (now - last) / 1000))
          last = now
        }, 32)
      }, i)
    }),
  )
  await b.waitForFunction(() => window.vesper.connection.match.head > 130)
  if (outage) {
    const requests = []
    await Promise.all(
      pair.map((p) =>
        p.route('**/api/arena', async (route) => {
          const msg = route.request().postDataJSON()
          if (msg.action === 'sync') {
            requests.push(msg)
            missed++
            return route.abort()
          }
          return route.continue()
        }),
      ),
    )
    await a.waitForTimeout(11200)
    await Promise.all(pair.map((p) => p.unroute('**/api/arena')))
    assert.ok(missed >= 8)
    assert.ok(requests.every((r) => !r.packet))
    for (const p of pair) {
      assert.ok(
        await p.evaluate(
          () => window.vesper.connection.direct && window.vesper.connection.match.head > 500,
        ),
      )
    }
    console.log('Direct play sustained through', missed, 'failed API check-ins')
  }
  if (dropout || silence) {
    await b.evaluate((silent) => {
      const channel = window.vesper.connection.channel
      if (silent) channel.send = () => {}
      else channel.close()
    }, silence)
    await Promise.all(
      pair.map((p) =>
        p.waitForFunction(
          () => window.vesper.connection.room.direct === false && !window.vesper.connection.direct,
        ),
      ),
    )
    for (const p of pair)
      assert.deepEqual(
        await p.evaluate(() => {
          const { match, route } = window.vesper.connection
          return [route, match.delay, match.window]
        }),
        ['Relay fallback', 5, 22],
      )
    console.log(
      'Both peers fell back to relay in place after',
      silence ? 'one-way data loss' : 'a data channel disconnect',
    )
  }
  await b.screenshot({ path: '.temp/online-' + (relay ? 'relay' : 'direct') + '.jpg' })
  await Promise.all(
    pair.map((p) => p.waitForFunction(() => window.vesper.scene === 'netResult', {}, { timeout: 96000 })),
  )
  const final = await Promise.all(
    pair.map((p) =>
      p.evaluate(() => {
        const link = window.vesper.connection
        return {
          title: document.querySelector('#panelTitle').textContent,
          done: link.match.done,
          rolls: link.match.rollbacks,
          frames: link.match.head,
          result: link.match.game.result,
          rating: link.room.change,
          log: JSON.stringify(link.match.game.log).length,
        }
      }),
    ),
  )
  console.log('Result', JSON.stringify(final))
  assert.equal(final[0].title, 'Victory')
  assert.equal(final[1].title, 'Defeat')
  assert.equal(final[0].frames, final[1].frames)
  assert.equal(final[0].log, final[1].log)
  assert.ok(final.every((r) => r.done && r.result === 0))
  assert.equal(final[0].rating, ranked ? 16 : 0)
  if (ranked) {
    await click(a, 'online')
    await idle(a)
    assert.equal(await a.evaluate(() => window.vesper.connection.listing.profile.rating), 1216)
  }
  assert.deepEqual(errors, [])
} catch (error) {
  for (const p of pair)
    console.log(
      await p
        .evaluate(() => {
          const g = window.vesper,
            link = g?.connection,
            s = link?.match
          return {
            scene: g.scene,
            message: link?.error,
            status: link?.status,
            head: s?.head,
            rx: s?.received,
            ack: s?.peerAck,
            room: link?.room?.status,
            mode: link?.direct,
            phase: s?.game.phase,
            hp: s?.game.players.map((p) => p.health),
          }
        })
        .catch(() => {}),
    )
  throw error
} finally {
  await browser.close()
  await server.close()
}
