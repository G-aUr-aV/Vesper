import test from 'node:test'
import assert from 'node:assert/strict'
import { Fight, HP, LIMIT, idle } from '../src/sim/fight.ts'
import { identities, isAttack, moves, roster } from '../src/sim/moves.ts'
import { lowAndMid, rehearsed, turns } from '../tools/pressure.mjs'

const guard = { ...idle(), block: true }
const tap = (...buttons) => ({ ...idle(), buttons })
function duel(hero, rival = 'kaia') {
  const g = new Fight({ hero, rival, mode: 'duel', difficulty: 'rival', seed: 2 })
  g.skipIntro()
  g.players[0].x = -0.46
  g.players[1].x = 0.46
  return g
}

test('pressing Guard in hitstun drops the old kick and blocks the next headbutt', () => {
  const g = duel('zuri')
  for (let i = 0; i < 55; i++)
    g.step(i % 12 ? idle() : tap('B'), i === 24 ? tap('D') : i > 24 ? guard : idle())
  assert.deepEqual(
    g.log.map((h) => [h.move, h.blocked]),
    [
      ['cabecada', false],
      ['cabecada', true],
    ],
  )
  assert.equal(g.players[1].health, HP - moves.cabecada.power)
})
test('Guard cancels unstarted inputs in hit pause, but leaves the committed strike punishable', () => {
  const g = duel('zuri')
  g.step(tap('B'))
  for (let i = 0; i < moves.cabecada.start; i++) g.step(idle())
  assert.ok(g.freeze)
  g.step(tap('A'))
  for (let i = 0; i < 3; i++) g.step(idle())
  while (g.freeze) g.step(guard)
  g.step(guard)
  assert.equal(g.players[0].action, 'cabecada')
  assert.equal(g.players[0].buffer.length, 0)
  for (let i = 0; i < 17; i++) g.step(guard)
  assert.equal(g.players[0].action, 'guard')
})
test('Guard switches height during block recovery without refreshing perfect guard', () => {
  const g = duel('zuri')
  for (let i = 0; i <= moves.cabecada.start; i++) g.step(i ? idle() : tap('B'), guard)
  const q = g.players[1]
  assert.equal(q.action, 'block')
  const at = q.guardAt
  while (g.freeze) g.step(idle(), guard)
  for (let i = 0; i < 3; i++) g.step(idle(), { ...guard, z: -1 })
  assert.equal(q.action, 'block')
  assert.ok(q.guardLow)
  assert.equal(q.guardAt, at)
})
test('blocking a repeated rush opens a real jab punish for every defender', () => {
  for (const rival of identities) {
    const g = duel('zuri', rival)
    for (let t = 0; t < 80 && g.log.length < 2; t++) g.step(t % 10 ? idle() : tap('B'), guard)
    const [p, q] = g.players
    assert.equal(q.health, HP)
    assert.equal(g.log[1]?.blocked, true)
    assert.ok(q.strain < 40)
    assert.ok(g.cues.some((c) => c.event === 'opening' && c.side === 1))
    for (let i = 0; i < 22 && g.log.length === 2; i++)
      g.step(i % 8 ? idle() : tap('A'), i === 4 ? tap('A') : idle())
    assert.equal(g.log[2]?.side, 1, rival)
    assert.ok(g.log[2]?.punish, rival)
    assert.ok(p.health < HP)
  }
})
test('three rapid openers create space across the roster and a pause resets pressure', () => {
  for (const hero of identities)
    for (const key of 'ABCD') {
      const g = duel(hero)
      const [p, q] = g.players
      const pushes = []
      for (let t = 0; t < 420 && g.log.length < 3; t++) {
        const swing = p.ready && g.distance <= 1.01
        // Compare the strike itself. Her trait has tests of its own.
        p.flow = 0
        g.step(swing ? tap(key) : { ...idle(), x: 1 })
        if (g.log.length > pushes.length) pushes.push(q.pushX)
      }
      const move = roster[hero].moves[key]
      const label = hero + ' ' + move
      assert.equal(g.log[0].damage, moves[move].power, label)
      // A heavy kick already makes that room by itself.
      assert.ok(pushes[2] > pushes[0] * 1.4 || pushes[0] > 0.2, label)
      for (let t = 0; t < 80; t++) g.step({ ...idle(), x: 1 })
      p.flow = 0
      g.step(tap(key))
      for (let t = 0; t < moves[move].start; t++) g.step(idle())
      assert.equal(q.pushX, pushes[0], label)
      assert.equal(g.log.at(-1).damage, moves[move].power, label)
    }
})
test('the CPU varies openers against neutral and both guard heights across all schools', () => {
  for (const rival of identities)
    for (const difficulty of ['rookie', 'rival', 'veteran', 'ace'])
      for (const input of [idle(), guard, { ...guard, z: -1 }]) {
        for (const seed of [5, 17, 18, 48]) {
          const g = new Fight({ hero: 'kaia', rival, mode: 'versus', difficulty, seed, rounds: 1 })
          g.skipIntro()
          let last,
            streak = 0
          const openers = new Set()
          for (let tick = 0; tick < 1500 && g.phase === 'fight'; tick++) {
            g.step(input)
            for (const c of g.cues)
              if (c.event === 'strike' && c.side === 1 && c.chain?.length === 1) {
                openers.add(c.move)
                streak = c.move === last ? streak + 1 : 1
                last = c.move
                assert.ok(streak <= 2, [rival, difficulty, seed, last].join(' '))
              }
            g.cues.length = 0
          }
          // A plain guard may hold off a Rookie for a whole round.
          const kind = difficulty === 'rookie' && input.block && !input.z
          assert.ok(openers.size >= 2, [rival, difficulty, seed].join(' '))
          assert.ok(kind || g.scored[1] > 0, [rival, difficulty, seed].join(' '))
        }
      }
})

