import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three/webgpu'
import { Flares, isTurn } from '../src/render/flares.ts'
import { Fight, HP, idle } from '../src/sim/fight.ts'
import { Corner } from '../src/sim/opponent.ts'
import { identities } from '../src/sim/moves.ts'
import { standing } from '../src/render/pose.ts'
import { rig } from '../tools/rig.mjs'

const camera = new T.PerspectiveCamera(25, 16 / 9, 0.1, 100)
camera.position.set(0, 1.2, 6)
camera.updateMatrixWorld(true)
// The same routing the stage uses, without a screen behind it.
function show(fx, game, pair, cues) {
  for (const c of cues) {
    if (c.event === 'hit' || c.event === 'clash') fx.hit(c, pair, false, game.players[1 - c.side].impact)
    else if (isTurn(c.event))
      fx.turn(c.event, pair[c.event === 'crumple' ? 1 - c.side : c.side], game.players[c.side].yaw, false)
    else if (['jump', 'land', 'dash', 'fall'].includes(c.event))
      fx.contact(pair[c.side], game.players[c.side], c.event)
  }
  fx.update(pair, camera, 1 / 60, true, game.players, false)
}
const cast = (id) => {
  const anim = rig(id)
  anim.apply({ ...standing(0), tick: 0 }, 1 / 60)
  anim.actor.figure.updateMatrixWorld(true)
  anim.actor.material = new T.MeshBasicMaterial()
  return anim.actor
}
test('a guarded Break draws its spark even though no limb threw it', () => {
  const fx = new Flares(new T.Scene())
  const g = new Fight({ hero: 'kaia', rival: 'elara', mode: 'duel', difficulty: 'rival', seed: 3 })
  g.skipIntro()
  const [a, b] = g.players
  const pair = [cast('kaia'), cast('elara')]
  a.x = -0.6
  b.x = 0.6
  a.power = 100
  for (let i = 0; i < 20; i++) g.step(idle(), { ...idle(), block: true })
  g.cues.length = 0
  g.burst(a)
  const seen = []
  for (let i = 0; i < 40; i++) {
    g.step(idle(), { ...idle(), block: true })
    const cues = g.cues.splice(0)
    seen.push(...cues)
    show(fx, g, pair, cues)
  }
  const spark = seen.find((c) => c.event === 'clash')
  assert.ok(spark, 'the guard met the shock')
  assert.equal(spark.move, undefined)
  assert.equal(b.health, HP)
})
test('every notice a real match can raise has a picture', () => {
  const events = new Set()
  for (const [i, hero] of identities.entries()) {
    const rival = identities[(i * 2 + 1) % identities.length]
    const pair = [cast(hero), cast(rival)]
    for (let n = 0; n < 4; n++) {
      const fx = new Flares(new T.Scene())
      const g = new Fight({ hero, rival, mode: 'duel', difficulty: 'ace', seed: 40 * i + n })
      const corners = [new Corner('ace'), new Corner('ace')]
      for (let t = 0; t < 9000 && g.phase !== 'result'; t++) {
        const io = g.phase === 'fight' ? corners.map((c, side) => c.think(g, side)) : [idle(), idle()]
        g.step(...io)
        const cues = g.cues.splice(0)
        for (const c of cues) events.add(c.event)
        show(fx, g, pair, cues)
      }
    }
  }
  for (const e of ['hit', 'clash', 'surge', 'burst', 'crumple', 'armor', 'trait', 'fall'])
    assert.ok(events.has(e), e + ' came up')
})
