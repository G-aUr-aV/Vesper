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
          const row = { t: tick + Math.floor(rand() * (relay ? 13 : 7)) + 1, msg: me.packet() }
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
