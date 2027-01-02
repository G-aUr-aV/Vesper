import test from 'node:test'
import assert from 'node:assert/strict'
import { Fight, HALF, HP, LIMIT, idle, scaling } from '../src/sim/fight.ts'
import { Rollback, netStep, onlineFight } from '../src/net/rollback.ts'
import { crushes, identities, moves, roster } from '../src/sim/moves.ts'

const guard = { ...idle(), block: true }
const tap = (...buttons) => ({ ...idle(), buttons })
const dash = { ...idle(), x: 1, dash: true }
const escape = { ...idle(), block: true, dash: true }
function ring(hero, rival = 'kaia', gap = 0.92) {
  const g = new Fight({ hero, rival, mode: 'duel', difficulty: 'rival', seed: 2 })
  g.skipIntro()
  g.players[0].x = -gap / 2
  g.players[1].x = gap / 2
  g.cues.length = 0
  return g
}
// Plays two scripts of { tick: input } and keeps every cue with its tick.
function play(g, ticks, mine = {}, theirs = {}, each) {
  const seen = []
  for (let t = 0; t < ticks; t++) {
    g.step(mine[t] ?? mine.hold ?? idle(), theirs[t] ?? theirs.hold ?? idle())
    for (const c of g.cues.splice(0)) seen.push({ ...c, t })
    each?.(t)
  }
  return seen
}
const named = (cues, event, side) =>
  cues.filter((c) => c.event === event && (side == null || c.side === side))

test('neither seat has an edge: swapping the two players swaps the whole fight', () => {
  let s = 91
  const random = () => (s = (s * 16807) % 2147483647) / 2147483647
  const keys = ['A', 'B', 'C', 'D', 'X']
  for (const [i, id] of identities.entries()) {
    const other = identities[(i + 2) % 6]
    const reel = []
    let hold = [idle(), idle()]
    for (let t = 0; t < 1500; t++) {
      if (t % 9 === 0)
        hold = hold.map(() => ({
          ...idle(),
          x: Math.round(random() * 2.4 - 0.9),
          z: Math.round(random() * 2 - 1),
          block: random() < 0.24,
        }))
      reel.push(
        hold.map((h) => ({
          ...h,
          buttons: random() < 0.07 ? [keys[Math.floor(random() * 5)]] : [],
          dash: random() < 0.025,
          jump: random() < 0.008,
        })),
      )
    }
    const a = ring(id, other, 1.3),
      b = ring(other, id, 1.3)
    const flip = (input) => ({ ...input, x: -input.x })
    for (const [t, [mine, theirs]] of reel.entries()) {
      a.step(mine, theirs)
      b.step(flip(theirs), flip(mine))
      for (const side of [0, 1]) {
        const p = a.players[side],
          q = b.players[1 - side]
        const spot = `${id} v ${other}, tick ${t}`
        assert.equal(p.action, q.action, spot)
        assert.equal(p.health, q.health, spot)
        assert.equal(p.power, q.power, spot)
        assert.ok(Math.abs(p.x + q.x) < 1e-6 && Math.abs(p.z - q.z) < 1e-6, spot)
      }
    }
    assert.ok(a.log.length >= 8, `${id} only traded ${a.log.length}`)
  }
})

test('every dash can grow into the school’s own rush strike, with a plain heavy still a tap away', () => {
  assert.equal(new Set(identities.map((id) => roster[id].rush)).size, 6)
  for (const id of identities) {
    const g = ring(id, 'kaia', 2)
    const cues = play(g, 70, { 0: dash, 6: tap('D') })
    assert.equal(g.log[0]?.move, roster[id].rush, id)
    assert.equal(named(cues, 'hit', 0).length, 1, id)
    const plain = ring(id)
    play(plain, 50, { 0: tap('D') })
    assert.equal(plain.log[0]?.move, roster[id].moves.D, id)
    // A committed charge that gets blocked has to be worth waiting for.
    const m = moves[roster[id].rush]
    const risky = ring(id, 'kaia', 2)
    let free = 0
    play(risky, 90, { 0: dash, 6: tap('D') }, { hold: { ...guard, z: m.level === 'low' ? -1 : 0 } }, () => {
      const [p, q] = risky.players
      if (risky.log.length && q.action === 'guard' && p.action === roster[id].rush) free++
    })
    assert.ok(risky.log[0]?.blocked, id)
    assert.ok(free >= 6, `${id} recovered after only ${free}`)
  }
})

