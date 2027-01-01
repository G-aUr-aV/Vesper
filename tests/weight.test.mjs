import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Vector3 } from 'three/webgpu'
import { drawn, poseTick, standing } from '../src/render/pose.ts'
import { dress } from '../src/render/strand.ts'
import { Fight, delta, idle } from '../src/sim/fight.ts'
import { Corner } from '../src/sim/opponent.ts'
import { SLAM, identities } from '../src/sim/moves.ts'
import { rig, sole } from '../tools/rig.mjs'

// Where the picture ends up, rather than where the cloth would like to be.
const drawnTip = (l) => l.bone.localToWorld(l.rest.clone())
const close = (hero = 'kaia', rival = 'elara') => {
  const g = new Fight({ hero, rival, mode: 'duel', difficulty: 'rival', seed: 11 })
  g.skipIntro()
  g.players[0].x = -0.6
  g.players[1].x = 0.6
  return g
}
const run = (g, until, second = idle()) => {
  const cues = []
  for (let i = 0; i < 400 && !until(g); i++) {
    g.step(idle(), second)
    cues.push(...g.cues.splice(0))
  }
  return cues
}
// Puts a fighter where the match has her, in the pose the game would draw.
function stand(anim, g, j) {
  const p = g.players[j]
  const q = p.prev
  const s = drawn(p, g.freeze, 0)
  const f = anim.actor.figure
  f.position.set(p.x, p.height, p.z)
  f.rotation.set(0, q.yaw + delta(q.yaw, p.yaw) * s, 0)
  anim.apply(
    {
      clock: g.beat / 60 + p.clockOffset,
      action: p.action,
      tick: poseTick(p.action, p.tick, q.action, q.tick, s),
      walk: p.walk,
      forward: p.forward,
      lateral: p.lateral,
      height: p.height,
      airTime: p.airTime,
      jumpDrive: p.airForward,
      dashForward: p.dashX,
      dashSide: p.dashZ,
      damage: p.damage,
      guardLow: p.guardLow,
      variation: p.variation,
      lowHit: p.lowHit,
      reaction: p.reaction,
      impact: p.impact,
      walled: p.walled,
      felled: p.felled,
      defended: g.players[1 - j].guarding,
      gap: g.distance,
    },
    1 / 60,
  )
  f.updateMatrixWorld(true)
  return p
}
// Lands a signature clean and plays on until the rival is on the floor.
function felled(hero) {
  const g = close(hero)
  const [a, b] = g.players
  a.power = 100
  g.step({ ...idle(), buttons: ['X'] }, idle())
  for (let i = 0; i < 200 && b.action !== 'down'; i++) g.step(idle(), idle())
  g.cues.length = 0
  return g
}
test('a signature throws her flat, the floor answers, and she stands later than from a sweep', () => {
  for (const hero of identities) {
    const g = felled(hero)
    const b = g.players[1]
    assert.equal(b.action, 'down', hero)
    assert.ok(b.felled, hero)
    let ticks = 0
    let slam = 0
    while (b.action === 'down' && ticks < 90) {
      const was = b.tick
      g.step(idle(), idle())
      if (b.tick > was) ticks++
      for (const c of g.cues.splice(0)) if (c.event === 'fall' && c.side === 1) slam = b.tick
    }
    assert.equal(slam, SLAM.down, hero + ' meets the floor when her back does')
    assert.ok(ticks >= 36 && ticks <= 40, hero + ' rose after ' + ticks)
    assert.equal(b.felled, false)
  }
})
test('guard still rises early from a felling, and a sweep keeps its old recovery', () => {
  const quick = felled('kaia')
  const b = quick.players[1]
  let n = 0
  while (b.action === 'down' && n < 90) {
    const was = b.tick
    quick.step(idle(), { ...idle(), block: true })
    if (b.tick > was) n++
  }
  assert.ok(n >= 27 && n <= 31, 'early rise after ' + n)

  const g = close()
  const q = g.players[1]
  q.enter('down')
  n = 0
  while (q.action === 'down' && n < 90) {
    g.step(idle(), idle())
    n++
  }
  assert.ok(n <= 18, 'plain knockdown lasted ' + n)
})
test('soles and heads stay out of the floor and nothing that hangs goes through it in a real match', () => {
  const point = (b) => b.matrixWorld.elements[13]
  let low = 1
  let tips = 0
  let under = 0
  for (const [i, hero] of identities.entries()) {
    const rival = identities[(i + 1) % identities.length]
    const g = new Fight({ hero, rival, mode: 'duel', difficulty: 'ace', seed: 500 + i })
    const corners = [new Corner('ace'), new Corner('rival')]
    const cast = [hero, rival].map(rig)
    const hair = cast.map((a) => dress(a.actor))
    g.skipIntro()
    for (let n = 0; n < 1500 && g.phase !== 'result'; n++) {
      const live = g.phase === 'fight' && !g.freeze
      if (g.phase === 'intro') g.skipIntro()
      g.step(...corners.map((c, side) => (live ? c.think(g, side) : idle())))
      g.cues.length = 0
      for (const [j, anim] of cast.entries()) {
        const p = stand(anim, g, j)
        const at = `${p.id} ${p.action} ${p.tick}`
        const { bones } = anim.actor
        for (const foot of ['LFoot', 'RFoot'])
          assert.ok(sole(bones[foot]) > -0.03, at + ' ' + foot + ' ' + sole(bones[foot]))
        assert.ok(point(bones.Head) > 0.03, at + ' head')
        for (const strand of hair[j]) {
          strand.step(1 / 60, g.beat / 60, n === 0)
          for (const l of strand.links) {
            const tip = drawnTip(l)
            assert.ok(tip.toArray().every(Number.isFinite), at + ' ' + l.bone.name)
            low = Math.min(low, tip.y)
            tips++
            if (tip.y < -0.05) under++
          }
        }
      }
    }
  }
  // A tip may cross for a frame as a body lands on it. It never stays there.
  assert.ok(low > -0.25, 'something hung into the floor, ' + low)
  assert.ok(under / tips < 0.0005, under + ' of ' + tips + ' tips were under the floor')
})
test('hair that is let go comes to rest, whatever the frame rate', () => {
  for (const hz of [30, 60, 120]) {
    const anim = rig('kaia')
    const { figure } = anim.actor
    figure.updateMatrixWorld(true)
    const [tail] = dress(anim.actor)
    tail.step(1 / hz, 0, true)
    figure.position.x = 0.4
    figure.updateMatrixWorld(true)
    const last = tail.links.at(-1)
    const was = drawnTip(last)
    let swing = 0
    let speed = 0
    for (let i = 0; i < hz * 4; i++) {
      tail.step(1 / hz, 0, false)
      const now = drawnTip(last)
      speed = now.distanceTo(was) * hz
      swing = Math.max(swing, speed)
      was.copy(now)
    }
    assert.ok(swing > 0.5, `it swings at ${hz} Hz, ${swing}`)
    assert.ok(speed < 0.05, `it settles at ${hz} Hz, ${speed}`)
  }
})
test('a coat tail pulled taut in a flying kick hangs on, and never circles over her', () => {
  const g = close('elara')
  g.players[0].x = -2.6
  const anim = rig('elara')
  const strands = dress(anim.actor).filter((s) => s.links[0].bone.name.endsWith('Tassel'))
  assert.equal(strands.length, 2)
  let kicked = 0
  let high = -1
  for (let n = 0; n < 90; n++) {
    const me = g.players[0]
    const buttons = !kicked && me.height > 0.35 ? ['D'] : []
    g.step({ ...idle(), x: n < 30 ? 1 : 0, jump: n > 13 && n < 17, buttons }, idle())
    g.cues.length = 0
    stand(anim, g, 0)
    for (const s of strands) s.step(1 / 60, n / 60, !n)
    if (me.action !== 'scissor') continue
    kicked++
    for (const s of strands) {
      const { bone } = s.links[0]
      const away = drawnTip(s.links[1]).sub(bone.getWorldPosition(new Vector3()))
      high = Math.max(high, away.normalize().y)
    }
  }
  assert.ok(kicked > 20, 'she kicked for ' + kicked)
  assert.ok(high < 0, 'her coat rose past her waist, ' + high)
})
test('whichever way her coat was blown as she fell, it ends up lying on or beside her', () => {
  for (const id of identities)
    for (const variation of [0, 1]) {
      const g = close('kaia', id)
      const b = g.players[1]
      const anim = rig(id)
      const strands = dress(anim.actor).filter((s) => s.links[0].bone.name.endsWith('Tassel'))
      Object.assign(b, { reaction: 'body', variation, impact: 0.65, action: 'fall' })
      b.prev.action = 'fall'
      b.tick = b.prev.tick = 90
      stand(anim, g, 1)
      for (let turn = 0; turn < 8; turn++) {
        const way = (turn * Math.PI) / 4
        for (let n = 0; n < 150; n++)
          for (const s of strands) {
            if (n === 2) for (const l of s.links) l.speed.set(5 * Math.cos(way), 3, 5 * Math.sin(way))
            s.step(1 / 60, n / 60, !n)
          }
        for (const s of strands) {
          const { y } = drawnTip(s.links[1])
          assert.ok(
            y < 0.36,
            `${id} ${variation}: blown ${turn}, ${s.links[1].bone.name} stands at ${y.toFixed(2)}`,
          )
        }
      }
    }
})
test('wind carries hair and cloth with it, and lets them fall again', () => {
  for (const id of identities) {
    const anim = rig(id)
    const { figure } = anim.actor
    figure.updateMatrixWorld(true)
    const strands = dress(anim.actor)
    const blow = (x, from) => {
      for (let i = 0; i < 240; i++)
        for (const s of strands) s.step(1 / 60, (from + i) / 60, !from && !i, new Vector3(x, 0, 0))
      return strands.map((s) => drawnTip(s.links.at(-1)).x)
    }
    const still = blow(0, 0)
    const left = blow(-34, 240)
    const right = blow(34, 480)
    const after = blow(0, 720)
    for (const [i, x] of still.entries()) {
      const at = `${id} ${strands[i].links.at(-1).bone.name}`
      assert.ok(left[i] < x - 0.01 && right[i] > x + 0.01, `${at} ${left[i]} ${x} ${right[i]}`)
      assert.ok(Math.abs(after[i] - x) < 0.06, `${at} hangs again, ${after[i]} ${x}`)
    }
  }
})
test('every fighter ships with her baked folds and shade', () => {
  for (const id of identities) {
    const src = readFileSync('public/art/' + id + '.glb')
    const gltf = JSON.parse(src.subarray(20, src.readUInt32LE(12) + 20))
    const { attributes } = gltf.meshes[0].primitives[0]
    assert.ok('_RELIEF' in attributes, id)
    assert.equal(
      gltf.accessors[attributes._RELIEF].count,
      gltf.accessors[attributes.POSITION].count,
      id + ' has one value for each point',
    )
  }
})

test('a hard fall leaves nothing behind in the way she stands', () => {
  // Everything the limp pose touches has to be put back. A head left rolled
  // over stayed that way for the rest of the match, win pose and all.
  const pose = (action, tick, clock) => ({
    ...standing(clock),
    action,
    tick,
    felled: action === 'down',
  })
  for (const id of identities) {
    const [hurt, fresh] = [rig(id), rig(id)]
    for (const action of ['crumple', 'fall', 'down'])
      for (let t = 0; t < 22; t++) hurt.apply(pose(action, t, t / 60), 1 / 60)
    for (const action of ['ready', 'win', 'guard', 'jab']) {
      for (let t = 0; t < 60; t++)
        for (const anim of [hurt, fresh]) anim.apply(pose(action, t, 1 + t / 60), 1 / 60)
      for (const part of ['Hips', 'UpperChest', 'Head']) {
        const [a, b] = [hurt, fresh].map((anim) => anim.actor.bones[part].quaternion)
        assert.ok(a.angleTo(b) < 0.02, `${id} ${action} ${part} is ${a.angleTo(b).toFixed(2)} off`)
      }
    }
  }
})
