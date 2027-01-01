import test from 'node:test'
import assert from 'node:assert/strict'
import { Fight, idle } from '../src/sim/fight.ts'
import { identities, star } from '../src/sim/moves.ts'
import { baseLook } from '../src/progress.ts'
import { Rollback } from '../src/net/rollback.ts'
import { Playback, Recorder, Shelf, onlineTape, pack, readTape, shelfKey, unpack } from '../src/replay.ts'

const setting = (kind = 'versus') => ({
  arena: 'neon',
  looks: [baseLook(), { coat: true, charm: false, dye: 2 }],
  billing: { kind },
  near: 0,
})
// Somebody with two thumbs, a stick that never rests and no plan.
function hand(seed) {
  let n = seed
  const r = () => (n = (Math.imul(n, 1103515245) + 12345) >>> 0) / 2 ** 32
  let x = 0,
    z = 0,
    block = false
  return () => {
    if (r() < 0.12) x = r() * 2 - 0.7
    if (r() < 0.05) z = r() * 2 - 1
    if (r() < 0.04) block = r() < 0.35
    const buttons = r() < 0.13 ? ['ABCDX'[Math.floor(r() * 5)]] : []
    return { x, z, block, dash: r() < 0.02, jump: r() < 0.008, buttons }
  }
}
function play(options, billing = options.mode) {
  const rec = new Recorder(options)
  const g = new Fight(rec.options)
  const one = hand(rec.options.seed),
    two = hand(rec.options.seed ^ 77)
  for (let i = 0; g.phase !== 'result'; i++) {
    assert.ok(i < 20000, 'a match that never ends')
    if (i === 30) {
      rec.skip()
      g.skipIntro()
    }
    g.step(...rec.take(one(), options.mode === 'duel' ? two() : idle()))
    g.cues.length = 0
  }
  return { g, tape: rec.finish(g, setting(billing), 1000) }
}
// Everything about a fight that anyone can see or that the next tick reads.
const state = (g) =>
  JSON.stringify({ ...g, options: 0, cues: 0, cpu: { ...g.cpu, policy: 0 }, players: g.players })

test('button words survive the tape, and damaged ones are refused', () => {
  const words = [0, 0, 0, 7, 7, 1 << 14, (1 << 14) | (1 << 26), 5 << 17, 5 << 17]
  assert.deepEqual(unpack(pack(words)), words)
  assert.ok(pack(Array(9000).fill(0)).length < 8)
  for (const bad of ['zzzzzzz', '0.0', '0.-4', '0.zzzz', '{', '0  0']) assert.equal(unpack(bad), null, bad)
  assert.equal(unpack((64).toString(36)), null, 'an axis that no stick can reach')
})

test('every kind of match plays back to the same last tick', () => {
  let seed = 41
  for (const hero of identities)
    for (const [rival, mode, more] of [
      [identities[(identities.indexOf(hero) + 1) % 6], 'versus', { rounds: 2, entrance: true }],
      [hero, 'duel', { rounds: 2 }],
      [star, 'versus', { rounds: 1, health: 640, meter: 33, style: 'hunter', difficulty: 'ace' }],
    ]) {
      const { g, tape } = play({ hero, rival, mode, difficulty: 'rival', seed: seed++, ...more })
      const film = new Playback(readTape(JSON.parse(JSON.stringify(tape))))
      assert.ok(film.true, [hero, rival, mode] + ' ended differently')
      film.seek(film.length)
      assert.equal(state(film.fight), state(g))
      assert.ok(tape.keys.join('').length < 60000, 'a tape of ' + tape.keys.join('').length)
    }
})

