import { test } from 'node:test'
import assert from 'node:assert/strict'
import { shouted } from '../src/shout.ts'
import { Fight, idle } from '../src/sim/fight.ts'
import { Corner } from '../src/sim/opponent.ts'
import { hall } from '../src/sound.ts'
import { venues } from '../src/arenas.ts'

const game = () => new Fight({ hero: 'kaia', rival: 'elara', mode: 'duel', difficulty: 'rival', seed: 5 })

test('a word as tall as the fighters is kept for the blows that earn it', () => {
  const g = game()
  const hit = (more) => ({ event: 'hit', side: 0, beat: 0, move: 'jab', ...more })
  assert.equal(shouted(hit({ amount: 200 }), g), '')
  assert.equal(shouted(hit({ amount: 40, counter: true }), g), '')
  assert.equal(shouted(hit({ amount: 200, counter: true }), g), 'Counter')
  assert.equal(shouted({ event: 'punish', side: 0, beat: 0, amount: 40 }, g), '')
  assert.equal(shouted({ event: 'punish', side: 0, beat: 0, amount: 160 }, g), 'Punish')
  assert.equal(shouted({ event: 'shatter', side: 0, beat: 0 }, g), 'Guard break')
  assert.equal(shouted({ event: 'rim', side: 0, beat: 0 }, g), 'Ring shock')
  // The blow that ends it has the K.O. to say, and an ultimate has its own name.
  g.players[1].health = 0
  assert.equal(shouted(hit({ amount: 200, counter: true }), g), '')
  g.players[1].health = 500
  g.sequence = { kind: 'ultimate', side: 0, tick: 0, stage: -1, pending: 0 }
  assert.equal(shouted(hit({ amount: 200, counter: true }), g), '')
})

test('two strong fighters hear one of them every few seconds, not every blow', () => {
  let words = 0,
    hits = 0,
    ticks = 0
  for (let seed = 1; seed <= 12; seed++) {
    const g = new Fight({ hero: 'rumi', rival: 'tara', mode: 'duel', difficulty: 'ace', seed })
    const corners = [new Corner('ace'), new Corner('ace')]
    for (let i = 0; g.phase !== 'result' && i < 30000; i++) {
      if (g.phase === 'intro') g.skipIntro()
      const live = g.phase === 'fight'
      g.step(...corners.map((c, side) => (live && !g.freeze ? c.think(g, side) : idle())))
      if (live) ticks++
      for (const cue of g.cues) {
        hits += Number(cue.event === 'hit')
        words += Number(!!shouted(cue, g))
      }
      g.cues.length = 0
    }
  }
  assert.ok(words > 0)
  assert.ok(ticks / 60 / words > 3.5, `one every ${(ticks / 60 / words).toFixed(1)} s`)
  assert.ok(words / hits < 0.3)
})

test('every arena rings in its own way and then falls silent', () => {
  const told = new Set()
  for (const venue of venues) {
    const left = hall(venue, 8000, 0),
      right = hall(venue, 8000, 1)
    const power = (from, to) => left.slice(from, to).reduce((a, v) => a + v * v, 0) / (to - from)
    assert.ok(left.every(Number.isFinite) && right.every(Number.isFinite))
    const tail = Math.floor(left.length * 0.9)
    assert.ok(power(tail, left.length) < power(0, left.length >> 2) * 0.01, venue)
    assert.notDeepEqual(left, right)
    told.add(left.length + ':' + left[400].toFixed(6))
  }
  assert.equal(told.size, venues.length)
})
