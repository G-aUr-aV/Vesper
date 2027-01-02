import { Quaternion, Vector3 } from 'three/webgpu'
import type { Actor } from './model.ts'

// Hair, sashes and coat tails. Each strand is a short chain of points hung
// from the head or the hips: a soft spring back to its authored shape, real
// weight once its root tips over, and a body and a floor it can't pass
// through. It follows the finished pose, so it can never change a hit.
type Bone = Actor['bones'][string]
type Link = {
  bone: Bone
  // Where the next point sits from this one, as authored.
  rest: Vector3
  // The same point seen from the bone the strand hangs on.
  home: Vector3
  stiff: number
  bend: number
  at: Vector3
  speed: Vector3
  from: Vector3
  to: Vector3
}
const weight = 13
const floor = 0.035
const taut = 24
const turn = new Quaternion()
const [goal, was, down, hang, a, b, c] = Array.from({ length: 7 }, () => new Vector3())
const calm = new Vector3()

// The nearest point to p on the line from `a` to `b`.
function nearest(p: Vector3, out: Vector3) {
  out.subVectors(b, a)
  const t = Math.max(0, Math.min(1, out.dot(c.subVectors(p, a)) / (out.lengthSq() || 1)))
  return out.multiplyScalar(t).add(a)
}

export class Strand {
  links: Link[]
  root: Bone
  top = new Vector3()
  // Capsules to stay out of: two bones and how far to keep from them.
  solid: [Bone, Bone, number][]
  drag: number
  // How much of its shape it keeps on someone lying down.
  least: number
  private ready = false
  // How high the root was a picture ago.
  private height = 0
  constructor(
    actor: Actor,
    parts: [name: string, stiff: number, bend: number][],
    end: [number, number, number],
    solid: [string, string, number][],
    drag = 4.6,
    least = 0.1,
  ) {
    const chain = parts.map(([name]) => actor.bones[name])
    this.root = chain[0].parent as Bone
    this.drag = drag
    this.least = least
    this.solid = solid.map(([from, to, r]) => [actor.bones[from], actor.bones[to], r])
    this.top.copy(chain[0].position)
    const home = this.top.clone()
    this.links = parts.map(([, stiff, bend], i) => {
      const rest = chain[i + 1]?.position.clone() ?? new Vector3(...end)
      home.add(rest)
      return {
        bone: chain[i],
        rest,
        home: home.clone(),
        stiff,
        bend,
        at: new Vector3(),
        speed: new Vector3(),
        from: new Vector3(),
        to: new Vector3(),
      }
    })
  }
  step(dt: number, clock: number, fresh: boolean, wind = calm) {
    const { root, links } = this
    const jump = this.ready ? links[0].to.distanceTo(root.localToWorld(goal.copy(links[0].home))) : 0
    for (const l of links) {
      l.from.copy(l.to)
      root.localToWorld(l.to.copy(l.home))
    }
    const placed = fresh || !this.ready || jump > 0.9
    if (placed) {
      this.ready = true
      for (const l of links) {
        l.at.copy(l.to)
        l.from.copy(l.to)
        l.speed.set(0, 0, 0)
        l.bone.quaternion.identity()
        l.bone.updateMatrixWorld(true)
      }
    }
    // Upright, the sculpted shape already hangs right. The weight that is left
    // is how far its root has tipped away from that.
    hang.set(0, -1, 0).transformDirection(root.matrixWorld)
    // A styled ponytail holds itself up on someone standing, and goes limp
    // on someone who is not.
    const t = Math.max(0, Math.min(1, (-hang.y - 0.1) / 0.75))
    // Head down, even the stiffest hair has to fall. Held to its shape it would
    // stand up off her like a horn.
    const inverted = Math.max(0, Math.min(1, (hang.y - 0.05) / 0.45))
    const least = this.least + (0.06 - this.least) * inverted
    const hold = least + (1 - least) * t * t * (3 - 2 * t)
    // Cloth that has let go of its shape has only its weight. Taking all of the
    // upright pull away from it would push it toward the head of someone lying
    // on her front, and stand her coat tails on end.
    down.set(0, -1, 0).addScaledVector(hang, -hold).multiplyScalar(weight)
    // Someone just put down gets a moment to settle before she is seen.
    const count = placed ? 24 : dt > 0 ? Math.max(1, Math.min(5, Math.ceil(dt * 100))) : 0
    const h = placed ? 0.01 : dt / (count || 1)
    // A body on its way down face first takes its hair along. Left behind, it
    // would hit the floor with every strand on end.
    const { 13: height } = root.matrixWorld.elements
    const prone = Math.max(0, Math.min(1, (hang.y + 0.7) / 0.5))
    const fall = placed ? 0 : (Math.min(0, height - this.height) * 0.85 * prone) / (count || 1)
    this.height = height
    // What still stands above her head lies down, quicker the higher it is.
    const lay = 1 - Math.exp(-16 * prone * h)
    const keep = Math.exp(-this.drag * (1.9 - 0.9 * hold) * h)
    for (let n = 1; n <= count; n++) {
      const s = n / count
      for (const [i, l] of links.entries()) {
        goal.lerpVectors(l.from, l.to, s)
        const before = links[i - 1]
        // Carry the bend above it down the strand.
        if (before) goal.add(before.at).sub(c.lerpVectors(before.from, before.to, s))
        l.at.y += fall - Math.max(0, l.at.y - height - 0.1) * lay
        was.copy(l.at)
        l.speed.addScaledVector(goal.sub(l.at), l.stiff * hold * h).addScaledVector(down, h)
        const breeze = (0.55 + 0.35 * i) * h
        // Gusts reach the loose end more than the root, and a little later.
        const gust = 0.72 + 0.24 * Math.sin(clock * 1.1 - i * 0.5) + 0.16 * Math.sin(clock * 2.7 - i * 0.9)
        l.speed.addScaledVector(wind, gust * (0.55 + 0.25 * i) * h)
        l.speed.x += breeze * Math.sin(clock * 1.9 - i * 0.7)
        l.speed.z += breeze * 0.7 * Math.sin(clock * 1.3 - i * 0.5 + 1)
        l.speed.multiplyScalar(keep)
        l.at.addScaledVector(l.speed, h)
        for (const [from, to, r] of this.solid) {
          a.setFromMatrixPosition(from.matrixWorld)
          b.setFromMatrixPosition(to.matrixWorld)
          const away = nearest(l.at, goal).sub(l.at).negate()
          const d = away.length()
          if (d < r && d > 1e-4) l.at.addScaledVector(away, (r - d) / d)
        }
        if (l.at.y < floor) l.at.y = floor
        // No strand stretches.
        if (before) goal.copy(before.at)
        else root.localToWorld(goal.copy(this.top))
        const length = l.rest.length()
        l.at.sub(goal).setLength(length).add(goal)
        l.speed.subVectors(l.at, was).divideScalar(h).clampLength(0, 13)
      }
    }
    // Turn the bones to look at the points, within what the cloth can take.
    for (const l of links) {
      const { bone } = l
      goal.copy(l.at)
      bone.parent!.worldToLocal(goal).sub(bone.position).normalize()
      turn.setFromUnitVectors(was.copy(l.rest).normalize(), goal)
      const angle = 2 * Math.acos(Math.min(1, Math.abs(turn.w)))
      const bend = l.bend + (1.5 - l.bend) * (1 - hold)
      const over = angle > bend
      // Ease into the limit. A hard stop would read as a jolt.
      bone.quaternion.identity().slerp(turn, over ? bend / angle : 1)
      bone.updateWorldMatrix(false, false)
      if (over) {
        // Lying on it folds cloth further than any swing could.
        const sunk = (floor - bone.localToWorld(was.copy(l.rest)).y) / 0.1
        if (sunk > 0) {
          const limit = Math.min(angle, bend + (2.4 - bend) * Math.min(1, sunk))
          bone.quaternion.identity().slerp(turn, limit / angle)
          bone.updateWorldMatrix(false, false)
        }
      }
      if (over) {
        bone.localToWorld(l.at.copy(l.rest))
        // Cloth pulled taut stops there. Left to coast, it would circle her
        // at the end of its reach.
        l.speed.multiplyScalar(Math.exp(-taut * dt))
      }
    }
  }
}

