import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pack, unpack, probe, Pacer } from '../src/net/channel.ts'
import { Diagnostics } from '../src/net/diagnostics.ts'
import {
  Rollback,
  verifyTape,
  encode,
  decode,
  validWord,
  onlineFight,
  netStep,
} from '../src/net/rollback.ts'
import { idle } from '../src/sim/fight.ts'

test('binary inputs preserve overlap, acknowledgements, sequence and all three attacks at a bounded size', () => {
  const word = encode({ ...idle(), z: -1, block: true, jump: true, buttons: ['A', 'B', 'X'] })
  const game = new Rollback('tara', 0)
  for (const length of [1, 3, 19, 96]) {
    const packet = { start: 0, inputs: Array(length).fill(word), ack: 44 }
    const bytes = pack(packet, 123, 4, true)
    assert.equal(bytes.byteLength, 10 + length * 4)
    const restored = unpack(bytes)
    assert.deepEqual(restored, { ...packet, delay: 4, sequence: 123, pressure: true })
    assert.ok(game.receive(restored))
  }
  assert.deepEqual(unpack(probe(37.54, true)), { echo: true, stamp: 37.54 })
  assert.equal(game.receive(unpack(pack({ start: 0, ack: 0, inputs: [64] }, 0, 1))), false)
  for (const bad of [
    null,
    {},
    'json',
    new ArrayBuffer(8),
    new ArrayBuffer(11),
    new ArrayBuffer(399),
    probe(NaN),
    pack({ start: 0, inputs: [], ack: 0 }, 0, 8),
  ])
    assert.equal(unpack(bad), undefined)
  for (let axes of [0, 64, 8192, 16383, 65535, 127, 46]) {
    for (let keys = 0; keys < 512; keys++) {
      const n = axes | (keys << 17)
      assert.equal(validWord(n), encode(decode(n)) === n)
    }
  }
})

test('five warm-up probes calibrate a quiet link, sustained jitter and peer pressure grow delay, stability lowers it', () => {
  const pace = new Pacer()
  for (const ms of [1, 2, 1, 2, 1]) pace.sample(ms, true)
  assert.equal(pace.delay, 0)
  for (let i = 0; i < 15; i++) pace.sample(170, false)
  assert.equal(pace.delay, 5)
  for (let i = 0; i < 10; i++) pace.sample(2, false)
  assert.ok(pace.delay >= 4)
  for (let i = 0; i < 100; i++) pace.sample(2, false)
  assert.equal(pace.delay, 0)
  for (let i = 0; i < 3; i++) pace.sample(2, false, true)
  assert.equal(pace.delay, 1)
  const distant = new Pacer()
  for (let i = 0; i < 5; i++) distant.sample(80, true)
  assert.equal(distant.delay, 3)
})

test('repeated delay changes, packet reordering and one lost burst keep every sampled edge and replay exactly', () => {
  const pair = [new Rollback('kaia', 0, false, 'elara', 0), new Rollback('kaia', 1, false, 'elara', 2)]
  const queues = [[], []]
  const pressed = [[], []]
  for (let t = 0; t < 8000 && pair.some((g) => !g.done); t++) {
    for (const [i, g] of pair.entries()) {
      const q = queues[i]
      for (let j = q.length - 1; j >= 0; j--) if (q[j].at <= t) g.receive(q.splice(j, 1)[0].p)
      const d = [0, 1, 2, 3, 4, 5, 4, 3, 2, 1][Math.floor((t + i * 99) / 41) % 10]
      g.adapt(d)
      g.advance(() => {
        const input = { ...idle(), x: i ? 0 : 1, buttons: !i && t % 16 === 0 ? ['D'] : [] }
        if (input.buttons.length) pressed[i].push(encode(input))
        return input
      })
      if (t % 9 !== 0 && (t < 230 || t > 240))
        queues[1 - i].push({ at: t + 1 + ((t * 5) % 7), p: g.packet() })
    }
  }
  const [a, b] = pair
  for (const [i, g] of pair.entries()) {
    assert.ok(g.done)
    assert.deepEqual(
      g.local.filter((v) => v >> 17),
      pressed[i],
    )
    assert.ok(g.deepest <= 12)
  }
  assert.deepEqual(a.game.players, b.game.players)
  assert.equal(verifyTape('kaia', a.inputs, b.inputs).winner, a.game.result)
  const ref = onlineFight('kaia')
  for (let i = 0; i < a.head; i++) netStep(ref, a.local[i], b.local[i])
  assert.deepEqual(ref.players, a.game.players)
  a.bufferFor(5)
  a.adapt(1)
  assert.equal(a.delay, 5)
  assert.equal(a.window, 22)
})

test('summary distinguishes retries, reordered packets, a wait, a real switch and presentation time', (t) => {
  const stats = new Diagnostics()
  const game = new Rollback('rumi', 0)
  stats.start(100, true, 1)
  for (const i of [0, 1, 4, 2, 2, 5]) stats.packet(i, 100 + i * 20)
  for (const ms of [4, 10, 4, 8]) stats.ping(ms)
  stats.ping(188, false)
  game.waiting = true
  stats.step(game, 300)
  game.waiting = false
  stats.step(game, 340)
  t.mock.method(performance, 'now', () => 400)
  for (let j = 0; j < 99; j++) stats.frame(16, 1, 2, game)
  stats.frame(50, 1, 2, game)
  stats.fallback('silent', 600, 30)
  stats.fallback('closed', 650, 31)
  const s = stats.summary(2000, game)
  assert.deepEqual([s.reordered, s.missing, s.packets], [1, 1, 5])
  assert.deepEqual(
    [s.startedDirect, s.endedDirect, s.switchedTick, s.switchedMs, s.reason],
    [true, false, 30, 500, 'silent'],
  )
  assert.deepEqual([s.waits, s.waitMs, s.worstWait], [1, 40, 40])
  assert.deepEqual([s.minPing, s.maxPing, s.avgPing, s.p95Ping, s.relayPing], [4, 10, 6.5, 10, 188])
  assert.deepEqual([s.slowFrames, s.lowFps, s.cpuMs, s.drawMs], [1, 20, 1, 2])
  assert.equal(s.timeline.length, 1)
})
