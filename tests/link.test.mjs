import test from 'node:test'
import assert from 'node:assert/strict'
import { Link } from '../src/net/client.ts'
import { Rollback, verifyTape } from '../src/net/rollback.ts'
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

test('a recovered Direct stall buys limited prediction room, then returns to normal', (t) => {
  const link = browser(t)()
  let time = 50
  t.mock.method(performance, 'now', () => time)
  const channel = { readyState: 'open', bufferedAmount: 0, send() {} }
  link.hook(channel)
  const game = (link.match = new Rollback('kaia', 0))
  link.played = true
  link.status = 'playing'
  let seq = 0
  function step(deliver) {
    time += 1000 / 60
    if (deliver)
      channel.onmessage({
        data: pack({ start: game.received, inputs: Array(game.lag + 1).fill(0), ack: game.head }, seq++, 1),
      })
    link.tick(idle)
  }
  for (let i = 0; i < 130; i++) step(true)
  assert.equal(game.window, 12)
  for (let i = 0; i < 18; i++) step(false)
  assert.ok(game.waiting)
  step(true)
  assert.equal(game.window, 18)
  for (let i = 0; i < 17; i++) step(false)
  assert.ok(!game.waiting)
  for (let i = 0; i < 480; i++) step(true)
  assert.equal(game.window, 12)
  assert.equal(game.delay, 1)
  assert.ok(link.direct)
})

test('a 1.2 second input outage can recover on the open channel, sustained loss still fails over', (t) => {
  const link = browser(t)()
  let time = 10
  t.mock.method(performance, 'now', () => time)
  const channel = { readyState: 'open', bufferedAmount: 0, send() {} }
  link.hook(channel)
  const game = (link.match = new Rollback('kaia', 0))
  link.played = true
  link.status = 'playing'
  let seq = 0
  const feed = () =>
    channel.onmessage({
      data: pack({ start: game.received, inputs: Array(game.lag + 1).fill(0), ack: game.head }, seq++, 1),
    })
  const tick = () => {
    time += 1000 / 60
    link.tick(idle)
  }
  for (let i = 0; i < 150; i++) {
    feed()
    tick()
  }
  for (let i = 0; i < 72; i++) tick()
  assert.ok(link.direct)
  feed()
  tick()
  assert.ok(!game.waiting)
  for (let i = 0; i < 110; i++) tick()
  assert.ok(!link.direct)
  assert.equal(game.window, 22)
})

test('a queued Direct send is coalesced without dropping the attack', (t) => {
  const link = browser(t)()
  const sent = []
  const channel = {
    readyState: 'open',
    bufferedAmount: 500,
    send(data) {
      sent.push(data)
    },
  }
  link.hook(channel)
  link.match = new Rollback('kaia', 0)
  link.tick(() => ({ ...idle(), buttons: ['A'] }))
  assert.equal(sent.length, 0)
  channel.bufferedAmount = 0
  link.tick(idle)
  const data = new DataView(sent[0])
  assert.equal(data.getUint16(6), 0)
  assert.ok(data.getUint32(14) >> 17)
})

test('local lobby uses the hotspot relay cadence without changing the hosted interval', (t) => {
  const link = browser(t)()
  link.started = 10
  link.played = true
  link.relay = true
  link.room = { ranked: false }
  assert.equal(link.interval(), 74)
  link.localArena = true
  assert.equal(link.interval(), 20)
  link.room.ranked = true
  assert.equal(link.interval(), 74)
})

test('reports separate send backlog, delivery gap and transport time without addresses', async (t) => {
  const link = browser(t)()
  let time = 100
  t.mock.method(performance, 'now', () => time)
  const channel = { readyState: 'open', bufferedAmount: 0, send() {} }
  link.hook(channel)
  const rows = new Map([
    ['transport', { type: 'transport', selectedCandidatePairId: 'pair' }],
    ['pair', { localCandidateId: 'a', remoteCandidateId: 'b', currentRoundTripTime: 0.012 }],
    ['a', { candidateType: 'host', address: 'private-address' }],
    ['b', { candidateType: 'host' }],
  ])
  const pc = (link.pc = { getStats: async () => rows })
  link.match = new Rollback('kaia', 0)
  link.diagnostics.start(time, true, 1)
  await link.inspectPath(pc)
  link.tick(idle)
  time += 17
  channel.bufferedAmount = 300
  link.tick(idle)
  time += 17
  channel.bufferedAmount = 0
  link.tick(idle)
  link.diagnostics.frame(17, 1, 1, link.match)
  const s = link.diagnostics.summary(time, link.match)
  assert.deepEqual([s.maxSendGap, s.peakQueued, s.iceSamples, s.maxIceMs, s.path], [34, 300, 1, 12, 'host'])
  assert.equal(s.timeline[0].iceMs, 12)
  assert.ok(!JSON.stringify(s).includes('private-address'))
})

test('both clients and replay agree through repeated delivery gaps with real attack inputs', (t) => {
  const makeLink = browser(t)
  let now = 1
  t.mock.method(performance, 'now', () => now)
  // 10 ms round trips. Hold traffic in both directions for part of each
  // 1.5 s cycle, then deliver the batch in order. No packet loss.
  for (const gap of [0, 250, 400, 700]) {
    now = 1
    const channels = [],
      links = [],
      pending = []
    for (let i = 0; i < 2; i++) {
      const l = makeLink()
      l.timer = () => {}
      l.status = 'playing'
      l.played = true
      l.room = { ranked: false }
      l.match = new Rollback('veyra', i, false, 'tara', 1)
      const c = {
        readyState: 'open',
        bufferedAmount: 0,
        send(data) {
          let due = now + 5
          if (due >= 1500 && due % 1500 < gap) due += gap - (due % 1500)
          pending.push({ i: 1 - i, due, data })
        },
      }
      l.hook(c)
      l.diagnostics.start(now, true, 1)
      links.push(l)
      channels.push(c)
    }
    for (let f = 1; f <= 12000 && !links.every((l) => l.match.done); f++) {
      const next = 1 + (f * 1000) / 60
      while (pending.length && pending[0].due <= next) {
        const { i, due, data } = pending.shift()
        now = due
        channels[i].onmessage({ data })
      }
      now = next
      for (const [i, l] of links.entries()) {
        for (let n = 1 + l.catchUp; n > 0; n--) {
          const moved = l.tick(() => ({
            ...idle(),
            x: i ? 0 : 1,
            buttons: l.match.local.length % (i ? 43 : 15) === 2 ? [i ? 'A' : 'D'] : [],
          }))
          if (!moved) break
        }
      }
    }
    let [a, b] = links.map((l) => l.match)
    assert.ok(a.done && b.done)
    assert.deepEqual(a.game.players, b.game.players)
    assert.equal(a.head, b.head)
    assert.equal(a.game.result, verifyTape('veyra', a.inputs, b.inputs, 'tara').winner)

    const stats = links.map((l) => l.diagnostics.summary(now, l.match))
    for (const summary of stats) {
      assert.ok(summary.endedDirect)
      assert.ok(summary.depth <= 18)
      // Long matches meet more gaps. Hold the time lost to each one.
      const each = (summary.waitMs * 1500) / summary.durationMs
      assert.ok(each <= { 0: 0, 250: 18, 400: 104, 700: 400 }[gap])
    }
  }
})
