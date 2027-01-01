import { test } from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { identities, moves, SLAM } from '../src/sim/moves.ts'
import { blink, eyes, lips, expression, slide, brow, mouthOf, onAtlas } from '../src/render/face.ts'
const calm = { action: 'ready', tick: 0, clock: 0 }

test('every state of a fight has a look that is on the sheet', () => {
  const states = [...Object.keys(moves), 'ready', 'guard', 'step', 'jump', 'land', 'roll', 'hurt', 'block']
  states.push('tumble', 'crumple', 'stagger', 'caught', 'down', 'fall', 'throw', 'burst', 'parry', 'win')
  states.push('intro', 'show')
  for (const id of identities)
    for (const action of states)
      for (let tick = 0; tick < 150; tick += 3)
        for (const voice of [0, 0.5, 1]) {
          const [lid, mouth] = expression(id, { ...calm, action, tick, clock: tick / 60, voice })
          assert.ok(eyes.includes(lid) && lips.includes(mouth), id + ' ' + action + ' ' + tick)
        }
})
test('a look moves the painting by whole tiles that stay on the sheet', () => {
  for (const id of identities)
    for (const [part, list, home, w, h] of [
      ['eyes', eyes, brow, 480, 176],
      ['lips', lips, mouthOf(id), 200, 120],
    ]) {
      assert.deepEqual(slide(id, part, 0), [0, 0, 0])
      const seen = new Set()
      for (let i = 1; i < list.length; i++) {
        const [u, v, on] = slide(id, part, i)
        const x = (u + onAtlas(home.x)) * 1024,
          y = (v + onAtlas(home.y)) * 1024
        assert.equal(on, 1)
        assert.ok(x >= 0 && y >= 0 && x + w <= 1024 && y + h <= 1024, id + ' ' + list[i])
        seen.add(Math.round(x) + ',' + Math.round(y))
      }
      assert.equal(seen.size, list.length - 1)
    }
})
test('a blink is short, and comes every few seconds', () => {
  for (const id of identities) {
    let shut = 0,
      starts = 0,
      was = null
    for (let i = 0; i < 60 * 60; i++) {
      const now = blink(id, i / 60)
      if (now) shut++
      if (now && !was) starts++
      was = now
    }
    assert.ok(starts >= 15 && starts <= 32, id + ' blinks ' + starts + ' times a minute')
    assert.ok(shut / starts < 12)
  }
})
test('a knocked-out fighter keeps her eyes shut until the picture changes', () => {
  for (const id of identities)
    for (let tick = SLAM.fall + 4; tick < 400; tick += 7)
      assert.deepEqual(expression(id, { ...calm, action: 'fall', tick, clock: tick / 60 }), [
        'out',
        'slack',
      ])
})
test('each face sheet is a square of the size the shader expects', async () => {
  for (const id of identities) {
    const { width, height, format } = await sharp('public/art/' + id + '-face.webp').metadata()
    assert.deepEqual([width, height, format], [1024, 1024, 'webp'])
  }
})