test('any moment looks the same however it is reached', () => {
  const { tape } = play({ hero: 'veyra', rival: 'tara', mode: 'versus', difficulty: 'ace', seed: 9 })
  const film = new Playback(tape)
  const straight = []
  for (film.seek(0); ; film.step()) {
    straight.push(state(film.fight))
    if (film.over) break
  }
  assert.equal(straight.length, film.length + 1)
  let n = 5
  for (let i = 0; i < 60; i++) {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0
    const at = n % (film.length + 1)
    film.seek(at)
    assert.equal(film.at, at)
    assert.equal(state(film.fight), straight[at], 'tick ' + at)
    // Half of the time, carry on from there as a viewer would.
    for (let j = 0; i % 2 && j < 90 && film.step(); j++)
      assert.equal(state(film.fight), straight[at + j + 1], 'on from ' + at)
  }
  film.seek(0)
  assert.ok(
    film.fight.cues.some((c) => c.event === 'bell'),
    'no opening bell',
  )
})

test('the moments are in order, apart, and include every knockout', () => {
  let arts = 0,
    combos = 0
  for (let seed = 1; seed <= 12; seed++) {
    const { tape } = play({ hero: 'kaia', rival: 'rumi', mode: 'duel', difficulty: 'rival', seed })
    const film = new Playback(tape)
    let knockouts = 0
    for (film.seek(0); film.step();) {
      knockouts += film.fight.cues.filter((c) => c.event === 'ko').length
      film.fight.cues.length = 0
    }
    assert.equal(film.marks.filter((m) => m.beat === 'ko').length, knockouts)
    assert.equal(film.marks.filter((m) => m.beat === 'round').length, film.fight.round)
    film.marks.forEach((m, i) => assert.ok(!i || m.at >= film.marks[i - 1].at))
    arts += film.marks.filter((m) => m.beat === 'art' || m.beat === 'ultimate').length
    combos += film.marks.filter((m) => m.beat === 'combo').length
    const takes = film.highlights()
    assert.ok(takes.length)
    takes.forEach((t, i) => {
      assert.ok(t.from < t.peak && t.peak < t.to && t.to <= film.length)
      assert.ok(!i || t.from > takes[i - 1].to)
    })
    const long = takes.reduce((n, t) => n + t.to - t.from, 0) / 60
    assert.ok(long > 3 && long < 32, long + ' seconds')
    if (knockouts) assert.ok(takes.some((t) => t.beat === 'ko'))
  }
  assert.ok(arts && combos, `${arts} signatures, ${combos} strings`)
})

test('an online match plays back from either seat', () => {
  const a = new Rollback('zuri', 0, false, 'elara'),
    b = new Rollback('zuri', 1, false, 'elara')
  const one = hand(3),
    two = hand(4)
  const line = []
  for (let i = 0; i < 14000 && !(a.done && b.done); i++) {
    a.advance(one)
    b.advance(two)
    // A few ticks on the wire, so both sides have to guess and go back.
    line.push([a.packet(), b.packet()])
    if (line.length > 4) {
      const [x, y] = line.shift()
      b.receive(x)
      a.receive(y)
    }
  }
  assert.ok(a.done && b.done && a.rollbacks)
  const { arena, looks } = setting()
  for (const sim of [a, b]) {
    const mine = sim.local.slice(0, sim.head),
      theirs = sim.remote.slice(0, sim.head)
    const tape = onlineTape(sim.game, sim.side ? [theirs, mine] : [mine, theirs], sim.side, {
      arena,
      looks,
    })
    const film = new Playback(readTape(JSON.parse(JSON.stringify(tape))))
    assert.ok(film.true)
    assert.equal(film.tape.seat, sim.side)
  }
})

test('a tape from other rules is noticed, and a broken one is dropped', () => {
  const { tape } = play({ hero: 'tara', rival: 'zuri', mode: 'versus', difficulty: 'rookie', seed: 21 })
  const other = structuredClone(tape)
  other.options.seed++
  assert.equal(new Playback(other).true, false)
  for (const spoil of [
    (t) => (t.options.hero = 'nobody'),
    (t) => (t.options.seed = 1.5),
    (t) => (t.arena = 'constructor'),
    (t) => (t.billing.kind = 'x'),
    (t) => (t.end.ticks = 1e9),
    (t) => delete t.end,
    (t) => (t.keys = [3]),
  ]) {
    const t = structuredClone(tape)
    spoil(t)
    assert.equal(readTape(t), null)
  }
  assert.equal(readTape(null), null)
  // Words that can't be read leave a tape that can't be true, not a crash.
  const torn = structuredClone(tape)
  torn.keys[0] = 'zzzzzzz'
  assert.equal(new Playback(readTape(torn)).true, false)
})

