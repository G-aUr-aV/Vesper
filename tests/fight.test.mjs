import test from 'node:test'
import assert from 'node:assert/strict'
import { Fight, idle, LIMIT, CLOCK, HP, delta } from '../src/sim/fight.ts'
import { answer, identities, inFlight, isAttack, moves, roster, yields } from '../src/sim/moves.ts'

const duel = (range = 1.01, hero = 'kaia') => {
  const state = new Fight({ hero, difficulty: 'rival', mode: 'duel', seed: 0 })
  state.skipIntro()
  const [a, b] = state.players
  a.x = -range / 2
  b.x = range / 2
  return state
}
const tap = (...buttons) => ({ ...idle(), buttons })
const cmd = (x, z, block = false, dash = false) => ({ ...idle(), x, z, block, dash })
const ticks = (n, game, a = idle(), b = idle()) => {
  for (let i = 0; i < n; i++) game.step(a, b)
}
test('startup, impact hold, recovery and 60 second clock use combat ticks', () => {
  const g = duel()
  g.step(tap('A'))
  ticks(moves.jab.start - 1, g)
  assert.equal(g.players[1].health, HP)
  g.step(idle())
  assert.equal(g.players[1].health, HP - moves.jab.power)
  const clock = g.combatClock
  const freeze = g.freeze
  assert.ok(freeze > 0)
  ticks(freeze, g)
  assert.equal(g.combatClock, clock)
  ticks(17, g)
  assert.equal(g.players[0].action, 'ready')
  assert.equal(g.players[1].action, 'ready')
  assert.equal(g.combatClock, CLOCK - moves.jab.start - 18)
})
test('lateral step evades a committed punch and tracking kick catches it', () => {
  for (const [move, wait, hit] of [
    ['B', 6, false],
    ['C', 8, true],
  ]) {
    const g = duel()
    g.step(tap(move))
    ticks(wait, g)
    g.step(idle(), cmd(0, 1, false, true))
    ticks(24, g)
    assert.equal(g.log.length, Number(hit))
    assert.ok(g.players[1].z < (hit ? -0.05 : -0.38))
  }
})
test('fastest press is buffered during hit-stop and timing is stable across a trade', () => {
  const g = duel()
  g.step(tap('A'))
  ticks(moves.jab.start, g)
  g.step(tap('B'))
  ticks(30, g)
  assert.deepEqual(
    g.log.map((h) => h.move),
    ['jab', 'cross'],
  )
  const d = duel()
  d.step(tap('A'), tap('A'))
  ticks(13, d)
  assert.equal(d.players[0].health, HP - moves.jab.power)
  assert.equal(d.players[0].health, d.players[1].health)
  assert.equal(d.log.length, 2)
})
test('low guard ducks highs, blocks lows and loses against mids', () => {
  for (const [button, low, blocked, hit] of [
    ['A', false, true, true],
    ['A', true, false, false],
    ['C', false, false, true],
    ['C', true, true, true],
    ['D', true, false, true],
  ]) {
    const g = duel(1.02, 'elara'),
      guard = cmd(0, low ? -1 : 0, true)
    g.step(tap(button), guard)
    ticks(40, g, idle(), guard)
    assert.equal(g.log.length, Number(hit))
    if (hit) assert.equal(g.log[0].blocked, blocked)
    assert.equal(g.players[1].health === HP, blocked || !hit)
  }
})
test('out of range attacks whiff, never build a free combo or hit twice', () => {
  const g = duel(2.7)
  g.step(tap('A', 'B'))
  ticks(49, g)
  assert.equal(g.log.length, 0)
  assert.equal(g.players[0].power, 24)
  assert.equal(g.players[0].count, 1)
})
test('every listed combo connects at lab start and consumes full power on a signature', () => {
  for (const hero of ['kaia', 'elara'])
    for (const [, route] of roster[hero].routes)
      for (const delay of [6, 12, 16]) {
        const g = new Fight({ hero, mode: 'lab', difficulty: 'rival', seed: 1 })
        for (let i = 0; i < 157; i++) {
          const char = i % delay === 0 ? route[i / delay] : undefined
          g.step(char ? tap(char) : idle())
        }
        assert.equal(g.log.length, route.length, hero + ' ' + route + ' ' + delay)
        assert.equal(g.log.at(-1).chain, route)
        assert.equal(g.best, route.length)
        assert.ok(g.players[1].health < HP)
        ticks(130, g)
        assert.equal(g.players[1].health, HP)
        assert.equal(g.players[0].power, 100)
      }
})
test('a signature requires full power and can be blocked', () => {
  const g = duel(1.28),
    p = g.players[0]
  g.step(tap('X'))
  assert.equal(p.action, 'ready')
  p.power = 100
  g.step(tap('X'))
  assert.equal(p.power, 50)
  ticks(40, g, idle(), cmd(0, 0, true))
  assert.ok(g.log[0].blocked)
  assert.equal(g.players[1].health, HP - 25)
})
test('moving around the opponent crosses every quadrant without snapping the camera', () => {
  const g = duel(1.41)
  let s = 0
  for (let i = 0; i < 550; i++) {
    const yaw = g.bearing
    g.step(cmd(0, 1))
    assert.ok(Math.abs(g.bearing - yaw) < 0.08)
    s += delta(yaw, g.bearing)
  }
  assert.ok(Math.abs(s) > Math.PI * 2)
})
test('arena confines a long exchange of dashes and sidesteps', () => {
  const g = duel(2.82)
  for (let i = 0; i < 3300; i++) {
    const input = () => cmd(g.random() * 2 - 1, g.random() * 2 - 1, false, g.random() < 0.08)
    g.step(input(), input())
    assert.ok(g.distance > 0.815 && g.distance < 4.58)
    assert.ok(g.players.every((p) => Math.hypot(p.x, p.z) <= LIMIT + 0.0001))
  }
})
test('timeout tie replays, two wins end the match, and result is stable', () => {
  const g = duel()
  g.combatClock = 1
  g.step(idle())
  assert.equal(g.result, null)
  ticks(124, g)
  assert.equal(g.round, 1)
  assert.equal(g.phase, 'intro')
  for (let i = 0; i < 2; i++) {
    g.skipIntro()
    g.combatClock = 1
    g.players[1].health = 4
    g.step(idle())
    assert.equal(g.result, 0)
    ticks(143, g)
  }
  assert.equal(g.phase, 'result')
  assert.equal(g.players[0].wins, 2)
  const beat = g.beat
  ticks(60, g, tap('B'))
  assert.equal(g.beat, beat)
})
test('an interrupted attack produces a counter and KO, followed by fall and slow motion', () => {
  const g = duel()
  g.players[1].health = 1
  g.step(tap('A'), tap('D'))
  ticks(10, g)
  assert.ok(g.log[0].counter)
  assert.equal(g.phase, 'finish')
  assert.ok(g.rate < 1)
  assert.equal(g.players[1].action, 'fall')
  ticks(170, g)
  assert.equal(g.round, 2)
})
test('CPU repeats with same seed, ends a match, and uses more than one technique', () => {
  const run = () => {
    const g = new Fight({ hero: 'elara', difficulty: 'rival', mode: 'versus', seed: 82 })
    ticks(11000, g)
    assert.equal(g.phase, 'result')
    assert.equal(g.result, 1)
    assert.ok(new Set(g.log.map((h) => h.move)).size >= 4)
    return g.log
  }
  assert.deepEqual(run(), run())
})
test('built-in exhibition records only inputs and reaches a legal KO with both arts', async () => {
  const { tape } = await import('../src/sim/exhibition.ts')
  const g = new Fight({ mode: 'duel', difficulty: 'ace', hero: 'kaia' })
  ticks(g.limit, g)
  assert.equal(g.phase, 'fight')
  let evade = false
  for (const [a, b] of tape()) {
    g.step(a, b)
    if (g.cues.some((x) => x.event === 'evade')) evade = true
    g.cues.length = 0
    if (g.phase === 'finish') break
  }
  assert.equal(g.phase, 'finish')
  assert.equal(g.result, 0)
  assert.equal(g.players[1].health, 0)
  assert.ok(g.players[0].health > 0)
  for (const move of ['smash', 'wheel', 'upper', 'lift'])
    assert.ok(
      g.log.some((h) => h.move === move && !h.blocked),
      move,
    )
  assert.ok(g.log.some((h) => h.blocked) && evade)
  assert.ok(g.log.some((h) => inFlight(h.move) && !h.blocked))
})

