import { Fight, HP, idle, LIMIT } from '../src/sim/fight.ts'
import { moves, launches, identities, star } from '../src/sim/moves.ts'
import assert from 'node:assert/strict'
// Seeded play across the full cast, every difficulty, and both sides of a local duel.
// Vesper only ever stands on the far side.
const rivals = [...identities, star]
let seed = 493694
const rand = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}
const ints = [-1, -1, 0, 0, 1, 1, 1, 1]
const button = 'AAABBCCDDDX'
let ticks = 0,
  peak = 0,
  launchers = 0,
  jumps = 0,
  juggles = 0,
  matches = 0
const repertoire = new Set()
for (let i = 0; i < 252; i++) {
  const hero = identities[i % identities.length],
    rival = rivals[Math.floor(i / identities.length) % rivals.length],
    cycle = Math.floor(i / identities.length / rivals.length),
    versus = cycle % 3 !== 0
  const g = new Fight({
    hero,
    rival,
    mode: versus ? 'versus' : 'duel',
    difficulty: ['ace', 'veteran', 'rival', 'rookie'][cycle % 4],
    seed: i + 450,
  })
  const pad = [idle(), idle()]
  for (let k = 0; k < 20000 && g.phase !== 'result'; k++) {
    if (g.phase === 'intro') g.skipIntro()
    const inputs = pad.map((pad, which) => {
      if (rand() < 0.062) {
        pad.x = ints[Math.floor(rand() * ints.length)] * (which ? -1 : 1)
        pad.z = rand() < 0.2 ? 1 : rand() < 0.3 ? -1 : 0
      }
      if (rand() < 0.078) pad.block = rand() < 0.23
      const buttons = rand() < 0.084 ? [button[Math.floor(rand() * button.length)]] : []
      return { ...pad, buttons, dash: rand() < 0.017, jump: rand() < 0.02 }
    })
    g.step(...inputs)
    for (const p of g.players) {
      assert.ok(Number.isFinite(p.yaw + p.velocity + p.x + p.z + p.height + p.power + p.health))
      assert.ok(p.height >= 0 && p.juggle >= 0 && p.juggle <= 3 && p.power >= 0 && p.power <= 100)
      assert.ok(Math.hypot(p.x, p.z) <= LIMIT + 1e-6)
      assert.ok(p.health >= 0 && p.health <= HP)
      peak = Math.max(peak, p.height)
    }
    for (const c of g.cues) {
      if (c.event === 'jump') jumps++
      if (c.event === 'hit') {
        repertoire.add(c.move)
        if (launches(c.move)) launchers++
        if (g.players[1 - c.side].juggle > 1) juggles++
      }
    }
    g.cues.length = 0
    ticks++
  }
  assert.equal(g.phase, 'result', 'Stalled match at seed ' + (i + 450))
  matches++
}
assert.ok(jumps > 0 && juggles > 0 && launchers > 0)
assert.deepEqual(
  Object.keys(moves).filter((move) => !repertoire.has(move)),
  [],
)
console.log({ matches, ticks, peak, launchers, jumps, juggles, moves: repertoire.size })
