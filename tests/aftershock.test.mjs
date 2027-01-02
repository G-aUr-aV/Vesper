import test from 'node:test'
import assert from 'node:assert/strict'
import { Fight, idle, HP } from '../src/sim/fight.ts'
import { finales, identities, moves, roster } from '../src/sim/moves.ts'
function match(hero = 'kaia') {
  const g = new Fight({ mode: 'duel', hero, difficulty: 'rival', seed: 25 })
  g.skipIntro()
  g.players[0].x = -0.502
  g.players[1].x = 0.502
  g.players[0].power = 100
  return g
}
const key = (c = '', block = false, x = 0, z = 0) => ({ ...idle(), buttons: c ? [c] : [], block, x, z })
const wait = (g, steps, p = idle(), q = idle()) => {
  for (let i = 0; i < steps; i++) g.step(p, q)
}
const guard = key('', true)
test('direction determines openers, stance determines reach and named strings take priority', () => {
  for (const hero of ['kaia', 'elara'])
    for (const [c, x, move] of [
      ['C', -1, 'sweep'],
      ['D', -1, 'push'],
      ['A', -1, 'hook'],
      ['D', 1, hero === 'kaia' ? 'knee' : 'axe'],
      ['B', 1, roster[hero].launcher],
    ]) {
      const g = match(hero)
      g.step(key(c, false, x))
      assert.equal(g.players[0].action, move)
    }
})
test('close throws beat guard, can be broken with Jab and lose to duck or a strike', () => {
  for (const answer of ['held', 'break', 'duck', 'hit', 'trade']) {
    const g = match(),
      [p, q] = g.players
    const response = answer === 'duck' ? key('', true, 0, -1) : guard
    g.step(key('A', true), answer === 'hit' ? key('A') : answer === 'trade' ? key('A', true) : response)
    // A guard right behind a strike would make a throw of it, so hers waits.
    wait(g, 5, idle(), answer === 'hit' ? idle() : response)
    wait(g, 8, idle(), response)
    if (answer === 'break') g.step(idle(), key('A'))
    wait(g, 48, idle(), response)
    assert.equal(g.sequence, null)
    assert.equal(q.health, answer === 'held' ? HP - roster.kaia.grab : HP, answer)
    assert.equal(p.health, answer === 'hit' ? HP - Math.round(moves.jab.power * 1.21) : HP, answer)
    assert.equal(
      g.cues.some((c) => c.event === 'tech'),
      answer === 'break' || answer === 'trade',
    )
  }
})
test('a four-tick timed guard denies chip, an early guard absorbs chip and gains strain', () => {
  for (const late of [true, false]) {
    const g = match()
    g.step(key('X'))
    for (let i = 1; i <= 24; i++) g.step(idle(), i >= (late ? 15 : 1) ? guard : idle())
    const [p, q] = g.players
    assert.equal(q.health, late ? HP : HP - 25)
    assert.equal(g.log[0].defense, late ? 'perfect' : undefined)
    assert.equal(!!q.strain, !late)
    if (late) assert.equal(p.action, 'stagger')
  }
})
test('parries require the correct height and expose the attacker to a punish', () => {
  for (const low of [false, true]) {
    const g = match()
    g.step(key('C'))
    wait(g, 5)
    g.step(idle(), key('B', true, 0, low ? -1 : 0))
    wait(g, 13)
    assert.equal(g.log[0].defense, low ? 'parry' : undefined)
    if (low) {
      g.step(idle(), key('A'))
      wait(g, 14)
      assert.ok(g.log.at(-1).punish)
    } else assert.equal(g.players[1].health, HP - moves.low.power)
  }
})
test('blocked jabs lose pressure with each repeat and guard recovers even while held', () => {
  const g = match()
  const q = g.players[1]
  const levels = []
  for (let t = 0; t < 220 && g.log.length < 7; t++) {
    g.step(t % 25 === 0 ? key('A') : key('', false, 1), guard)
    if (g.log.length > levels.length) levels.push(q.strain)
  }
  assert.equal(g.log.length, 7)
  assert.equal(q.health, HP)
  assert.ok(!g.cues.some((c) => c.event === 'shatter'))
  assert.ok(levels[0] > levels[1] - levels[0])
  assert.ok(levels[1] - levels[0] > levels[2] - levels[1])
  assert.equal(levels[3], levels[6])
  wait(g, 60, idle(), guard)
  assert.equal(q.strain, 0)
})
test('rolling avoids committed mids but loses to lows, and a backdash creates space', () => {
  for (const c of ['B', 'C']) {
    const g = match()
    g.step(key(c))
    wait(g, 6)
    g.step(idle(), { ...guard, dash: true })
    wait(g, 8)
    assert.equal(g.players[1].health, c === 'C' ? HP - moves.low.power : HP)
  }
  const g = match()
  g.step({ ...key('', false, -1), dash: true })
  wait(g, 15)
  assert.ok(g.distance > 1.79)
})
test('two air attacks can link once before touchdown and a knockdown admits a wake-up roll', () => {
  const g = match()
  g.step({ ...key('A'), jump: true })
  wait(g, 10)
  g.step(key('D'))
  wait(g, 34)
  assert.deepEqual(
    g.log.map((h) => h.move),
    ['hammer', 'meteor'],
  )
  const f = match()
  f.step(key('B', false, 1))
  for (let i = 0; i < 70 && f.players[1].action !== 'down'; i++) f.step(idle())
  assert.equal(f.players[1].action, 'down')
  wait(f, 8)
  f.step(idle(), { ...guard, dash: true })
  wait(f, 5)
  assert.equal(f.players[1].action, 'roll')
  wait(f, 35)
  assert.equal(f.players[1].action, 'ready')
})
test('each ultimate needs meter and a clean hit, settles only on the final blow and works for either seat', () => {
  for (const hero of ['kaia', 'elara'])
    for (const side of [0, 1])
      for (const mode of ['hit', 'guard', 'empty', 'ko']) {
        const g = match(hero),
          p = g.players[side],
          q = g.players[1 - side]
        const blows = finales[hero].reduce((sum, [, damage]) => sum + damage, 0)
        p.power = mode === 'empty' ? 99 : 100
        if (mode === 'ko') q.health = 9
        const cmd = [key('X', true), mode === 'guard' ? guard : idle()]
        if (side) cmd.reverse()
        g.step(...cmd)
        const hold = [idle(), mode === 'guard' ? guard : idle()]
        if (side) hold.reverse()
        wait(g, 46, ...hold)
        const active = mode === 'hit' || mode === 'ko'
        assert.equal(!!g.sequence, active)
        assert.ok(q.health > 0)
        assert.equal(p.power, mode === 'empty' ? 99 : 0)
        const time = g.combatClock
        wait(g, 25, ...hold)
        if (active) assert.equal(g.combatClock, time)
        wait(g, 112, ...hold)
        assert.equal(g.sequence, null)
        assert.equal(g.log.length, active ? 4 : mode === 'guard' ? 1 : 0)
        assert.equal(
          q.health,
          mode === 'empty' ? HP : mode === 'guard' ? HP - 25 : mode === 'ko' ? 0 : HP - 52 - blows,
        )
        if (mode === 'ko') assert.equal(g.result, side)
        if (active) assert.equal(g.log[1].move, p.id === 'kaia' ? 'body' : 'side')
      }
})
test('the same jab and launcher loops that swept Ace can be defended over distinct seeds', () => {
  for (const [hero, button] of [
    ['kaia', 'A'],
    ['elara', 'B'],
  ]) {
    let wins = 0
    for (let seed = 1; seed <= 16; seed++) {
      const g = new Fight({ mode: 'versus', difficulty: 'ace', hero, seed })
      let frame = 0
      for (let i = 0; i < 20000 && g.phase !== 'result'; i++) {
        if (g.phase === 'intro') {
          g.skipIntro()
          frame = 0
        }
        g.step(key(g.phase === 'fight' && frame++ % 12 === 0 ? button : '', false, 1))
        g.cues.length = 0
      }
      assert.equal(g.phase, 'result')
      wins += Number(g.result === 0)
    }
    assert.ok(wins < 6)
  }
})
test('a buffered dash never redirects a step or roll already in flight', () => {
  for (const block of [true, false]) {
    const plain = match(),
      extra = match()
    for (const g of [plain, extra]) {
      g.step({ ...key('', block, -1), dash: true })
      wait(g, 3)
    }
    extra.step({ ...key('', false, 0, 1), dash: true })
    plain.step(idle())
    for (const g of [plain, extra]) wait(g, 7)
    for (const k of ['x', 'z', 'dashX', 'dashZ', 'action'])
      assert.equal(extra.players[0][k], plain.players[0][k], k)
  }
})
test('Watch demo is a close, full fight with both ultimates and a signature finish', async () => {
  const { billing, tape } = await import('../src/sim/exhibition.ts')
  for (const favorite of identities) {
    const hero = billing(favorite)
    const g = new Fight({ hero, mode: 'duel', difficulty: 'rival', entrance: true, rounds: 1 })
    wait(g, 176)
    const events = []
    for (const controls of tape(true, favorite)) {
      g.step(...controls)
      events.push(...g.cues.splice(0))
      if (g.phase === 'finish') break
    }
    const count = (event) => events.filter((c) => c.event === event).length
    const winner = g.players[g.result]
    assert.equal(winner.id, favorite)
    assert.deepEqual(
      new Set(events.filter((c) => c.event === 'ultimate').map((c) => c.side)),
      new Set([0, 1]),
    )
    // Show the whole toolbox: an escape, a surge or crumple, and real defence.
    assert.ok(count('burst') >= 1, favorite)
    assert.ok(count('surge') + count('crumple') >= 1, favorite)
    assert.ok(count('parry') + count('perfect') >= 1 && count('roll') + count('evade') >= 1, favorite)
    assert.ok(moves[g.log.at(-1).move].power > 100, favorite)
    assert.ok(winner.health > 0 && winner.health < 300, favorite)
    assert.ok(g.beat < 176 + 2400, favorite)
  }
})
