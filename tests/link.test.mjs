import test from 'node:test'
import assert from 'node:assert/strict'
import { Link } from '../src/net/client.ts'
import { Rollback } from '../src/net/rollback.ts'
import { idle } from '../src/sim/fight.ts'

function browser(t) {
  const saved = new Map()
  const storage = {
    getItem: (key) => saved.get(key) ?? null,
    setItem: (key, value) => saved.set(key, value),
  }
  for (const [key, value] of Object.entries({
    RTCPeerConnection: class {},
    sessionStorage: storage,
    localStorage: storage,
  })) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { value, configurable: true })
    t.after(() => {
      if (original) Object.defineProperty(globalThis, key, original)
      else delete globalThis[key]
    })
  }
  return () => {
    const link = new Link({ update() {} })
    link.status = 'idle'
    link.timer = () => {}
    return link
  }
}

test('only private requests default to Direct and a tab remembers each opt-out independently', async (t) => {
  const link = browser(t)
  async function request(action, expected) {
    const client = link()
    client.api = async (msg) => {
      assert.equal(msg.direct, expected)
      return {}
    }
    await client.find(action, {})
    assert.equal(client.status, 'searching', client.error)
  }
  await request('create', true)
  await request('join', true)
  await request('queue', false)
  link().switchTransport()
  await request('create', false)
  await request('queue', false)
  link().switchTransport(true)
  await request('queue', true)
  await request('join', false)
  delete globalThis.RTCPeerConnection
  await request('queue', false)
  await request('create', false)
})

test('Direct catches up after a late start and only widens the input buffer for sustained latency', (t) => {
  const link = browser(t)()
  const channel = { readyState: 'open' }
  link.hook(channel)
  const match = (link.match = new Rollback('zuri', 0))
  match.receive({ start: 0, inputs: Array(13).fill(0), ack: 0 })
  for (let i = 0; i < 12; i++) {
    const extra = link.catchUp
    assert.ok(extra >= 0 && extra <= 2)
    for (let j = 0; j < extra + 1; j++) match.advance(idle)
    if (match.head >= 11) break
  }
  assert.equal(link.catchUp, 0)
  const sample = (ms) => channel.onmessage({ data: JSON.stringify({ echo: performance.now() - ms }) })
  sample(74)
  sample(2)
  sample(65)
  sample(68)
  assert.equal(match.delay, 1)
  sample(70)
  assert.equal(match.delay, 2)
  channel.onclose()
  assert.equal(match.delay, 5)
  assert.equal(link.direct, false)
  assert.equal(link.catchUp, 0)
})

test('a long first paint preserves Direct while sustained peer silence mid-round triggers Relay', (t) => {
  const link = browser(t)()
  let now = 10
  t.mock.method(performance, 'now', () => now)
  const channel = { readyState: 'open', bufferedAmount: 0, send() {} }
  link.hook(channel)
  const m = (link.match = new Rollback('veyra', 0))
  link.played = true
  link.status = 'playing'
  const feed = () =>
    channel.onmessage({
      data: JSON.stringify({ start: m.received, inputs: [0], ack: m.head }),
    })
  feed()
  link.tick(idle)
  now += 2200
  for (let i = 0; i < 15; i++) link.tick(idle)
  assert.equal(m.waiting, true)
  assert.ok(link.direct)
  for (let i = 0; i < 80; i++) {
    now += 17
    feed()
    link.tick(idle)
  }
  assert.ok(link.direct)
  now += 2400
  link.tick(idle)
  assert.ok(link.direct)
  for (let i = 0; i < 80; i++) {
    now += 17
    link.tick(idle)
  }
  assert.equal(link.direct, false)
  assert.equal(m.delay, 5)
})