// Counted one fighter at a time, so a good trick of one can't hide among five.
for (const hero of identities)
  test(`one string over and over stops working for ${roster[hero].name}`, () => {
    for (const level of ['rival', 'ace']) {
      let wins = 0,
        matches = 0
      for (const [, string] of roster[hero].routes.slice(-2)) {
        const row = rehearsed(hero, string, 2, level)
        wins += row.wins
        matches += row.matches
      }
      assert.ok(wins < matches / 2, `${level} ${wins}/${matches}`)
    }
  })
test('a small lead is not enough to run away with', () => {
  for (const level of ['rival', 'veteran', 'ace']) {
    let kept = 0,
      matches = 0
    for (const hero of identities)
      for (const rival of identities)
        for (const seed of [77, 4021]) {
          const g = new Fight({ hero, rival, mode: 'versus', difficulty: level, seed, rounds: 1 })
          g.skipIntro()
          const p = g.players[0]
          g.players[1].health -= 150
          // Backs away, and around the rim once it runs out of floor.
          while (g.phase === 'fight') {
            const io = { ...idle(), x: -1, z: Math.hypot(p.x, p.z) > 3 ? 1 : 0 }
            if (p.ready && g.distance < 2 && !(g.beat % 20)) io.dash = true
            g.step(io)
            g.cues.length = 0
          }
          kept += Number(g.players[0].health > g.players[1].health)
          matches++
        }
    assert.ok(kept < matches / 4, `${level} ${kept}/${matches}`)
  }
})
test('a low and a mid that take turns are read like one blow over and over', () => {
  for (const level of ['rival', 'veteran', 'ace']) {
    let wins = 0
    for (const hero of identities) wins += turns(hero, lowAndMid[hero], 1, level).wins
    assert.ok(wins <= 9, `${level} ${wins}/36`)
  }
})
test('a signature takes half the bar, in the open and at the end of a string', () => {
  for (const hero of identities) {
    const open = duel(hero)
    open.players[0].power = 100
    open.step(tap('X'))
    assert.equal(open.players[0].power, 50, hero)
    const g = duel(hero)
    const string = roster[hero].routes.at(-1)[1]
    const p = g.players[0]
    for (let t = 0, at = 0; t < 400 && !moves[p.action]?.special; t++) {
      p.power = 100
      const due = at < string.length && !p.buffer.length && (at ? p.connected : true)
      g.step(due ? tap(string[at++]) : idle())
    }
    assert.ok(moves[p.action].special, hero)
    assert.equal(p.power, 50, hero)
  }
})
// Somebody who only holds a guard up and answers each block with one string.
test('hiding behind a guard does not beat the two hardest rivals', () => {
  const string = { kaia: 'AADAB', elara: 'ADABD', rumi: 'AAC', zuri: 'ABD', veyra: 'AAB', tara: 'AAD' }
  for (const level of ['veteran', 'ace']) {
    let wins = 0,
      matches = 0
    for (const hero of identities)
      for (const rival of identities)
        for (const seed of [911, 4243]) {
          const g = new Fight({ hero, rival, mode: 'versus', difficulty: level, seed, rounds: 1 })
          g.skipIntro()
          const p = g.players[0]
          let at = 0,
            blocked = false
          for (let t = 0; t < 4200 && g.phase === 'fight'; t++) {
            let input = guard
            if (isAttack(p.action)) {
              const on = p.connected && p.canChain && !p.blocked && !p.buffer.length
              input = on && at < string[hero].length ? tap(string[hero][at++]) : idle()
            } else if (p.action === 'block') blocked = true
            else if (p.ready && blocked) {
              blocked = false
              if (g.distance < 1.25) {
                at = 1
                input = tap('A')
              }
            }
            g.step(input)
            g.cues.length = 0
          }
          wins += g.players[0].health > g.players[1].health ? 1 : 0
          matches++
        }
    assert.ok(wins < matches * (level === 'ace' ? 0.5 : 0.6), `${level} ${wins}/${matches}`)
  }
})
test('a signature that meets a guard can be punished', () => {
  for (const hero of identities)
    for (const rival of identities) {
      const g = duel(hero, rival)
      const [p, q] = g.players
      p.power = 100
      g.step(tap('X'), guard)
      for (let t = 0; t < 90 && q.action !== 'block'; t++) g.step(idle(), guard)
      for (let t = 0; t < 90 && !q.ready; t++) g.step(idle(), guard)
      const before = p.health
      for (let t = 0; t < 26; t++) g.step(idle(), t ? idle() : tap('D'))
      assert.ok(p.health < before, `${rival} answers ${hero}`)
    }
})

