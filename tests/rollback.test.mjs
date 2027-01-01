import test from 'node:test'
import assert from 'node:assert/strict'
import {
  Rollback,
  decode,
  encode,
  validWord,
  verifyTape,
  netStep,
  onlineFight,
} from '../src/net/rollback.ts'
import { idle } from '../src/sim/fight.ts'
test('compact input preserves direction, block and the order of up to three presses', () => {
  for (const x of [-1, -0.67, -0.22, 0, 0.22, 0.67, 1])
    for (const z of [1, 0.6, 0, -0.15, -1]) {
      const input = { x, z, block: true, dash: true, jump: false, buttons: ['A', 'X', 'D'] }
      const word = encode(input),
        restored = decode(word)
      assert.ok(validWord(word))
      assert.ok(Math.abs(restored.x - x) < 0.009 && Math.abs(restored.z - z) < 0.009)
      assert.deepEqual({ ...restored, x, z }, input)
    }
  for (const n of [null, NaN, 1.5, 2 ** 26, -10, 64, 7 << 17]) assert.ok(!validWord(n))
})
test('an absent opponent stalls safely at the window and resumes without repeated commands', () => {
  const p = new Rollback('elara', 1)
  let samples = 0
  for (let k = 0; k < 50; k++)
    p.advance(() => {
      samples++
      return idle()
    })
  assert.equal(samples, p.window)
  assert.equal(p.waiting, true)
  assert.equal(p.receive({ start: 1, inputs: [-9], ack: 1 }), false)
  assert.equal(p.receive({ start: 0, inputs: Array(50).fill(0), ack: 5 }), true)
  p.advance(idle)
  assert.equal(p.waiting, false)
})
test('direct and relayed matches converge after jitter, duplicates, delay and packet loss', () => {
  for (const relay of [false, true])
    for (const [hero, rival] of [
      ['kaia', 'elara'],
      ['elara', 'kaia'],
      ['rumi', 'zuri'],
      ['zuri', 'tara'],
      ['tara', 'veyra'],
      ['veyra', 'veyra'],
    ]) {
      const a = new Rollback(hero, 0, relay, rival),
        b = new Rollback(hero, 1, relay, rival)
      assert.deepEqual(
        a.game.players.map((p) => p.id),
        [hero, rival],
      )
      const queues = [[], []],
        events = [[], []]
      let seed = 35218
      const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
      const actions = (i, t) => {
        const attack = i ? 'CCBADBABD' : 'AABDABAX'
        const input = idle()
        input.x = i ? -0.82 : 1
        if (t % 15 === 3) {
          input.x = 0
          input.buttons = [attack[Math.floor(t / 15) % attack.length]]
        }
        if (t % 240 > 199 && i) input.block = true
        if (t % 192 === 18) input.jump = true
        if (t % 196 === 20 && !i) input.dash = true
        return input
      }
      for (let tick = 0; tick < 24000 && (!a.done || !b.done); tick++) {
        for (const [side, me] of [a, b].entries()) {
          queues[side] = queues[side].filter((row) => {
            if (row.t > tick) return true
            me.receive(row.msg)
            return false
          })
          if (rand() > 0.05) me.advance(() => actions(side, me.head))
          events[side].push(...me.takeCues())
          if (rand() < 0.11 || (relay && tick % 4 !== 0)) continue
          // Force late inputs on both peers early, even in shorter bouts.
          // Keep the original jitter, duplicates and packet loss throughout.
          const lag = relay && tick < 240 ? 6 : 1
          const row = { t: tick + Math.floor(rand() * (relay ? 13 : 7)) + lag, msg: me.packet() }
          queues[1 - side].push(row)
          if (rand() < 0.17) queues[1 - side].push(row)
        }
      }
      a.advance(idle)
      b.advance(idle)
      events[0].push(...a.takeCues())
      events[1].push(...b.takeCues())
      assert.ok(a.done && b.done)
      assert.ok(a.rollbacks > 10 && b.rollbacks > 10)
      assert.deepEqual(a.game.players, b.game.players)
      assert.equal(a.head, b.head)
      assert.deepEqual(a.game.log, b.game.log)
      assert.deepEqual(events[0], events[1])
      const v = verifyTape(hero, a.inputs, b.inputs, rival)
      assert.equal(v.winner, a.game.result)
      const ref = onlineFight(hero, rival)
      for (let i = 0; i < a.head; i++) netStep(ref, a.local[i], b.local[i])
      assert.deepEqual(ref.players, a.game.players)
      assert.equal(verifyTape(hero, a.inputs.slice(0, -1), b.inputs, rival), null)
    }
})