// What hangs on whom. The long loose hair sits closer to the back than its
// bones do, and the big puff of curls moves as one.
export function dress(actor: Actor) {
  const loose = actor.id === 'veyra' || actor.id === 'vesper',
    puff = actor.id === 'zuri'
  const back = loose ? 0.25 : 0.17,
    skull = loose ? 0.21 : 0.15
  const long = !['kaia', 'elara'].includes(actor.id)
  const hem: [number, number, number] =
    actor.id === 'kaia' ? [0.02, -0.28, -0.12] : long ? [0.04, -0.5, -0.3] : [0.02, -0.42, -0.22]
  const side = (d: 'L' | 'R') => {
    const sign = d === 'L' ? 1 : -1
    return [
      new Strand(
        actor,
        [
          [d + 'Tassel', long ? 150 : 120, 0.66],
          [d + 'Tip', long ? 75 : 90, 0.8],
        ],
        [hem[0] * sign, hem[1], hem[2]],
        [
          // A hard twist would otherwise carry a coat tail through her waist.
          ['Spine', 'Neck', 0.19],
          [d + 'UpperLeg', d + 'LowerLeg', 0.13],
          [d + 'LowerLeg', d + 'Foot', 0.1],
        ],
        2.6,
      ),
      new Strand(actor, [[d + 'Lock', 170, 0.62]], [0.01 * sign, -0.14, 0.01], [], 4),
    ]
  }
  return [
    new Strand(
      actor,
      [
        ['Tail0', puff ? 620 : 540, puff ? 0.16 : 0.2],
        // Two right angles is as far as a whole tail may curl. Any further and
        // a hard stop rolls the tip into a ball.
        ['Tail1', 260, loose ? 0.34 : 0.52],
        ['Tail2', 150, 0.5],
        ['Tail3', 105, 0.44],
        ['Tail4', 80, 0.38],
      ],
      [0, actor.id === 'kaia' ? -0.1 : -0.2, 0.03],
      [
        ['Hips', 'Neck', back],
        ['Neck', 'Head', skull],
      ],
      4.6,
      // Loose hair stays spread over her back instead of arching off it.
      loose ? 0.6 : 0.1,
    ),
    ...side('L'),
    ...side('R'),
    // Two long tails of sky from the shoulders, on the one who wears them. They
    // trail more than they fall.
    ...(actor.bones.LMantle0
      ? [1, -1].map((sign) => {
          const d = sign > 0 ? 'L' : 'R'
          return new Strand(
            actor,
            [
              [d + 'Mantle0', 330, 0.5],
              [d + 'Mantle1', 170, 0.6],
              [d + 'Mantle2', 105, 0.7],
              [d + 'Mantle3', 70, 0.8],
            ],
            [0.07 * sign, -0.35, -0.15],
            [
              ['Hips', 'Neck', 0.2],
              [d + 'UpperLeg', d + 'LowerLeg', 0.15],
              [d + 'LowerLeg', d + 'Foot', 0.12],
            ],
            3.4,
            0.2,
          )
        })
      : []),
  ]
}