test('a direction is carried through takeoff, the apex avoids a low and landing is grounded', () => {
  const g = duel(),
    a = g.players[0]
  g.step({ ...cmd(0, 0), jump: true }, tap('C'))
  let highest = 0
  for (let i = 0; i < 44; i++) {
    g.step(idle())
    highest = Math.max(highest, a.height)
    assert.ok(a.height >= 0)
  }
  assert.ok(highest > 0.66 && highest < 0.82)
  assert.ok(g.cues.some((c) => c.event === 'evade' && c.move === 'low'))
  assert.equal(a.health, HP)
  assert.equal(a.action, 'ready')
  assert.equal(a.height, 0)
  for (const x of [-1, 0, 1]) {
    const s = duel(2.6)
    s.step({ ...cmd(x, 0), jump: true })
    ticks(40, s)
    assert.equal(Math.sign(s.players[0].x + 1.3), x)
  }
})
test('an early or late kick connects once per flight with a distinct move for each style', () => {
  for (const hero of ['kaia', 'elara'])
    for (const delay of [0, 5, 13]) {
      const g = duel(1.46, hero)
      g.step({ ...cmd(1, 0), jump: true, buttons: delay ? [] : ['D'] })
      for (let t = 1; t <= 52; t++) g.step(t === delay ? tap('D') : idle())
      assert.equal(g.log[0]?.move, roster[hero].airKick, hero + ' ' + delay)
      assert.equal(g.log.length, 1)
      assert.equal(g.players[0].action, 'ready')
      assert.equal(g.cues.filter((c) => c.event === 'jump').length, 1)
      assert.equal(g.cues.filter((c) => c.event === 'land').length, 1)
    }
})
test('a forward cross launches into a juggle and a standing guard stops it', () => {
  for (const hero of ['kaia', 'elara'])
    for (const block of [false, true]) {
      const g = duel(1.038, hero),
        q = g.players[1],
        other = cmd(0, 0, block)
      g.step({ ...cmd(1, 0), buttons: ['B'] }, other)
      ticks(27, g, idle(), other)
      assert.equal(g.log[0]?.move, roster[hero].launcher)
      assert.equal(q.airborne, !block)
      g.step(tap('A'), other)
      ticks(13, g, idle(), other)
      if (!block) {
        assert.equal(g.log[1]?.move, 'jab')
        assert.equal(q.juggle, 2)
        assert.equal(g.players[0].hits, 2)
      } else assert.equal(q.health, HP)
      ticks(55, g)
      assert.equal(q.height, 0)
      assert.equal(q.juggle, 0)
    }
})
test('jumping into a punch interrupts flight and does not snap either fighter to the ground', () => {
  const g = duel(),
    q = g.players[0]
  g.step({ ...idle(), jump: true }, tap('A'))
  ticks(7, g)
  assert.equal(q.action, 'tumble')
  const h = q.height
  ticks(g.freeze, g)
  assert.equal(q.height, h)
  g.step(idle())
  assert.ok(q.height >= h)
  ticks(48, g)
  assert.equal(q.action, 'ready')
  assert.equal(q.height, 0)
})
test('freeze buffers an air follow-up, the ring contains flight and there is no endless relaunch', () => {
  const g = duel(),
    q = g.players[1]
  g.step({ ...cmd(1, 0), buttons: ['B'] })
  ticks(moves.upper.start, g)
  assert.ok(g.freeze)
  g.step({ ...tap('D'), jump: true })
  ticks(30, g)
  assert.deepEqual(
    g.log.map((h) => h.move),
    ['upper', 'meteor'],
  )
  for (let i = 0; i < 240; i++) {
    g.step(i % 7 === 0 ? tap('A') : cmd(1, 0), { ...cmd(-1, 1), jump: i % 6 === 0 })
    assert.ok(q.juggle <= 3)
    for (const p of g.players) assert.ok(Math.hypot(p.x, p.z) <= LIMIT + 1e-6)
  }
  ticks(90, g)
  for (const p of g.players) assert.equal(p.height, 0)
})

