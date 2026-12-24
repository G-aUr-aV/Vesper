import test from 'node:test'
import assert from 'node:assert/strict'
import { Link } from '../src/net/client.ts'
import { Rollback } from '../src/net/rollback.ts'
import { pack, probe } from '../src/net/channel.ts'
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
  const sample = (ms) => {
    const sent = performance.now() - ms
    link.echoes.add(sent)
    channel.onmessage({ data: probe(sent, true) })
  }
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
      data: pack({ start: m.received, inputs: [0], ack: m.head }, m.received, 1),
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

test('private Direct checks in at 20s, carries no input packet and can outlive a lobby outage', async (t) => {
  const link = browser(t)()
  let time = 1000
  t.mock.method(performance, 'now', () => time)
  link.room = {
    ranked: false,
    status: 'ready',
    code: '234567',
    game: 1,
    direct: true,
    hero: 'rumi',
    rival: 'tara',
  }
  link.preferDirect = link.loaded = link.played = true
  link.status = 'playing'
  link.match = new Rollback('rumi', 0)
  link.started = link.lastApi = time
  link.hook({ readyState: 'open', send() {}, bufferedAmount: 0 })
  assert.equal(link.interval(), 20000)
  link.room.ranked = true
  assert.equal(link.interval(), 5000)
  link.room.ranked = false
  const checks = []
  link.api = async (msg) => {
    checks.push(msg)
    throw Error('lobby down')
  }
  for (let i = 0; i < 8; i++) {
    time += 20000
    link.lastRx = time
    await link.sync()
    assert.equal(link.status, 'playing')
  }
  assert.equal(checks.length, 8)
  assert.ok(checks.every((msg) => msg.action === 'sync' && !msg.packet && !msg.tape && !msg.summary))
  assert.equal(link.diagnostics.apiFailures, 8)
  link.api = async () => link.room
  await link.sync()
  assert.equal(link.failures, 0)
  assert.equal(link.direct, true)
})

test('an in-flight heartbeat cannot block ticks or swallow a fallback request', async (t) => {
  const link = browser(t)()
  link.room = { ranked: false, status: 'ready', game: 1, code: '234567', direct: true }
  link.played = link.loaded = link.preferDirect = true
  link.status = 'playing'
  link.match = new Rollback('elara', 0)
  link.started = 1
  const ch = { readyState: 'open', bufferedAmount: 0, send() {} }
  link.hook(ch)
  const calls = []
  link.timer = (ms) => {
    if (link.busy) link.urgent = true
    else calls.push(ms)
  }
  let release
  link.api = () => new Promise((resolve) => (release = resolve))
  const heartbeat = link.sync()
  assert.ok(link.busy)
  for (let k = 0; k < 10; k++) assert.ok(link.tick(idle))
  ch.onclose()
  assert.equal(link.match.delay, 5)
  release(link.room)
  await heartbeat
  assert.deepEqual(calls, [0])
  assert.equal(link.direct, false)
})

test('a player left behind after one-way loss catches up on confirmed Relay input', (t) => {
  const link = browser(t)()
  link.relay = true
  link.match = new Rollback('kaia', 0, true)
  link.match.receive({ start: 0, inputs: Array(22).fill(0), ack: 0 })
  for (let frame = 0; frame < 6; frame++) {
    const count = link.catchUp
    assert.ok(count > 0 && count <= 2)
    for (let i = 0; i <= count; i++) link.match.advance(idle)
  }
  assert.equal(link.catchUp, 0)
  assert.ok(link.match.head <= link.match.received)
})

test('switching transports preempts a hung Direct presence request without counting a network failure', async (t) => {
  const link = browser(t)()
  const previous = Object.getOwnPropertyDescriptor(globalThis, 'window')
  const timers = []
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      clearTimeout() {},
      setTimeout(fn, ms) {
        timers.push(ms)
        return 1
      },
    },
  })
  t.after(() => {
    if (previous) Object.defineProperty(globalThis, 'window', previous)
    else delete globalThis.window
  })
  delete link.timer
  link.room = { ranked: false, status: 'ready', game: 1, code: '234567', direct: true }
  link.played = link.loaded = link.preferDirect = true
  link.status = 'playing'
  link.match = new Rollback('elara', 0)
  link.started = 1
  const ch = { readyState: 'open', bufferedAmount: 0, send() {} }
  link.hook(ch)
  link.api = () =>
    new Promise((_, reject) =>
      link.heartbeat.signal.addEventListener('abort', () => reject(Error('cancelled'))),
    )
  const heartbeat = link.sync()
  ch.onclose()
  await heartbeat
  assert.equal(link.failures, 0)
  assert.deepEqual(timers, [0])
  assert.equal(link.relay, true)
})