test('Surge spends half a bar to turn one landed strike into a second string', () => {
  for (const id of identities) {
    const g = ring(id, 'elara')
    const [p, q] = g.players
    const string = roster[id].routes[0][1]
    p.power = HALF
    // The follow-up is mashed during the run-in. It waits for the target.
    const cues = play(g, 120, {
      0: tap('D'),
      20: dash,
      27: tap(string[0]),
      42: tap(string[1]),
      55: tap(string[2]),
    })
    assert.equal(named(cues, 'surge', 0).length, 1, id)
    assert.ok(p.hits >= 4, `${id} stopped at ${p.hits}`)
    assert.ok(q.health < HP)
    // Without the meter, the same press is only a dash after recovery.
    const dry = ring(id, 'elara')
    dry.players[0].power = HALF - 30
    assert.equal(named(play(dry, 90, { 0: tap('D'), 20: dash }), 'surge').length, 0, id)
  }
  // It has to touch something, and a signature is always the last word.
  const air = ring('kaia', 'elara', 3)
  air.players[0].power = 100
  assert.equal(named(play(air, 60, { 0: tap('D'), 20: dash }), 'surge').length, 0)
  const art = ring('rumi', 'elara')
  art.players[0].power = 100
  assert.equal(named(play(art, 90, { 0: tap('X'), 24: dash, 30: dash, 36: dash }), 'surge').length, 0)
})

test('a surge on guard keeps the initiative without opening the guard', () => {
  const g = ring('kaia', 'elara')
  g.players[0].power = HALF
  const cues = play(g, 80, { 0: tap('D'), 20: dash, 30: tap('A') }, { hold: guard })
  assert.equal(named(cues, 'surge', 0).length, 1)
  assert.ok(g.log.length >= 2 && g.log.every((h) => h.blocked))
  assert.ok(g.players[1].health > HP - 60)
})

test('Break ends a combo for half a bar, and a rival who waits for it gets a free hit', () => {
  for (const id of identities) {
    const g = ring('kaia', id)
    const [p, q] = g.players
    q.power = HALF
    const cues = play(g, 74, { 0: tap('A'), 13: tap('A'), 26: tap('D'), 39: tap('A') }, { 18: escape })
    assert.equal(named(cues, 'burst', 1).length, 1, id)
    assert.ok(q.power < HALF, id)
    assert.ok(g.log.filter((h) => h.side === 0).length <= 2, id)
    assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > 1.3, id + ' stayed close')
    // The shock itself never costs health.
    assert.equal(p.health, HP, id)
  }
  // Stop the string early, guard the shock, and the spender is wide open.
  const bait = ring('kaia', 'elara')
  const [p, q] = bait.players
  q.power = HALF
  // Guard goes up a moment after the jab. Any sooner and the two are a throw.
  const mine = { 0: tap('A'), 1: idle(), 2: idle(), 3: idle(), 4: idle(), hold: guard },
    theirs = {}
  let free = false
  const cues = play(bait, 90, mine, theirs, (t) => {
    if (q.action === 'hurt' && q.damage - q.tick === 6) theirs[t + 1] = escape
    if (!free && p.action === 'guard' && q.action === 'burst' && q.blocked) {
      free = true
      mine[t + 1] = tap('D')
    }
  })
  assert.equal(named(cues, 'burst', 1).length, 1)
  assert.ok(free, 'the shock was never guarded')
  assert.ok(
    bait.log.some((h) => h.move === 'round' && !h.blocked),
    JSON.stringify(bait.log),
  )
  // Without the meter nothing happens.
  const dry = ring('kaia', 'elara')
  assert.equal(named(play(dry, 50, { 0: tap('A'), 13: tap('A') }, { 18: escape }), 'burst').length, 0)
})