test('wrong height explains a hit while throws and broken guards keep their own cues', () => {
  for (const [input, defense, event] of [
    [tap('C'), guard, 'wrongGuard'],
    [tap('B'), { ...guard, z: -1 }, 'wrongGuard'],
    [{ ...guard, buttons: ['A'] }, guard, 'grab'],
    [tap('X'), guard, 'shatter'],
  ]) {
    const g = duel('zuri')
    if (event === 'shatter') {
      g.players[0].power = 100
      g.players[1].strain = 99
      g.players[1].lastBlock = g.beat
    }
    g.step(input, defense)
    for (let n = 0; n < 23; n++) g.step(idle(), defense)
    assert.ok(g.cues.some((c) => c.event === event))
    assert.equal(
      g.cues.some((c) => c.event === 'wrongGuard'),
      event === 'wrongGuard',
    )
  }
})

test('strings, a new opener and a counter-hit all reset or avoid the repeat punish', () => {
  const g = duel('zuri')
  for (let t = 0; t < 80; t++) g.step(t === 0 ? tap('A', 'B', 'D') : idle(), guard)
  assert.deepEqual(
    g.log.map((h) => h.move),
    ['galopante', 'cabecada', 'armada'],
  )
  assert.ok(!g.cues.some((c) => c.event === 'opening'))
  const mix = duel('zuri')
  for (let t = 0; t < 95; t++)
    mix.step(t === 0 || t === 60 ? tap('B') : t === 32 ? tap('A') : idle(), guard)
  assert.deepEqual(
    mix.log.map((h) => h.move),
    ['cabecada', 'galopante', 'cabecada'],
  )
  assert.ok(!mix.cues.some((c) => c.event === 'opening'))
  const reverse = duel('zuri')
  for (let t = 0; t < 90; t++)
    reverse.step(
      t === 0 || t === 54 ? tap('B') : idle(),
      t === 24 ? tap('A') : t > 24 && t < 29 ? idle() : guard,
    )
  assert.deepEqual(
    reverse.log.map((h) => h.move),
    ['cabecada', 'jab', 'cabecada'],
  )
  assert.ok(!reverse.cues.some((c) => c.event === 'opening'))
})