test('Direct samples the next tick and resends unacknowledged inputs even after a long loss burst', () => {
  const a = new Rollback('tara', 0)
  assert.equal(a.delay, 1)
  a.advance(() => ({ ...idle(), jump: true }))
  assert.equal(decode(a.local[1]).jump, true)
  for (let i = 0; i < 9; i++) a.advance(idle)
  assert.equal(a.packet().start, 0)
  assert.deepEqual(a.packet().inputs, a.local)
  assert.ok(a.receive({ start: 0, inputs: a.local, ack: 9 }))
  assert.equal(a.packet().inputs.length, 3)
  assert.ok(a.receive({ start: 0, inputs: a.local, ack: 4 }))
  assert.equal(a.packet().inputs.length, 3)
})

test('buffer growth never duplicates a pressed edge or invalidates pending checkpoints', () => {
  const a = new Rollback('zuri', 0)
  const b = new Rollback('zuri', 1)
  for (let i = 0; i < 108; i++) {
    a.advance(idle)
    b.advance(idle)
    a.receive(b.packet())
    b.receive(a.packet())
  }
  const input = { ...idle(), x: 1, block: true, jump: true, dash: true, buttons: ['A'] }
  for (let i = 0; i < 12; i++) {
    a.advance(() => input)
    b.advance(() => ({ ...idle(), x: -1 }))
  }
  const sampled = a.local.slice()
  a.bufferFor(2)
  a.bufferFor(5)
  a.bufferFor(5)
  assert.equal(a.delay, 5)
  assert.equal(a.window, 22)
  assert.deepEqual(a.local.slice(0, sampled.length), sampled)
  assert.deepEqual(a.local.slice(sampled.length), Array(4).fill(encode({ ...idle(), x: 1, block: true })))
  b.bufferFor(5)
  for (let i = 0; i < 45; i++) {
    a.receive(b.packet())
    b.receive(a.packet())
    a.advance(idle)
    b.advance(idle)
  }
  assert.ok(a.rollbacks && b.rollbacks)
  assert.deepEqual(a.game.players, b.game.players)
  assert.deepEqual(a.takeCues(), b.takeCues())
  const ref = onlineFight('zuri')
  for (let i = 0; i < a.head; i++) netStep(ref, a.local[i], b.local[i])
  assert.deepEqual(a.game.players, ref.players)
})

test('a packet gap preserves guard height until a late hold or release is confirmed', () => {
  for (const relay of [false, true])
    for (const low of [false, true])
      for (const release of [false, true]) {
        const a = new Rollback('zuri', 0, relay, 'elara')
        const guard = encode({ ...idle(), block: true, z: low ? -1 : 0 })
        // Close the distance, then withhold ten frames spanning the contact.
        const end = 138 + a.delay
        const gap = end - 10
        for (let i = 0; i < end; i++) {
          if (i < gap) a.receive({ start: i, inputs: [guard], ack: 0 })
          a.advance(() => ({
            ...idle(),
            x: i < 124 ? 1 : 0,
            buttons: i === 124 ? [low ? 'C' : 'B'] : [],
          }))
        }
        assert.equal(a.lag, 10)
        assert.equal(a.game.log[0].blocked, true)
        assert.ok(!a.takeCues().some((c) => c.event === 'hit' || c.event === 'clash'))
        a.receive({ start: gap, inputs: Array(11).fill(release ? 0 : guard), ack: 0 })
        a.advance(idle)
        assert.equal(a.game.log[0].blocked, !release)
        const ref = onlineFight('zuri', 'elara')
        for (let i = 0; i < a.head; i++) netStep(ref, a.local[i], release && i >= gap ? 0 : guard)
        assert.deepEqual(a.game.players, ref.players)
        assert.deepEqual(a.game.log, ref.log)
      }
})