test('catching a rival mid-swing with a crusher folds them once per combo', () => {
  const crushers = Object.keys(moves).filter(crushes)
  assert.ok(crushers.length >= 6)
  for (const move of crushers) {
    const hero = identities.find((id) => JSON.stringify(roster[id]).includes(`"${move}"`))
    const g = ring(hero, 'elara')
    const [p, q] = g.players
    const wait = moves[move].start
    p.enter(move)
    // Elara is committed to a kick of her own when it lands.
    const cues = play(g, 60, {}, { [Math.max(0, wait - 7)]: tap('D') })
    assert.equal(g.log[0]?.counter, true, move)
    assert.equal(named(cues, 'crumple', 0).length, 1, move)
    assert.ok(q.folded, move)
    // Long enough to start a string, never to fold her again. The follow-up
    // opens as soon as the fighter is back on guard.
    const back = ring(hero, 'elara')
    back.players[0].enter(move)
    const swing = { [Math.max(0, wait - 7)]: tap('D') }
    const string = roster[hero].routes[0][1]
    const more = []
    let at
    for (let t = 0; t < 110; t++) {
      if (at == null && back.players[1].folded && back.players[0].ready) at = t
      const key = t === at ? string[0] : t === at + 13 ? string[1] : undefined
      back.step(key ? tap(key) : idle(), swing[t] ?? idle())
      more.push(...back.cues.splice(0))
    }
    assert.equal(named(more, 'crumple', 0).length, 1, move)
    assert.ok(back.best >= 3, `${move} allowed no follow-up`)
    // The same strike on a rival who was only standing there does not.
    const calm = ring(hero, 'elara')
    calm.players[0].enter(move)
    assert.equal(named(play(calm, 60), 'crumple').length, 0, move)
  }
})

test('a heavy blow at the rim pins the rival to the light once per combo', () => {
  const at = (x, script, ticks = 60) => {
    const g = ring('kaia', 'elara')
    g.players[0].x = x - 0.9
    g.players[1].x = x
    return [g, play(g, ticks, script)]
  }
  const [g, cues] = at(LIMIT - 0.12, { 0: tap('D') })
  const shock = named(cues, 'rim')
  assert.equal(shock.length, 1)
  assert.equal(shock[0].side, 1)
  assert.ok(g.players[1].walled)
  // The same kick in open space is just a kick.
  assert.equal(named(at(0.4, { 0: tap('D') })[1], 'rim').length, 0)
  // A jab never rattles the ring.
  assert.equal(named(at(LIMIT - 0.12, { 0: tap('A') })[1], 'rim').length, 0)
  // A full string lands off the shock, and its kick cannot pin her there again.
  const [h, again] = at(LIMIT - 0.12, { 0: tap('D'), 58: tap('A'), 70: tap('B'), 84: tap('D') }, 160)
  assert.deepEqual(
    h.log.map((hit) => hit.move),
    ['round', 'jab', 'cross', 'round'],
  )
  assert.equal(h.best, 4)
  assert.equal(named(again, 'rim').length, 1)
})

test('long strings pay less per link and a signature finish keeps its bite', () => {
  assert.equal(scaling(1), 1)
  for (let n = 2; n < 20; n++) {
    assert.ok(scaling(n + 1) <= scaling(n))
    assert.ok(scaling(n, true) >= 0.5 && scaling(n) >= 0.25)
  }
})