test('a low strike cannot reset a falling rival after the third juggle hit', () => {
  for (const contacts of [2, 3]) {
    const g = duel('rumi')
    const [p, q] = g.players
    g.step(tap('C'))
    for (let i = 1; i < moves.shovel.start; i++) g.step(idle())
    q.enter('tumble')
    q.height = 0.075
    q.velocity = -0.01
    q.juggle = contacts
    g.step(idle())
    assert.equal(q.juggle, 3)
    assert.equal(p.connected, contacts === 2)
  }
})

test('a third rush makes room even at the rim', () => {
  const g = duel('zuri')
  const [p, q] = g.players
  p.x = LIMIT - 0.91
  q.x = LIMIT
  for (let t = 0; t < 120 && g.log.length < 3; t++) g.step(t % 10 ? idle() : tap('B'))
  assert.equal(g.log.length, 3)
  assert.ok(p.pushX < 0)
  for (let t = 0; t < 12; t++) g.step(idle())
  assert.ok(g.distance > 0.9)
})

test('both seats can block repeated normal openers at the right height', () => {
  for (const hero of identities)
    for (const side of [0, 1])
      for (const key of 'ABCD') {
        const g = duel(hero, hero)
        const p = g.players[side],
          q = g.players[1 - side]
        const move = roster[hero].moves[key]
        const defend = { ...guard, z: moves[move].level === 'low' ? -1 : 0 }
        for (let t = 0; t < 120 && g.log.length < 2; t++) {
          const input = p.ready ? tap(key) : idle()
          g.step(...(side ? [defend, input] : [input, defend]))
        }
        assert.ok(
          g.cues.some((c) => c.event === 'opening' && c.side === q.side),
          hero + ' ' + side + ' ' + move,
        )
        assert.equal(q.health, HP)
        assert.ok(p.damage - q.damage > moves[roster[hero].moves.A].start)
      }
})

test('after seeing the same kick string the CPU can duck the high follow-up', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const g = new Fight({ hero: 'elara', rival: 'kaia', mode: 'versus', difficulty: 'rival', seed })
    g.skipIntro()
    let attempts = 0
    for (let t = 0; t < 900 && g.phase === 'fight'; t++) {
      g.step(t % 12 === 0 ? tap('D') : { ...idle(), x: g.distance > 1 ? 1 : 0 })
      const [p, q] = g.players
      if (p.action !== 'round' || p.tick !== moves.round.start) continue
      attempts++
      if (attempts > 1 && g.distance <= moves.round.range && q.guarding && q.guardLow && !p.connected)
        return
    }
  }
  assert.fail('no high roundhouse was ducked in range')
})

test('ten seconds of corner pressure cannot break a correct guard in either seat', () => {
  for (const hero of identities)
    for (const rival of identities)
      for (const side of [0, 1])
        for (const pattern of ['A', 'B', 'C', 'D', 'AB', 'BD']) {
          const g = side ? duel(rival, hero) : duel(hero, rival)
          const [p, q] = [g.players[side], g.players[1 - side]]
          q.x = p.facing * LIMIT
          p.x = p.facing * (LIMIT - 0.92)
          const defend = { ...guard, z: pattern === 'C' ? -1 : 0 }
          for (let t = 0; t < 600; t++) {
            const input = t % 12 ? idle() : tap(pattern[(t / 12) % pattern.length])
            if (side) g.step(defend, input)
            else g.step(input, defend)
          }
          const label = [hero, rival, side, pattern].join(' ')
          assert.ok(g.log.length >= 12, label)
          assert.ok(
            g.log.every((h) => h.blocked && h.defense !== 'shatter'),
            label,
          )
          assert.equal(q.health, HP, label)
          if (pattern.length === 1) assert.ok(!q.guardAtRisk, label)
        }
})

