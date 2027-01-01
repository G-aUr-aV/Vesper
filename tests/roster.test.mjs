import test from 'node:test'
import assert from 'node:assert/strict'
import { Fight, HP, idle } from '../src/sim/fight.ts'
import { counterpart, identities, moves, roster, finales, directional } from '../src/sim/moves.ts'
import { bout, begin, opposingLook } from '../src/progress.ts'

const fallen = (p) => p.health < HP
const press = (button, block = false) => ({ ...idle(), block, buttons: button ? [button] : [] })
// Play out a normal exchange at arm's reach. Both players have focus so
// either can call a signature, a parry or an ultimate through the same input API.
function exchange(hero, rival, first, second, ticks = 45) {
  const fight = new Fight({ mode: 'duel', hero, rival, difficulty: 'rival', seed: 31 })
  fight.skipIntro()
  fight.players[0].x = -0.465
  fight.players[1].x = 0.465
  for (const p of fight.players) p.power = 100
  for (let i = 0; i < ticks; i++) fight.step(first(i), second(i))
  return fight
}
const tap =
  (key, at = 0, guard = false) =>
  (t) =>
    t === at ? press(key, guard) : idle()
const guard = (t) => press('', t >= 0)
test('all six schools have a distinct six-hit string, launcher, air finisher, focus technique and finale', () => {
  const files = identities.map((id) => roster[id])
  assert.equal(identities.length, 6)
  for (const key of ['school', 'special', 'ultimate', 'throwName', 'launcher', 'airKick'])
    assert.equal(new Set(files.map((file) => file[key])).size, files.length, key)
  assert.equal(new Set(files.flatMap((file) => file.routes.map(([name]) => name))).size, 36)
  assert.equal(new Set(files.map((file) => file.routes.at(-1)[1])).size, 6)
  const schools = new Set()
  for (const id of identities) {
    const f = roster[id]
    assert.ok(moves[f.moves.X].special)
    assert.equal(moves[f.moves.X].name, f.special)
    assert.equal(directional(id, 'B', 1), f.launcher)
    assert.equal(finales[id].at(-1)[0], f.moves.X)
    assert.equal(counterpart(counterpart(id)), id)
    for (const [key] of f.routes) assert.ok(key)
    const opponents = Array.from(
      { length: 5 },
      (_, stage) => bout({ ...begin('arcade', id, 'rival'), stage }).options.rival,
    )
    assert.equal(opponents.at(-1), counterpart(id))
    assert.deepEqual(new Set(opponents), new Set(identities.filter((other) => other !== id)))
    schools.add(JSON.stringify(f.moves))
  }
  assert.equal(schools.size, 6)
})
test('matching outfits get a contrasting mirror dye without modifying saved gear', () => {
  for (const id of identities)
    for (let dye = 0; dye < 4; dye++) {
      const look = Object.freeze({ coat: !!dye, charm: false, dye })
      const visual = opposingLook(id, id, look, look)
      assert.notEqual(visual.dye, dye)
      assert.deepEqual({ ...visual, dye }, look)
      assert.equal(opposingLook(id, counterpart(id), look, look), look)
      assert.equal(opposingLook(id, id, visual, look), look)
    }
})
test('Heartbreaker slips a jab and a grab, but an elbow or low still interrupts', () => {
  for (const [key, block, slips] of [
    ['A', false, true],
    ['A', true, true],
    ['B', false, false],
    ['C', false, false],
  ]) {
    const g = exchange('rumi', 'tara', tap('X'), tap(key, 0, block))
    assert.equal(fallen(g.players[0]), !slips, key)
    assert.equal(g.log[0].side, slips ? 0 : 1)
    if (slips) assert.equal(g.log[0].move, 'heartbeat')
  }
  const late = exchange('rumi', 'kaia', tap('X', 6), tap('A'))
  assert.equal(late.log[0].move, 'jab')
})
test('Sunwheel clears a low during the handstand, leaving a high strike and an early sweep as counters', () => {
  const wins = exchange('zuri', 'kaia', tap('X'), tap('C'))
  assert.equal(wins.log[0].move, 'sunwheel')
  assert.ok(!fallen(wins.players[0]))
  assert.equal(exchange('zuri', 'kaia', tap('X'), tap('A')).log[0].move, 'jab')
  assert.equal(exchange('zuri', 'kaia', tap('X', 9), tap('C')).log[0].move, 'low')
})
test('Glass reversal catches high and mid strikes, while lows, throws and other focus moves get through', () => {
  for (const key of ['A', 'B']) {
    const g = exchange('veyra', 'kaia', tap('X'), tap(key))
    assert.equal(g.log[0].defense, 'parry')
    assert.equal(g.log[1].move, 'mirror')
    assert.ok(!fallen(g.players[0]))
    assert.ok(fallen(g.players[1]))
  }
  for (const [key, block, move, at] of [
    ['C', false, 'low', 0],
    ['A', true, 'clinch', 0],
    ['X', false, 'smash', 9],
    ['B', false, 'cross', 8],
  ]) {
    const g = exchange('veyra', 'kaia', tap('X', at), tap(key, 0, block), 67)
    assert.equal(g.log[0].move, move)
    assert.ok(fallen(g.players[0]), move)
  }
})
test('Citadel shatters a held guard, preserving a perfectly timed guard and a manual parry', () => {
  const g = exchange('tara', 'elara', tap('X'), guard)
  assert.equal(g.log[0].defense, 'shatter')
  assert.equal(g.players[1].health, HP - 25)
  const cues = g.cues.map((c) => c.event)
  assert.ok(
    cues.includes('clash') && cues.indexOf('shatter') > cues.indexOf('clash'),
    'guard break must take priority on the HUD',
  )
  const late = exchange('tara', 'elara', tap('X'), (t) => guard(t - 20))
  assert.equal(late.log[0].defense, 'perfect')
  const parry = exchange('tara', 'elara', tap('X'), tap('B', 17, true))
  assert.equal(parry.log[0].defense, 'parry')
})
test('every fighter can finish their own ultimate from both seats, including a mirror', () => {
  for (const hero of identities)
    for (const side of [0, 1]) {
      const chord = tap('X', 0, true)
      const g = exchange(hero, hero, side ? idle : chord, side ? chord : idle, 164)
      assert.equal(g.players[side].power, 0)
      assert.equal(
        g.players[1 - side].health,
        HP - 52 - finales[hero].reduce((sum, [, damage]) => sum + damage, 0),
      )
      assert.equal(g.sequence, null)
      assert.deepEqual(
        g.log.map((x) => x.move),
        [roster[hero].moves.X, ...finales[hero].map((f) => f[0])],
      )
      assert.ok(g.cues.some((c) => c.event === 'ultimate' && c.side === side))
    }
})
test('Watch demo features the selected fighter and earns a decisive KO from regular inputs', async () => {
  const { billing, tape } = await import('../src/sim/exhibition.ts')
  for (const favorite of identities) {
    const g = new Fight({
      mode: 'duel',
      hero: billing(favorite),
      difficulty: 'rival',
      rounds: 1,
      entrance: true,
    })
    for (let i = 0; i < 176; i++) g.step(idle(), idle())
    for (const inputs of tape(true, favorite)) {
      g.step(...inputs)
      if (g.phase === 'finish') break
    }
    assert.ok(g.finishKO, favorite)
    assert.equal(g.players[g.result].id, favorite)
    assert.ok(g.cues.some((c) => c.event === 'ultimate' && c.side === g.result))
  }
})
test('an Ace uses her school to counter a windup after the normal reaction delay', () => {
  const setups = [
    ['rumi', press('D'), 'heartbeat'],
    ['zuri', { ...press('C'), x: -1 }, 'sunwheel'],
    ['veyra', { ...press('B'), x: 1 }, 'mirror'],
    ['tara', press('', true), 'sunder'],
  ]
  for (const [rival, poke, signature] of setups) {
    let times = 0
    for (let seed = 1; seed <= 42; seed++) {
      const g = new Fight({
        mode: 'lab',
        hero: 'kaia',
        rival,
        bot: 'spar',
        difficulty: 'ace',
        seed: Math.imul(seed, 13579),
      })
      // Hold neutral in anticipation. An observed windup may change her mind.
      g.cpu.intent = 'wait'
      g.cpu.until = rival === 'tara' ? 10 : 38
      for (let tick = 0; tick < 40; tick++) g.step(tick === 0 || poke.block ? poke : idle())
      const launched = g.cues.find((c) => c.event === 'strike' && c.side === 1 && c.move === signature)
      if (launched) {
        assert.ok(launched.beat >= 8)
        if (g.log.some((h) => h.side === 1 && h.move === signature)) times++
      }
    }
    assert.ok(times > 0 && times < 42, rival + ' should sometimes counter, observed ' + times)
  }
})