test('Redshift stokes an ember with each clean hit and one blow puts them all out', () => {
  const g = ring('kaia', 'elara')
  const [p] = g.players
  play(g, 50, { 0: tap('A'), 13: tap('A'), 26: tap('D') })
  assert.equal(p.flow, 3)
  play(g, 60, {}, { 24: tap('A'), 36: tap('A') })
  play(g, 40, { 0: { ...idle(), x: 1 } }, { 4: tap('B') })
  if (g.log.some((h) => h.side === 1 && !h.blocked)) assert.equal(p.flow, 0)
  const cool = ring('kaia', 'elara')
  play(cool, 220, { 0: tap('A') })
  assert.equal(cool.players[0].flow, 0)
})

test('Afterglow rewards a kick at the end of its reach, not one thrown up close', () => {
  const damage = (gap) => {
    const g = ring('elara', 'kaia', gap)
    play(g, 60, { 0: tap('D') })
    return g.log[0]?.damage ?? 0
  }
  const near = damage(0.9),
    tip = Math.max(...[1.1, 1.15, 1.2, 1.25, 1.3, 1.35, 1.4].map(damage))
  assert.equal(near, moves.side.power)
  assert.equal(tip, Math.round(moves.side.power * 1.25))
})

test('Sugar step slips a jab on the way in and arms the next punch', () => {
  const g = ring('rumi', 'kaia', 1.15)
  const cues = play(g, 50, { 4: dash, 13: tap('B') }, { 0: tap('A') })
  assert.equal(named(cues, 'hit', 1).length, 0)
  const counter = g.log.find((h) => h.side === 0)
  assert.ok(counter)
  const plain = ring('rumi', 'kaia', 0.92)
  play(plain, 40, { 0: tap('B') })
  assert.ok(counter.damage > plain.log[0].damage)
})

test('Ginga turns a near miss into a guaranteed counter-hit', () => {
  const g = ring('zuri', 'kaia', 1.08)
  const side = { ...idle(), z: 1, dash: true }
  const cues = play(g, 70, { 4: side, 19: tap('B') }, { 0: tap('B') })
  assert.ok(named(cues, 'trait', 0).length >= 1)
  const reply = g.log.find((h) => h.side === 0)
  assert.ok(reply?.counter, JSON.stringify(g.log))
})

test('Petals are earned by timing and spent on the next clean hit', () => {
  const g = ring('veyra', 'kaia')
  const press = { ...idle(), block: true, buttons: [] }
  // A perfect guard, then the punish that carries the petal.
  const start = moves.round.start
  play(
    g,
    start + 24,
    { [start - 2]: press, [start - 1]: press, [start]: press, [start + 1]: press },
    { 0: tap('D') },
  )
  assert.equal(g.players[0].flow, 1)
  const q = g.players[1]
  q.power = 60
  play(g, 40, { 0: tap('A') })
  const cut = g.log.find((h) => h.side === 0)
  assert.ok(cut && cut.damage > moves.chop.power * 1.3, JSON.stringify(g.log))
  // The same cut without the petal leaves the rival with more focus.
  const plain = ring('veyra', 'kaia')
  plain.players[1].power = 60
  play(plain, 40, { 0: tap('A') })
  assert.ok(q.power < plain.players[1].power)
  assert.equal(g.players[0].flow, 0)
})

test('Bastion carries Tara through one high or mid blow, never a low, and then has to recover', () => {
  const trade = (key, recharge = true) => {
    const g = ring('tara', 'kaia')
    if (!recharge) {
      g.players[0].flow = 0
      g.players[0].flowAt = g.beat
    }
    const m = moves[roster.kaia.moves[key]]
    const wait = Math.max(0, moves.elbow.start - m.start - 2)
    return [g, play(g, 50, { 0: tap('B') }, { [wait]: tap(key) })]
  }
  const [g, cues] = trade('A')
  assert.equal(named(cues, 'armor', 0).length, 1)
  assert.ok(g.players[0].health < HP && g.players[0].health > HP - moves.jab.power)
  assert.ok(g.log.some((h) => h.side === 0 && !h.blocked))
  assert.equal(named(trade('C')[1], 'armor').length, 0)
  assert.equal(named(trade('A', false)[1], 'armor').length, 0)
  play(g, 390)
  assert.equal(g.players[0].flow, 1)
})

