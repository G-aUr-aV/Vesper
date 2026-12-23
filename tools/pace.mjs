import { rig, point, sole } from './rig.mjs'
import { standing } from '../src/render/pose.ts'
import { moves } from '../src/sim/moves.ts'
import { Fight, idle } from '../src/sim/fight.ts'
import { Vector3, Quaternion } from 'three/webgpu'

for (const id of ['kaia', 'elara']) {
  const a = rig(id),
    b = a.actor.bones
  const joints = [
    'LHand',
    'RHand',
    'LFoot',
    'RFoot',
    'LLowerLeg',
    'RLowerLeg',
    'RLowerArm',
    'LLowerArm',
    'Head',
    'Hips',
  ]
  let maxSpeed = 0,
    maxRot = 0
  const stats = []
  for (const [action, m] of Object.entries({
    jab: moves.jab,
    step: { end: 18 },
    ...moves,
    win: { end: 100 },
    fall: { end: 66 },
    sprint: { end: 60 },
    guard: { end: 55 },
  })) {
    const ss = {},
      rr = {}
    let lowest = 1,
      high = -1,
      clip = 0
    let previous = null
    a.reset()
    for (let i = -18; i <= m.end + 16; i++) {
      const active = i >= 0 && i < m.end
      const state = {
        ...standing((i + 40) / 60),
        tick: i,
        action: active && action !== 'sprint' ? action : 'ready',
      }
      if (action === 'guard') state.guardLow = i < 29
      if (action === 'sprint')
        Object.assign(state, { forward: active ? Math.min((i + 1) * 0.32, 2.78) : 0, walk: i * 0.046 })
      if (action === 'step')
        Object.assign(state, { lateral: Math.max(0, Math.sin((i / 17) * Math.PI)) * 2.46, walk: i / 17 })
      a.actor.figure.rotation.set(0, 0, 0)
      a.apply(state, 1 / 60)
      const next = joints.map((n) => [point(b[n]), b[n].getWorldQuaternion(new Quaternion())])
      if (!previous) {
        previous = next
        continue
      }
      if (i >= 0 && i < m.end) {
        for (const [j, [pt, q]] of next.entries()) {
          const speed = pt.distanceTo(previous[j][0]),
            turn = (q.angleTo(previous[j][1]) * 180) / Math.PI,
            key = joints[j]
          if (!ss[key] || speed > ss[key][0]) ss[key] = [speed, i]
          if (!rr[key] || turn > rr[key][0]) rr[key] = [turn, i]
        }
        const y = Math.min(sole(b.LFoot), sole(b.RFoot))
        lowest = Math.min(y, lowest)
        high = Math.max(y, high)
      }
      previous = next
    }
    const order = (x) => Object.entries(x).sort((a, b) => b[1][0] - a[1][0])[0]
    const [joint, [rate, t]] = order(ss),
      [angle, [r, u]] = order(rr)
    if (id === 'elara' && r < 67 && rate < 0.24) continue
    stats.push(
      action.padEnd(7) +
        ' ' +
        Math.round(rate * 1000) +
        'mm ' +
        joint +
        ' @' +
        t +
        ', ' +
        Math.round(r) +
        '° ' +
        angle +
        ' @' +
        u +
        ', head ' +
        Math.round(ss.Head[0] * 1000) +
        'mm, floor ' +
        Math.round(lowest * 1000) +
        '..' +
        Math.round(high * 1000),
    )
  }
  console.log(id + '\n' + stats.join('\n'))
}