test('a jump pressed during impact hold keeps the direction and rewards a clean landing', () => {
  const g = duel(2),
    p = g.players[0]
  g.freeze = 3
  g.step({ ...cmd(1, 0), jump: true })
  ticks(10, g)
  assert.ok(p.airborne && p.airForward > 2 && p.x > -0.9)
  for (const hero of ['kaia', 'elara']) {
    for (const contact of [true, false]) {
      const f = duel(contact ? 1.04 : 2.1, hero)
      f.step({ ...tap('D'), jump: true })
      ticks(contact ? 48 : 43, f)
      assert.equal(f.log.length, Number(contact))
      assert.equal(f.players[0].landingDelay, contact ? 4 : 7, hero)
    }
  }
})
test('time-out during a leap finishes the arc and releases the jump pose', () => {
  const g = duel(2),
    p = g.players[0]
  g.combatClock = 10
  g.step({ ...idle(), jump: true })
  ticks(9, g)
  assert.equal(g.phase, 'finish')
  assert.ok(p.airborne && p.action === 'jump')
  ticks(31, g)
  assert.equal(p.height, 0)
  assert.equal(p.action, 'ready')
  assert.equal(g.cues.filter((c) => c.event === 'land').length, 1)
})
test('two thumbs that land a moment apart still make one press', () => {
  // The strike first and Guard up to three ticks later, or the other way round.
  const chord = (button, gap, setup = () => {}) => {
    const g = duel(0.95)
    setup(g)
    for (let i = 0; i < 12; i++) {
      const first = i === Math.max(0, -gap)
      const held = i >= Math.max(0, gap)
      g.step({
        ...idle(),
        block: held,
        buttons: button !== 'dash' && first ? [button] : [],
        dash: button === 'dash' && first,
      })
      if (g.sequence) return 'caught'
      if (['clinch', 'parry', 'roll'].includes(g.players[0].action)) return g.players[0].action
      if (g.players[0].armed) return 'armed'
    }
    return g.players[0].action
  }
  for (let gap = -3; gap <= 3; gap++) {
    assert.match(chord('A', gap), /clinch|caught/, `throw at ${gap}`)
    assert.equal(chord('B', gap), 'parry', `parry at ${gap}`)
    assert.equal(chord('dash', gap), 'roll', `roll at ${gap}`)
    assert.equal(
      chord('X', gap, (g) => (g.players[0].power = 100)),
      'armed',
      `ultimate at ${gap}`,
    )
  }
  // A guard raised later than that is only a guard.
  assert.notEqual(chord('A', 6), 'clinch')
  assert.notEqual(chord('B', 6), 'parry')
})
test('the second jump of a combo takes her off her feet for every school', () => {
  for (const hero of identities) {
    let worst = 0
    for (let kick = 7; kick < 17; kick++) {
      const g = duel(0.95, hero)
      const [a, b] = g.players
      let most = 0
      for (let i = 0; i < 600 && b.health > 0 && g.phase === 'fight'; i++) {
        const io = idle()
        if (a.action === 'jump' && !a.usedAirMove && !a.buffer.length) io.buttons = ['A']
        else if (a.action === 'hammer' && a.airContact && !a.buffer.length && a.tick >= kick)
          io.buttons = ['D']
        else if ((a.ready || a.action === 'landing') && !g.freeze) {
          if (g.distance > 1.15) io.x = 1
          else io.jump = true
        }
        g.step(io, idle())
        if (b.beaten) most = Math.max(most, a.hits)
      }
      worst = Math.max(worst, most)
    }
    assert.ok(worst <= 8, `${hero} juggled ${worst} hits out of jumps alone`)
  }
})
test('a strike that hits nothing costs more time than one that is blocked', () => {
  const wait = (range, guard) => {
    const g = duel(range)
    const a = g.players[0]
    let n = 0
    g.step(tap('D'), { ...idle(), block: guard })
    while (a.action !== 'ready' && n++ < 120) g.step(idle(), { ...idle(), block: guard })
    return g.beat
  }
  assert.ok(wait(3, false) > wait(1.01, true) + 5)
})
test('every next strike of a string reaches whoever the last one pushed away', () => {
  const missed = []
  for (const hero of identities)
    for (const rival of identities.filter((id) => id !== hero))
      for (const key of Object.keys(roster[hero].chain).filter((k) => !k.includes('X')))
        for (const range of [0.87, 0.96, 1.05]) {
          const g = new Fight({ hero, rival, difficulty: 'rival', mode: 'duel', seed: 1 })
          g.skipIntro()
          const [a, b] = g.players
          a.x = -range / 2
          b.x = range / 2
          let sent = 0
          let landed = false
          let struck = false
          for (let i = 0; i < 260 && !landed; i++) {
            const last = a.chain === key.slice(0, sent)
            const next = !sent || (isAttack(a.action) && a.connected && last)
            const press = sent < key.length && !a.buffer.length && !g.freeze && next
            // She gets her guard up as soon as she's allowed to.
            g.step(press ? tap(key[sent++]) : idle(), cmd(0, 0, struck))
            struck ||= g.cues.some((c) => c.side === 0 && c.event === 'hit')
            landed = g.cues.some(
              (c) => c.side === 0 && c.chain === key && (c.event === 'hit' || c.event === 'clash'),
            )
            g.cues.length = 0
            if (sent === key.length && a.ready) break
          }
          if (!landed) missed.push(`${hero} ${key} on ${rival} from ${range}`)
        }
  assert.deepEqual(missed, [])
})
test('letting go of the buttons lets go of the fight, even after a flurry of presses', () => {
  const g = duel(3)
  g.step(tap('D'))
  for (let i = 0; i < 24; i++) g.step(i % 3 ? idle() : tap('A'))
  // The last press may still come out once. It is never older than 24 ticks.
  let action = g.players[0].action
  let late = 0
  for (let i = 3; i < 120; i++) {
    g.step(idle())
    const next = g.players[0].action
    if (next !== action && isAttack(next)) {
      late++
      assert.ok(i <= 24, `${next} ${i} ticks after the last press`)
    }
    action = next
  }
  assert.ok(late <= 1, `${late} strikes after the last press`)
})
test('a signature right after a string that leaves her standing can’t be guarded', () => {
  for (const hero of identities)
    for (const key of Object.keys(roster[hero].chain).filter((k) => k.endsWith('X')))
      for (const range of [0.87, 1.0]) {
        const g = duel(range, hero)
        const [a, b] = g.players
        a.power = 100
        let sent = 0
        let last
        let struck = false
        for (let i = 0; i < 300 && !last; i++) {
          const next = !sent || (isAttack(a.action) && a.connected && a.chain === key.slice(0, sent))
          const press = sent < key.length && !a.buffer.length && !g.freeze && next
          g.step(press ? tap(key[sent++]) : idle(), cmd(0, 0, struck))
          struck ||= g.cues.some((c) => c.side === 0 && c.event === 'hit')
          last = g.cues.find(
            (c) => c.side === 0 && c.chain === key && (c.event === 'hit' || c.event === 'clash'),
          )
          g.cues.length = 0
        }
        assert.equal(last?.event, 'hit', `${hero} ${key} from ${range}`)
      }
})
test('“Your turn” tells the truth: a Jab straight after the guard lands, even if she guards at once', () => {
  // A body pushed out to the very tip of a Jab is the only way to miss.
  const all = { won: 0, of: 0 }
  for (const hero of identities) {
    const { chain, moves: kit } = roster[hero]
    const keys = [...'ABCD', ...Object.keys(chain).filter((k) => !k.includes('X'))]
    for (const key of keys.filter((k) => yields(chain[k] ?? kit[k]))) {
      let won = 0
      for (const rival of identities) won += answered(hero, rival, key)
      assert.ok(won * 2 > identities.length, `${hero} ${key}: ${won} of ${identities.length}`)
      all.won += won
      all.of += identities.length
    }
  }
  assert.ok(all.won / all.of > 0.95, `${all.won} of ${all.of}`)
  // A signature pushes her out of a Jab's reach, so there it asks for a Kick.
  for (const hero of identities.filter((id) => id !== 'tara'))
    for (const rival of identities) assert.ok(answered(hero, rival, 'X'), `${hero} X, ${rival}`)
})
// Guards a whole string, lets go and taps the button that the sign names. Says
// whether it landed.
function answered(hero, rival, key) {
  const g = new Fight({ hero, rival, difficulty: 'rival', mode: 'duel', seed: 0 })
  g.skipIntro()
  const [a, b] = g.players
  a.x = -0.425
  b.x = 0.425
  a.power = 100
  const reply = tap(answer(roster[hero].chain[key] ?? roster[hero].moves[key]))
  let sent = 0
  let caught = 0
  for (let i = 0; i < 240; i++) {
    const turn = caught === key.length
    const next = !sent || (caught === sent && a.connected)
    const press = sent < key.length && !a.buffer.length && !g.freeze && next
    const low = isAttack(a.action) && moves[a.action].level === 'low'
    g.step(
      press ? tap(key[sent++]) : cmd(0, 0, turn),
      turn ? (b.buffer.length ? idle() : reply) : cmd(0, low ? -1 : 0, true),
    )
    for (const c of g.cues) {
      assert.ok(c.side || c.event !== 'hit', `${hero} ${key} got through the guard of ${rival}`)
      if (!c.side && c.event === 'clash') caught++
      if (c.side && (c.event === 'hit' || c.event === 'clash')) return c.event === 'hit'
    }
    g.cues.length = 0
  }
  return false
}
