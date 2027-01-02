import test from 'node:test'
import assert from 'node:assert/strict'
import { Fight, idle } from '../src/sim/fight.ts'
import { Coach, Course, learned, skills, steps } from '../src/lesson.ts'
import { identities, roster } from '../src/sim/moves.ts'

// A willing beginner who does what the card says, a little late.
function beginner(c, g, s) {
  const pad = idle()
  const [p, q] = g.players
  const id = c.step.id
  if (c.praise) return pad
  if (s.at !== c.at) Object.assign(s, { at: c.at, wait: 30, k: 0 })
  if (s.wait-- > 0) return pad
  const close = () => {
    if (g.distance <= 0.98) return true
    pad.x = 1
    return false
  }
  if (id === 'walk') pad.x = 1
  else if (id === 'guard') pad.block = true
  else if (id === 'low') Object.assign(pad, { block: true, z: -1 })
  else if (id === 'string') {
    const keys = roster[c.hero].routes[0][1]
    if (s.k === 0 && (!close() || !p.ready)) return pad
    pad.buttons.push(keys[s.k++])
    s.wait = 12
    if (s.k === keys.length) Object.assign(s, { k: 0, wait: 90 })
  } else if (id === 'answer') {
    const open = c.ask(g)[0] === 'A'
    pad.block = !open
    if (open && !s.k++) pad.buttons.push('A')
    if (!open) s.k = 0
  } else if (id === 'throw') {
    if (!close()) return pad
    pad.block = true
    if (p.ready) {
      pad.buttons.push('A')
      s.wait = 50
    }
  } else if (id === 'surge') {
    if (!s.k) {
      if (!close() || !p.ready) return pad
      pad.buttons.push('D')
      s.k = 1
    } else if (s.k === 1) {
      if (p.connected && p.canChain)
        Object.assign(pad, { dash: true, x: 1 }) && Object.assign(s, { k: 2, wait: 3 })
      else if (p.action === 'ready' && p.tick > 20) s.k = 0
    } else {
      pad.buttons.push('A')
      Object.assign(s, { k: 0, wait: 60 })
    }
  } else if (id === 'break' && p.beaten && p.reeling > 5) {
    Object.assign(pad, { block: true, dash: true })
    s.wait = 20
  } else if (id === 'art' && close() && p.ready) {
    Object.assign(pad, { block: true })
    pad.buttons.push('X')
    s.wait = 90
  }
  return pad
}
const lab = (hero, rival) => new Fight({ hero, rival, mode: 'lab', difficulty: 'rookie', seed: 5 })

test('the first lesson can be finished by every fighter against every partner', () => {
  for (const hero of identities)
    for (const rival of identities) {
      const g = lab(hero, rival)
      const c = new Course(hero, rival)
      const state = {}
      let seconds = 0
      while (!c.done && seconds < 120) {
        seconds += 1 / c.pace / 60
        c.run(g, beginner(c, g, state))
        g.cues.length = 0
      }
      assert.ok(c.done, `${hero} against ${rival} is stuck on ${c.step.title}`)
      assert.ok(seconds < 50, `${hero} against ${rival} took ${seconds.toFixed(0)} s`)
      assert.equal(c.skipped, 0)
    }
})
test('doing nothing never finishes a step, and every step can be skipped', () => {
  const g = lab('kaia', 'tara')
  const c = new Course('kaia', 'tara')
  for (let at = 0; at < steps.length; at++) {
    for (let t = 0; t < 700; t++) c.run(g, idle())
    assert.equal(c.at, at)
    assert.equal(c.praise, 0)
    assert.ok(c.text.length > 8)
    c.skip(g)
  }
  assert.ok(c.done)
  assert.equal(c.skipped, steps.length)
})
test('the partner asks for the right guard, and a slip gets a plain word of advice', () => {
  const g = lab('rumi', 'veyra')
  const c = new Course('rumi', 'veyra')
  c.at = 3
  const before = c.text
  for (let t = 0; t < 400 && !c.slipping; t++) c.run(g, { ...idle(), block: true })
  assert.match(c.text, /low/)
  assert.notEqual(c.text, before)
  assert.equal(c.count, 0)
  for (let t = 0; t < 900 && !c.praise; t++) c.run(g, { ...idle(), block: true, z: -1 })
  assert.ok(c.praise)
})

const memory = () => {
  const box = new Map()
  globalThis.localStorage = {
    getItem: (k) => box.get(k) ?? null,
    setItem: (k, v) => box.set(k, String(v)),
  }
  return box
}
// Three knocks at an open player, then quiet, until the coach speaks.
const beat = (coach, g, cue, times, ticks = 1) => {
  for (let i = 0; i < times; i++) coach.watch(g, [cue])
  g.beat += ticks
  coach.watch(g, [])
}
test('the coach names what a fight is missing and stops once it has been learned', () => {
  memory()
  const g = new Fight({ hero: 'kaia', rival: 'elara', mode: 'versus', difficulty: 'rookie', seed: 1 })
  g.start()
  g.phase = 'fight'
  g.beat = 400
  const coach = new Coach()
  coach.start()
  beat(coach, g, { event: 'hit', side: 1, move: 'jab' }, 7)
  assert.equal(coach.current, 'guard')
  assert.match(coach.text, /\[G\]/)
  // Doing it clears the line at once.
  beat(coach, g, { event: 'clash', side: 1, move: 'jab' }, learned)
  assert.equal(coach.current, null)
  g.beat += 1000
  beat(coach, g, { event: 'hit', side: 1, move: 'jab' }, 20)
  assert.notEqual(coach.current, 'guard')
  assert.equal(new Coach().known.guard, learned)
})
test('the coach says so when the same string keeps being guarded', () => {
  memory()
  const g = new Fight({ hero: 'kaia', rival: 'rumi', difficulty: 'rival', mode: 'versus', seed: 3 })
  g.skipIntro()
  g.beat = 1000
  const coach = new Coach()
  coach.start()
  coach.known.throw = learned
  const into = (chain, event) => ({ event, side: 0, move: 'cross', chain })
  for (const chain of ['AB', 'AB', 'CD', 'AB', 'AB']) coach.watch(g, [into(chain, 'clash')])
  assert.equal(coach.current, null)
  coach.watch(g, [into('AB', 'clash')])
  assert.equal(coach.current, 'vary')
  coach.watch(g, [into('CD', 'hit')])
  assert.equal(coach.known.vary, 1)
  coach.watch(g, [])
  assert.equal(coach.current, null)
})
test('a hint that is ignored gives up, and broken storage starts a fresh coach', () => {
  const box = memory()
  let shown = 0
  for (let match = 0; match < 12; match++) {
    const g = new Fight({ hero: 'zuri', rival: 'tara', mode: 'versus', difficulty: 'ace', seed: match })
    g.start()
    g.phase = 'fight'
    g.beat = 400
    const coach = new Coach()
    coach.start()
    for (let i = 0; i < 6; i++) {
      for (let n = 0; n < 6; n++) coach.watch(g, [{ event: 'clash', side: 0, move: 'jab' }])
      if (coach.current === 'throw') shown++
      // Long enough for the line to leave and the pause after it to pass.
      for (let n = 0; n < 4; n++) {
        g.beat += 400
        coach.watch(g, [])
      }
    }
  }
  assert.equal(shown, 4)
  for (const junk of ['{', '[]', '{"known":{"guard":99,"low":"x"},"shown":null}']) {
    box.set('vesper.coach.1', junk)
    const coach = new Coach()
    for (const s of skills) assert.ok(coach.known[s] >= 0 && coach.known[s] <= learned)
  }
})
