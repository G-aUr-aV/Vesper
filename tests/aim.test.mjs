import test from 'node:test'
import assert from 'node:assert/strict'
import { identities, moves, reaction, roster } from '../src/sim/moves.ts'
import { correction, hand } from '../src/render/limbs.ts'
import { dyeFor, dyes } from '../src/progress.ts'

test('a blow for the head is thrown at the head in front of it, tall or crouched', () => {
  for (const id of identities)
    for (const move of Object.values(roster[id].moves)) {
      if (moves[move].level === 'low' || reaction(move) === 'body') {
        assert.equal(correction(move, 1.1), 0, `${move} is not for the head`)
        continue
      }
      // Lower for somebody in a crouch, higher for somebody tall, and never so
      // far off its line that the joint has to break to get there.
      const low = correction(move, 1.15),
        high = correction(move, 1.6)
      assert.ok(low <= high && low >= -0.3 && high <= 0.25, `${move} bends ${low} to ${high}`)
      assert.ok(low < 0 || move === 'compass', `${move} passes over a crouch`)
      assert.ok(hand[move], `${move} has nothing to hit with`)
    }
})

test('blows that come down are taken on the crown, and ones that rise on the chin', () => {
  for (const move of ['axe', 'hammer', 'nightfall']) assert.equal(reaction(move), 'crown')
  assert.equal(reaction('upper'), 'chin')
})

test('nobody is offered a dye she is already wearing', () => {
  for (const id of identities) {
    const names = dyes.map((_, i) => dyeFor(id, i)[0])
    assert.equal(new Set(names).size, dyes.length)
  }
  assert.equal(dyeFor('veyra', 2)[0], 'Scarlet')
  assert.equal(dyeFor('tara', 3)[0], 'Glacier')
  assert.equal(dyeFor('kaia', 2)[0], 'Orchid')
})
