import { apart, drawn, poseTick } from '../src/render/pose.ts'
import { rig, point } from './rig.mjs'
import { Fight, delta } from '../src/sim/fight.ts'
import { tape, billing } from '../src/sim/exhibition.ts'
import { demonstrate, duration, partnerInput } from '../src/training.ts'
import { counterpart } from '../src/sim/moves.ts'
import { Quaternion } from 'three/webgpu'
export const sampleMotion = (hz = 60, showcase = false, favorite = 'kaia', route = '') => {
  const hero = route ? favorite : billing(favorite)
  const cast = [hero, counterpart(hero)].map(rig)
  const bones = [
    'Hips',
    'Head',
    'RFoot',
    'LFoot',
    'LLowerLeg',
    'RLowerLeg',
    'LUpperArm',
    'RUpperArm',
    'LLowerArm',
    'RLowerArm',
    'LHand',
    'RHand',
  ]
  const g = new Fight({ mode: route ? 'lab' : 'duel', hero, difficulty: 'rival' })
  if (!route) g.skipIntro()
  const last = new Map()
  const swings = []
  const steps = hz / 60
  const lerp = (a, b, s) => a + (b - a) * s
  const frames = route
    ? Array.from({ length: duration(route) }, (_, t) => [
        demonstrate(route, t),
        route === 'X' ? partnerInput(favorite, counterpart(favorite), t) : undefined,
      ])
    : tape(showcase, favorite)
  for (let i = 0; i < frames.length && g.phase === 'fight'; i++) {
    g.step(...frames[i])
    g.cues.length = 0
    for (let frame = 0; frame < steps; frame++) {
      for (const [j, anim] of cast.entries()) {
        const p = g.players[j],
          q = p.prev,
          s = drawn(p, g.freeze, frame / steps)
        const tick = poseTick(p.action, p.tick, q.action, q.tick, s)
        const figure = anim.actor.figure
        figure.position.set(lerp(q.x, p.x, s), lerp(q.height, p.height, s), lerp(q.z, p.z, s))
        figure.rotation.set(0, q.yaw + delta(q.yaw, p.yaw) * s, 0)
        // Use local handedness to keep quaternion measurement unambiguous.
        const now = i + frame / steps
        anim.apply(
          {
            clock: (g.beat + s - 1) / 60 + p.clockOffset,
            action: p.action,
            tick,
            walk: lerp(q.walk, p.walk, s),
            forward: lerp(q.forward, p.forward, s),
            lateral: lerp(q.lateral, p.lateral, s),
            height: figure.position.y,
            airTime: p.airTime >= q.airTime ? lerp(q.airTime, p.airTime, s) : p.airTime,
            jumpDrive: p.airForward,
            dashForward: p.dashX,
            dashSide: p.dashZ,
            damage: p.damage,
            guardLow: p.guardLow,
            variation: p.variation,
            lowHit: p.lowHit,
            reaction: p.reaction,
            impact: p.impact,
            stopped: g.freeze > 0 && p.tick === 0,
            walled: p.walled,
            felled: p.felled,
            juggle: p.juggle,
            defended: g.players[1 - j].guarding,
            gap: apart(g, frame / steps),
          },
          1 / hz,
        )
        for (const key of bones) {
          const id = j + key,
            b = anim.actor.bones[key]
          const pos = point(b),
            r = b.getWorldQuaternion(new Quaternion())
          const prev = last.get(id)
          if (prev) {
            const speed = pos.distanceTo(prev.pos) * hz
            const rate = r.angleTo(prev.r) * hz
            swings.push({ id, now, action: p.action, tick, rate, speed })
          }
          last.set(id, { pos, r })
        }
      }
    }
  }
  return swings
}
if (import.meta.main) {
  const s = sampleMotion(+process.env.HZ || 60)
  for (const [desc, field] of [
    ['radians/s', 'rate'],
    ['m/s', 'speed'],
  ]) {
    const seen = new Set()
    const scores = s
      .sort((a, b) => b[field] - a[field])
      .filter(({ action, id }) => {
        const key = action + id
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
    console.log(
      desc,
      scores
        .slice(0, 15)
        .map((r) => [Math.round(r[field]), r.id, r.action, r.now, r.tick].join(' '))
        .join('\n'),
    )
  }
}