// A browser's own storage, which can run out.
function shelving(body) {
  const box = new Map()
  const store = { box, room: Infinity }
  globalThis.localStorage = {
    getItem: (k) => box.get(k) ?? null,
    setItem(k, v) {
      if (v.length > store.room) throw Error('full')
      box.set(k, v)
    },
  }
  try {
    body(store)
  } finally {
    delete globalThis.localStorage
  }
}

test('the shelf keeps the newest twelve, and as many as will fit', () => {
  shelving((store) => {
    const { tape } = play({ hero: 'elara', rival: 'kaia', mode: 'versus', difficulty: 'rookie', seed: 8 })
    const shelf = new Shelf()
    for (let i = 0; i < 15; i++) shelf.add({ ...tape, when: i })
    assert.deepEqual(
      new Shelf().tapes.map((t) => t.when),
      [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3],
    )
    shelf.remove(shelf.tapes[0])
    assert.equal(new Shelf().tapes[0].when, 13)
    store.room = JSON.stringify([tape]).length * 3.5
    shelf.add({ ...tape, when: 99 })
    assert.deepEqual(
      new Shelf().tapes.map((t) => t.when),
      [99, 13, 12],
    )
    store.box.set(shelfKey, '{"half')
    assert.equal(new Shelf().tapes.length, 0)
  })
})

test('the good parts are marked, named and few enough to find', () => {
  for (const seed of [4, 9, 15]) {
    const { tape } = play({ hero: 'rumi', rival: 'tara', mode: 'duel', difficulty: 'rival', seed })
    const p = new Playback(tape)
    const won = p.marks.filter((m) => m.beat === 'ko')
    assert.ok(p.marks.filter((m) => m.beat !== 'round').length <= 14)
    assert.ok(p.marks.every((m, i) => m.name && (!i || m.at >= p.marks[i - 1].at)))
    assert.equal(won.filter((m) => m.name === 'Wins the match').length <= 1, true)
    for (const m of won) assert.match(m.name, /^Wins (round [12]|the match)$/)
    assert.equal(p.pulse.length, Math.ceil(p.length / Playback.beat))
    assert.ok(p.pulse.flat().every((v) => v >= 0 && v <= 1))
    assert.deepEqual(p.pulse[0], [1, 1])
  }
})

test('a starred replay outlives the ones around it', () => {
  shelving(() => {
    const shelf = new Shelf()
    const { tape } = play({ hero: 'kaia', rival: 'zuri', mode: 'duel', difficulty: 'rival', seed: 2 })
    const like = (when) => ({ ...structuredClone(tape), when })
    shelf.add(like(1))
    assert.ok(shelf.keep(shelf.tapes[0]))
    for (let i = 2; i < 40; i++) shelf.add(like(i))
    assert.equal(shelf.tapes.length, Shelf.room + 1)
    assert.equal(new Shelf().tapes.at(-1).when, 1)
    assert.ok(new Shelf().tapes.at(-1).kept)
    // Let go of it and the next match pushes it off.
    assert.ok(shelf.keep(shelf.tapes.at(-1)))
    shelf.add(like(41))
    assert.ok(shelf.tapes.every((t) => t.when !== 1))
    for (let i = 0; i < Shelf.keeps; i++) {
      shelf.add(like(100 + i))
      assert.ok(shelf.keep(shelf.tapes[0]))
    }
    shelf.add(like(500))
    assert.equal(shelf.keep(shelf.tapes[0]), false)
    assert.ok(!shelf.tapes[0].kept)
  })
})