test('one guard height never covers all attacks, even with a fresh meter', () => {
  for (const hero of identities)
    for (const [input, low, connects] of [
      [tap('A'), true, false], // duck a high
      [tap('C'), false, true],
      [{ ...tap('B'), x: 1 }, true, true], // every launcher is mid
      [{ ...tap('A'), block: true }, false, true],
      [{ ...tap('A'), block: true }, true, false],
    ]) {
      const g = duel(hero)
      const defend = { ...guard, z: low ? -1 : 0 }
      for (let i = 0; i < 60; i++) g.step(i ? idle() : input, defend)
      assert.equal(g.players[1].health < HP, connects, hero + ' ' + JSON.stringify(input))
    }
})

test('a signature can break red guard, and a timed defense still stops it', () => {
  for (const hero of identities)
    for (const strain of [0, 71, 72, 100])
      for (const defense of ['hold', 'perfect', 'parry']) {
        const g = duel(hero)
        const [p, q] = g.players
        p.power = 100
        q.strain = strain
        q.lastBlock = g.beat
        const start = moves[roster[hero].moves.X].start
        for (let t = 0; t <= start; t++) {
          const timed = defense === 'perfect' && t >= start - 2
          const parry = defense === 'parry' && t === start - 5
          const input = timed || defense === 'hold' ? guard : idle()
          g.step(t ? idle() : tap('X'), parry ? { ...guard, buttons: ['B'] } : input)
        }
        const broken = defense === 'hold' && (hero === 'tara' || strain >= 72)
        const outcome = defense === 'hold' ? (broken ? 'shatter' : undefined) : defense
        assert.equal(g.log[0]?.defense, outcome, [hero, strain, defense].join(' '))
        assert.equal(q.action, broken ? 'stagger' : 'block')
        assert.equal(q.health, defense === 'hold' ? HP - 25 : HP)
        assert.equal(p.power, 50)
        if (broken) assert.equal(q.strain, 0)
      }
})

test('all schools can earn a guard break with varied pressure and a signature', () => {
  for (const hero of identities) {
    const g = duel(hero)
    const [p, q] = g.players
    p.x = LIMIT - 0.92
    q.x = LIMIT
    let hits = 0
    for (let t = 0; t < 900 && q.action !== 'stagger'; t++) {
      const finish = p.power === 100 && q.guardAtRisk
      g.step(p.ready ? tap(finish ? 'X' : 'BD'[hits++ % 2]) : idle(), guard)
    }
    const last = g.log.at(-1)
    assert.ok(hits >= 8, hero)
    assert.equal(last?.move, roster[hero].moves.X, hero)
    assert.equal(last.defense, 'shatter', hero)
    assert.equal(q.health, HP - 25, hero)
    assert.equal(p.power, 50, hero)
  }
})

test('a 200 ms response punishes a close repeat but ordinary quick strikes stay safe', () => {
  for (const hero of identities)
    for (const rival of identities)
      for (const key of 'ABCD') {
        const g = duel(hero, rival)
        const [p, q] = g.players
        const defend = { ...guard, z: key === 'C' ? -1 : 0 }
        for (let t = 0; t < 120 && g.log.length < 2; t++) g.step(p.ready ? tap(key) : idle(), defend)
        assert.equal(q.health, HP)
        // Wait 12 frames after contact. The attacker guards at the first opportunity.
        for (let t = 0; t < 29 && g.log.length === 2; t++)
          g.step(guard, t < 12 ? defend : t === 12 ? tap('A') : idle())
        assert.ok(g.log[2]?.side === 1 && g.log[2].punish, [hero, rival, key].join(' '))
      }
  for (const hero of identities) {
    const g = duel(hero)
    g.step(tap('A'), guard)
    for (let t = 0; t < moves[roster[hero].moves.A].start; t++) g.step(t > 3 ? guard : idle(), guard)
    assert.ok(g.log[0]?.blocked)
    g.step(guard, tap('A'))
    for (let t = 0; t < 20; t++) g.step(guard, idle())
    assert.equal(g.log[1]?.blocked, true, hero)
  }
})

