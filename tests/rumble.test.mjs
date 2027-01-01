import assert from 'node:assert/strict'
import { test } from 'node:test'
import { feel, length, Rumble } from '../src/rumble.ts'
import { lastWord, lastWords } from '../src/lastword.ts'
import { Fight } from '../src/sim/fight.ts'
import { identities, star } from '../src/sim/moves.ts'

const hit = (amount, extra = {}) => ({ event: 'hit', side: 0, move: 'jab', amount, beat: 0, ...extra })
const motor = () => {
  const felt = []
  return { felt, vibrationActuator: { playEffect: async (kind, how) => felt.push({ kind, ...how }) } }
}
const withPhone = (run, more = {}) => {
  const felt = []
  const own = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  Object.defineProperty(globalThis, 'navigator', {
    configurable: true,
    value: { vibrate: (p) => felt.push(p) > 0, ...more },
  })
  try {
    run(felt)
  } finally {
    if (own) Object.defineProperty(globalThis, 'navigator', own)
    else delete globalThis.navigator
  }
}

test('a heavier blow is felt for longer, and taking one more than landing it', () => {
  const light = feel(hit(40), 1),
    heavy = feel(hit(150), 1)
  assert.ok(length(heavy) > length(light) + 15)
  assert.ok(heavy.deep > light.deep)
  for (const amount of [40, 90, 150]) assert.ok(length(feel(hit(amount), 1)) > length(feel(hit(amount), 0)))
  assert.ok(length(feel({ event: 'ko', side: 0, beat: 0 }, 1)) > length(heavy))
})
test('footwork, misses and bells stay quiet in the hand', () => {
  for (const event of [
    'foot',
    'dash',
    'jump',
    'land',
    'miss',
    'strike',
    'evade',
    'bell',
    'entrance',
    'end',
  ])
    for (const side of [0, 1]) assert.equal(feel({ event, side, beat: 0 }, side), null, event)
})
test('every pulse is something a phone and a controller can play', () => {
  const g = new Fight({ hero: 'kaia', rival: 'rumi', mode: 'versus', difficulty: 'ace' })
  const events = ['hit', 'clash', 'perfect', 'parry', 'tech', 'grab', 'echo', 'armor', 'surge', 'burst']
  events.push('crumple', 'shatter', 'rim', 'fall', 'ultimate', 'dusk', 'ko')
  for (const event of events)
    for (const side of [0, 1]) {
      const p = feel({ event, side: 0, move: 'jab', amount: 400, beat: g.beat }, side)
      if (!p) continue
      assert.ok(p.tap.every((n) => Number.isInteger(n) && n > 0) && p.tap.length % 2 === 1, event)
      assert.ok(length(p) <= 300 && p.weight > 0 && p.weight <= 1, event)
      for (const m of [p.deep, p.crisp]) assert.ok(m >= 0 && m <= 1, event)
    }
})
test('a light tap never cuts a heavy one short, and a heavier one always gets through', () => {
  withPhone((felt) => {
    const r = new Rumble(),
      hands = [{ side: 0, screen: true, pad: null }]
    r.now = 1000
    r.play([{ event: 'ko', side: 1, beat: 0 }], hands)
    r.now = 1050
    r.play([hit(40)], hands)
    assert.equal(felt.length, 1)
    r.now = 1400
    r.play([hit(40)], hands)
    assert.equal(felt.length, 2)
    r.now = 1401
    r.play([{ event: 'burst', side: 0, beat: 0 }], hands)
    assert.equal(felt.length, 3)
  })
})
test('the heaviest thing in a frame is the one that is felt', () => {
  withPhone((felt) => {
    const r = new Rumble()
    r.now = 0
    r.play([hit(40), { event: 'ko', side: 0, beat: 0 }, hit(40)], [{ side: 0, screen: true, pad: null }])
    assert.deepEqual(felt, [feel({ event: 'ko', side: 0, beat: 0 }, 0).tap])
  })
})
test('each controller feels its own side, and nothing is felt once it is switched off', () => {
  withPhone((felt) => {
    const r = new Rumble(),
      one = motor(),
      two = motor(),
      hands = [
        { side: 0, screen: true, pad: one },
        { side: 1, screen: false, pad: two },
      ]
    r.now = 0
    r.play([hit(150)], hands)
    assert.equal(felt.length, 0)
    assert.equal(one.felt.length, 1)
    assert.ok(two.felt[0].strongMagnitude > one.felt[0].strongMagnitude)
    r.on = false
    r.now = 5000
    r.play([hit(150)], hands)
    assert.equal(one.felt.length + two.felt.length, 2)
    r.on = true
    r.now = 9000
    r.play([hit(150)], [{ side: 0, screen: false, pad: null }])
    assert.equal(one.felt.length + two.felt.length + felt.length, 2)
  })
})
test('a phone nobody has touched yet is not asked to buzz', () => {
  const hands = [{ side: 0, screen: true, pad: null }]
  for (const [hasBeenActive, times] of [
    [false, 0],
    [true, 1],
  ])
    withPhone(
      (felt) => {
        new Rumble().play([hit(150)], hands)
        assert.equal(felt.length, times)
      },
      { userActivation: { hasBeenActive } },
    )
})
test('a phone or controller that refuses is let be', async () => {
  const r = new Rumble(),
    shy = { vibrationActuator: { playEffect: () => Promise.reject(new Error('no')) } },
    bare = {}
  r.now = 0
  r.play([hit(150)], [{ side: 0, screen: false, pad: shy }])
  r.now = 5000
  r.play([hit(150)], [{ side: 0, screen: false, pad: bare }])
  await new Promise((done) => setTimeout(done, 5))
  assert.equal(Rumble.able(false, [bare]), false)
  assert.equal(Rumble.able(false, [shy]), true)
})

test('every winner has two different last words for everyone she can beat', () => {
  const all = [...identities, star],
    seen = new Set()
  for (const one of all)
    for (const two of all) {
      if (one === star && two === star) continue
      const lines = lastWords[one][two]
      assert.equal(lines?.length, 2, one + ' over ' + two)
      for (const line of lines) {
        assert.ok(line.length <= 62, line)
        assert.match(line, /^[“A-Z].*[.!?]”?$/, line)
        assert.doesNotMatch(line, /['"–—]/, line)
        assert.ok(!seen.has(line), 'said twice: ' + line)
        seen.add(line)
      }
    }
})
test('the last word is hers, to the one she beat, and holds still', () => {
  const g = new Fight({ hero: 'tara', rival: 'zuri', mode: 'versus', difficulty: 'ace' })
  assert.equal(lastWord(g), '')
  g.result = 1
  const said = lastWord(g)
  assert.ok(lastWords.zuri.tara.includes(said))
  g.beat += 7
  assert.equal(lastWord(g), said)
  g.result = 0
  assert.ok(lastWords.tara.zuri.includes(lastWord(g)))
})
