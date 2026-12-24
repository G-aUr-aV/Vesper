import { rig, point, sole } from './rig.mjs'
import { Fight, idle } from '../src/sim/fight.ts'
import { identities, counterpart } from '../src/sim/moves.ts'
import { standing } from '../src/render/pose.ts'
// Mean as well as peak XZ displacement under the ball of the foot, while
// supported. Exclude swing, coast and arena-edge correction.
export function skate(hero, x, z, scale = 1, side = 0) {
  const anim = rig(hero),
    g = new Fight({
      hero: side ? counterpart(hero) : hero,
      rival: side ? hero : counterpart(hero),
      difficulty: 'rival',
      mode: 'duel',
    })
  g.skipIntro()
  const p = g.players[side],
    q = g.players[1 - side],
    { bones: b, figure } = anim.actor
  const dist = x > 0 ? 4.34 : x < 0 ? 1.02 : 2.42
  p.x = (-p.facing * dist) / 2
  q.x = (p.facing * dist) / 2
  figure.scale.x = p.facing
  let previous = [],
    errors = [],
    lifts = [],
    contacts = 0
  for (let i = 0; i < 57; i++) {
    const input = { ...idle(), x: x * scale * p.facing, z: z * scale }
    g.step(side ? idle() : input, side ? input : idle())
    figure.position.set(p.x, 0, p.z)
    figure.rotation.set(0, p.yaw, 0)
    anim.apply(
      { ...standing(g.clock), tick: p.tick, walk: p.walk, forward: p.forward, lateral: p.lateral },
      1 / 60,
    )
    const walk = Math.hypot(p.forward, p.lateral)
    if (walk < 0.2 || g.distance >= 4.5 || g.distance <= 0.9) continue
    const coords = [b.LFoot, b.RFoot].map((joint, n) => {
      const low = sole(joint)
      const pointNow = point(joint, 0, -0.094, 0.16)
      const phase = Math.cos(2 * Math.PI * p.walk + n * Math.PI)
      if (low < 0.023 && phase < -0.15 && previous[n] && i > 6) {
        const d = pointNow.clone().sub(previous[n])
        errors.push(Math.hypot(d.x, d.z) * 1000)
      }
      if (phase < 0) contacts++
      lifts.push(low)
      return low < 0.023 && phase < -0.15 ? pointNow : null
    })
    previous = coords
  }
  const mean = errors.reduce((n, i) => n + i, 0) / errors.length
  return { mean, max: Math.max(...errors), min: Math.min(...lifts) * 1e3, contacts, n: errors.length }
}
if (import.meta.main)
  for (const hero of identities)
    for (const [x, z, s = 1] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [1, 1],
      [-1, 1],
      [1, 0, 0.36],
      [0, 1, 0.42],
    ]) {
      const { mean, max, min, n } = skate(hero, x, z, s)
      console.log(
        hero,
        x,
        z,
        s,
        'mean',
        mean.toFixed(1),
        'peak',
        max.toFixed(1),
        'min y',
        min.toFixed(1),
        'n',
        n,
      )
    }