test('the same string for the third time running gives its last blow away', () => {
  for (const hero of identities) {
    const [, string] = roster[hero].routes.find(([, s]) => !s.includes('X'))
    const g = duel(hero)
    const [p, q] = g.players
    const openings = []
    for (let round = 0; round < 3; round++) {
      const landed = g.log.length
      let i = 0
      for (let t = 0; t < 200 && !(i === string.length && p.ready); t++) {
        const due = i < string.length && (i ? p.connected && !p.buffer.length && p.canChain : p.ready)
        const next = moves[p.route(string[i] ?? 'A')?.move ?? 'jab']
        const io = due ? tap(string[i++]) : idle()
        // Guard whatever is on its way at the right height.
        const coming = moves[p.action]?.level ?? next?.level
        g.step(io, { ...guard, z: coming === 'low' ? -1 : 0 })
        if (g.cues.some((c) => c.event === 'opening')) openings.push(round)
        g.cues.length = 0
      }
      assert.ok(g.log.length > landed, hero)
      for (let t = 0; t < 30; t++) g.step(idle(), guard)
      p.x = -0.46
      q.x = 0.46
      p.strain = q.strain = 0
    }
    assert.ok(openings.length && openings.every((n) => n === 2), hero + ' ' + openings)
  }
})

test('whoever lands from a guarded air strike is the one on the back foot', () => {
  const settle = (block) => {
    const g = duel('kaia')
    const [p] = g.players
    g.step({ ...idle(), jump: true }, guard)
    for (let t = 0; t < 90 && p.action !== 'landing'; t++)
      g.step(p.airTime > 12 && !p.usedAirMove ? tap('D') : idle(), block ? guard : idle())
    assert.equal(p.action, 'landing')
    assert.equal(g.log[0]?.blocked, block)
    return p.landingDelay
  }
  assert.ok(settle(true) >= settle(false) + 6)
})

test('a grab can be escaped for a little over a quarter of a second', () => {
  const late = (wait) => {
    const g = duel('tara')
    const [p, q] = g.players
    for (let t = 0; t < 40 && q.action !== 'caught'; t++)
      g.step(t ? idle() : { ...tap('A'), block: true }, idle())
    assert.equal(q.action, 'caught')
    for (let t = 0; t < wait; t++) g.step(idle(), idle())
    g.step(idle(), tap('A'))
    for (let t = 0; t < 60; t++) g.step(idle(), idle())
    assert.ok(p)
    return q.health === HP
  }
  assert.ok(late(1) && late(13))
  assert.ok(!late(19))
})

test('a perfect guard on a repeat keeps the same counter window and relieves pressure', () => {
  for (const timed of [false, true]) {
    const g = duel('zuri')
    const [p, q] = g.players
    for (let t = 0; t < 80 && g.log.length < 2; t++) {
      const waiting = timed && g.log.length === 1 && !(p.repeats && p.tick >= moves.cabecada.start - 3)
      g.step(p.ready ? tap('B') : idle(), waiting ? idle() : guard)
    }
    assert.equal(g.log[1]?.defense, timed ? 'perfect' : undefined)
    assert.equal(q.strain === 0, timed)
    for (let t = 0; t < 25 && g.log.length === 2; t++)
      g.step(guard, t < 12 ? guard : t === 12 ? tap('A') : idle())
    assert.ok(g.log[2]?.punish)
  }
})
