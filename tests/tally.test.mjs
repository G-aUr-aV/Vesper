import test from 'node:test'
import assert from 'node:assert/strict'
import { Tally, accuracy } from '../src/tally.ts'
import { Progress, careerKey, readCareer } from '../src/progress.ts'
import { Fight, idle } from '../src/sim/fight.ts'
import { Corner } from '../src/sim/opponent.ts'

const play = (seed, mode = 'versus') => {
  const g = new Fight({ hero: 'kaia', rival: 'tara', mode, difficulty: 'rival', seed })
  const corners = [new Corner('ace'), new Corner('rookie')]
  const tally = new Tally()
  const hurt = [0, 0]
  for (let i = 0; i < 60 * 240 && g.phase !== 'result'; i++) {
    const before = g.players.map((p) => p.health)
    g.step(...corners.map((c, side) => (g.phase === 'fight' && !g.freeze ? c.think(g, side) : idle())))
    const cues = g.cues.splice(0)
    tally.take(g, cues)
    for (const side of [0, 1]) hurt[1 - side] += Math.max(0, before[side] - g.players[side].health)
  }
  return { g, tally, hurt }
}
test('the numbers on the result screen add up to the health that was lost', () => {
  for (const seed of [4, 9, 21]) {
    const { tally, hurt } = play(seed)
    for (const side of [0, 1]) {
      const s = tally.sheets[side]
      // The blow that ends a round can be worth more than the health left.
      assert.ok(s.damage >= hurt[side] - 2 && s.damage <= hurt[side] + 700, `${s.damage} for ${hurt[side]}`)
      assert.ok(s.best >= 1 && accuracy(s) > 0 && accuracy(s) <= 100)
    }
  }
})
test('a better fight never earns a worse grade, and a win never earns a D', () => {
  const order = ['D', 'C', 'B', 'A', 'S']
  const mark = (sheet, won, lost, level, flawless = 0) => {
    const t = new Tally()
    Object.assign(t.sheets[0], sheet)
    t.flawless = flawless
    return order.indexOf(t.grade(won, lost, level))
  }
  const rough = { thrown: 90, landed: 30, best: 2, reads: 0, arts: 0 }
  const clean = { thrown: 40, landed: 34, best: 8, reads: 4, arts: 3 }
  for (const level of ['rookie', 'rival', 'veteran', 'ace']) {
    assert.ok(mark(rough, true, 1, level) >= 1)
    assert.ok(mark(clean, true, 0, level, 1) > mark(rough, true, 1, level))
    assert.ok(mark(clean, true, 0, level) >= mark(clean, true, 1, level))
    assert.ok(mark(clean, true, 1, level) > mark(clean, false, 2, level))
  }
  assert.equal(mark(rough, false, 2, 'rival'), 0)
  assert.equal(mark(clean, true, 0, 'rival', 1), 4)
})
test('the best grade with a fighter is kept, and a broken save is not trusted', () => {
  const store = new Map()
  globalThis.localStorage = {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
  }
  try {
    let won = null
    for (let seed = 1; seed < 40 && !won; seed++) {
      const r = play(seed)
      if (r.g.result === 0) won = r.g
    }
    assert.ok(won)
    const progress = new Progress()
    progress.finish(won, 'B')
    assert.ok(progress.record)
    assert.equal(readCareer().grades.kaia, 'B')
    const again = new Progress()
    again.finish(won, 'C')
    assert.ok(!again.record)
    assert.equal(readCareer().grades.kaia, 'B')
    store.set(
      careerKey,
      JSON.stringify({ ...JSON.parse(store.get(careerKey)), grades: { kaia: 'Z', tara: 'S' } }),
    )
    assert.deepEqual(readCareer().grades, { tara: 'S' })
  } finally {
    delete globalThis.localStorage
  }
})