test('a late packet rewinds and replays every new mechanic to the same state', () => {
  // Side 1 hears nothing for a few frames at a time, so surges, breaks and
  // rushes are all predicted wrong first and then corrected.
  const script = (side, t) => {
    const k = t % 150
    if (side)
      return k === 34 || k === 52 ? escape : k === 96 ? { ...dash, x: -1 } : k === 102 ? tap('D') : idle()
    return k === 0
      ? dash
      : k === 6 || k === 60
        ? tap('D')
        : k === 28 || k === 80
          ? dash
          : k === 90
            ? tap('A')
            : idle()
  }
  const all = new Set()
  for (const [hero, rival] of [
    ['kaia', 'tara'],
    ['zuri', 'veyra'],
    ['elara', 'rumi'],
  ]) {
    const peers = [new Rollback(hero, 0, false, rival), new Rollback(hero, 1, false, rival)]
    const seen = new Set()
    for (let t = 0; t < 900; t++) {
      for (const [side, me] of peers.entries()) {
        me.advance(() => script(side, me.head))
        for (const c of me.takeCues()) seen.add(c.event)
      }
      if (t % 5 === 4) {
        const mail = peers.map((me) => me.packet())
        peers[0].receive(mail[1])
        peers[1].receive(mail[0])
      }
    }
    // Once every packet has arrived, both screens hold the same fight.
    for (let i = 0; i < 3; i++) {
      const mail = peers.map((me) => me.packet())
      peers[0].receive(mail[1])
      peers[1].receive(mail[0])
      for (const [side, me] of peers.entries())
        if (me.head <= peers[1 - side].head) me.advance(() => script(side, me.head))
    }
    const [a, b] = peers
    assert.ok(a.rollbacks > 5 && b.rollbacks > 5)
    assert.equal(a.head, b.head)
    assert.ok(a.head > 300)
    assert.deepEqual(a.game.players, b.game.players)
    const replay = onlineFight(hero, rival)
    for (let i = 0; i < a.head; i++) netStep(replay, a.inputs[i], b.inputs[i])
    assert.deepEqual(replay.players, a.game.players)
    for (const c of seen) all.add(c)
  }
  for (const event of ['hit', 'surge', 'burst', 'trait']) assert.ok(all.has(event), event)
})

test('every named string holds from the first clean hit to the last', () => {
  for (const hero of identities)
    for (const [name, route] of roster[hero].routes)
      for (const delay of [6, 9, 12, 16]) {
        const g = new Fight({ hero, mode: 'lab', difficulty: 'rival', seed: 1 })
        // The rival holds guard the moment she is free to. She never is.
        const second = []
        for (let t = 0; t < 170; t++) {
          const key = t % delay === 0 ? route[t / delay] : undefined
          const n = g.log.length
          const q = g.players[1]
          if (n && n < route.length && !g.freeze && !q.beaten && q.action !== 'stagger') second.push(t)
          g.step(key ? tap(key) : idle())
        }
        const spot = `${hero} ${name} at ${delay}`
        assert.equal(g.log.length, route.length, spot)
        assert.deepEqual(second, [], spot)
        assert.equal(g.best, route.length, spot)
      }
})

test('the counter starts over when the rival had time to answer', () => {
  const g = ring('kaia', 'elara')
  play(g, 42, { 0: tap('A') })
  assert.equal(g.players[0].hits, 1)
  assert.ok(g.players[1].ready)
  g.players[0].x = -0.46
  g.players[1].x = 0.46
  play(g, 14, { 0: tap('B') })
  assert.equal(g.log.length, 2)
  assert.equal(g.players[0].hits, 1)
})
