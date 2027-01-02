import { Vector3 as V, Euler, Quaternion as Q, Matrix4 } from 'three/webgpu'
import type { Bone } from 'three/webgpu'
import { dress } from './strand.ts'
import { correction, hand } from './limbs.ts'
import type { Strand } from './strand.ts'
import type { Actor } from './model.ts'
import { isAttack, moves, legs, inFlight, SLAM, star } from '../sim/moves.ts'
import { add, move, ramp, bell, clamp } from './targets.ts'
import { readyPose, poseStrike, flair, airStyle, spins, guardStyle, glide, sweep } from './disciplines.ts'
import type { Combatant, Fight } from '../sim/fight.ts'
import type { State, Strike, Identity, Reaction } from '../sim/moves.ts'
import { agree, converse } from './acting.ts'
import type { Gesture } from '../story.ts'

const { sin, cos, PI, max, min, abs, sqrt } = Math
const D = PI / 180
const v = (x = 0, y = 0, z = 0) => new V(x, y, z)
const front = v(0, 0, 1),
  back = v(0, 0, -1)
const xyz = (p: V) => new Q().setFromEuler(new Euler(p.x * D, p.y * D, p.z * D, 'YXZ'))
// The same turn, and then a roll about the spine. Only a body on the floor
// needs it: lying down, the three angles above can no longer show a cheek.
const rolled = (p: V, roll: number) => {
  const q = xyz(p)
  return roll ? q.multiply(new Q().setFromAxisAngle(new V(0, 1, 0), roll * D)) : q
}
// The angles of a foot from where its toes and its instep point.
const foot = (toes: V, instep: V) => {
  const z = toes.normalize(),
    x = new V().crossVectors(instep, z).normalize()
  const e = new Euler().setFromRotationMatrix(new Matrix4().makeBasis(x, z.clone().cross(x), z), 'YXZ')
  return new V(e.x / D, e.y / D, e.z / D)
}
// At contact the game holds the exact strike pose for hit stop. Sample the
// windup up to that instant instead of repeating the opening frame then
// skipping the last frame before a hit, especially noticeable at 120 Hz.
export function poseTick(action: State, tick: number, old: State, before: number, alpha: number) {
  const sample = old === action && tick >= before ? before + (tick - before) * alpha : tick
  if (!isAttack(action)) return sample
  const contact = moves[action].start
  return tick < contact ? tick + alpha : max(contact, sample)
}
const struckStates: readonly State[] = ['hurt', 'block', 'stagger', 'crumple', 'tumble']
// How far through a tick to draw one fighter. Hit stop holds the contact frame
// from its first instant, on the limb that lands and on the body it lands on.
// Whoever was only caught mid-motion, by a surge, a Break or a blow absorbed
// on armor, plays that one tick out before holding, or the picture jumps. So
// does a body that has just been thrown into the light fence.
export function drawn(p: Combatant, freeze: number, alpha: number) {
  if (freeze <= 0) return alpha
  const moving = p.tick !== p.prev.tick || p.action !== p.prev.action
  if (!moving) return 1
  if (isAttack(p.action)) {
    // A late hit lands on the way back, where a skipped tick would show.
    return p.tick === moves[p.action].start ? 1 : alpha
  }
  return struckStates.includes(p.action) && p.tick === 0 && !p.walled ? 1 : alpha
}
// How far apart they are in the picture. A kick is fitted to it, and a shove
// covers a hand's width in one tick, which a fast screen shows as a jump.
export function apart(g: Pick<Fight, 'players' | 'freeze'>, alpha: number) {
  const [[ax, az], [bx, bz]] = g.players.map((p) => {
    const s = drawn(p, g.freeze, alpha)
    return [p.prev.x + (p.x - p.prev.x) * s, p.prev.z + (p.z - p.prev.z) * s]
  })
  return Math.hypot(ax - bx, az - bz)
}

// Continuous control targets in model space. Longitudinal Z points at the rival.
export type StagePose = {
  action: State
  tick: number
  clock: number
  forward: number
  lateral: number
  walk: number
  gap?: number
  // Seen from the front, by someone who came to look at her.
  faced?: boolean
  height?: number
  airTime?: number
  dashForward?: number
  dashSide?: number
  jumpDrive?: number
  defended?: boolean
  guardLow?: boolean
  damage?: number
  lowHit?: boolean
  variation?: number
  // Where the last clean strike landed, and how much of it arrived.
  reaction?: Reaction
  impact?: number
  // The ring has stopped for the blow that just landed on her.
  stopped?: boolean
  // Seconds of that stop so far. The animator keeps the count.
  held?: number
  // In the middle of somebody else's ultimate. There is no getting set again.
  dazed?: boolean
  walled?: boolean
  // Blown off both feet, rather than swept or sat down.
  felled?: boolean
  // Blows since she left the floor.
  juggle?: number
  /** How deep into a run of hits she is, from the first to the fifth and on. */
  strung?: number
  turn?: number
  // Degrees down to the rival's eyes, or up to them.
  sight?: number
  // How high her head is, as the last picture left it.
  brow?: number
  // How far she leans after a blow that has landed, in metres, to stay on it.
  into?: number
  // How far she has looked round to the lens, from a blow that won the round.
  glance?: number
  // In a conversation: what her hands are doing, and how hard she is talking.
  gesture?: Gesture
  talk?: number
}
export const standing = (clock = 0): StagePose => ({
  action: 'ready',
  tick: 0,
  clock,
  forward: 0,
  lateral: 0,
  walk: 0,
})

function shape() {
  return {
    hip: v(),
    pel: v(),
    chest: v(),
    head: v(),
    armL: v(),
    armR: v(),
    poleL: v(),
    poleR: v(),
    roll: v(),
    reach: v(),
    legL: v(),
    legR: v(),
    ankleL: v(),
    ankleR: v(),
    kneeL: v(),
    kneeR: v(),
    // Degrees of roll about the spine: hips, chest, head. Below zero turns
    // that part toward the camera.
    twist: v(),
  }
}
export type Shape = ReturnType<typeof shape>
const channels = Object.keys(shape()) as (keyof Shape)[]
function copyShape(out: Shape, p: Shape, t = 1) {
  for (const k of channels) out[k].lerp(p[k], t)
}
function stance(p: Shape, state: StagePose, id: Identity, strideMix: V, dt: number) {
  const kaia = id === 'kaia'
  const t = state.clock,
    n = t * (kaia ? 10.9 : 8.33),
    s = sin(n),
    h = sin(n * 0.5),
    r = cos(n)
  // Set common targets first. Each discipline sets the tempo and its guard.
  if (kaia) {
    p.hip.set(-0.012 + 0.019 * h, 0.837 + 0.024 * s, 0.006 + 0.024 * r)
    p.pel.set(-2, -25 + 3 * h, 2 * s)
    p.chest.set(12 + 1.5 * h, -36 + 4 * r, -5 + h * 2)
    p.head.set(6 + 1.3 * s, -23 + 2 * s, -3 + 3 * r)
    p.armL.set(0.055 + 0.023 * r, 1.315 + 0.038 * sin(n - 0.8), 0.394 + 0.038 * h)
    p.armR.set(-0.161 + 0.014 * r, 1.246 + 0.028 * sin(n - 0.5), 0.216 + 0.017 * r)
    p.legL.set(0.14, 0.098, 0.261)
    p.legR.set(-0.164, 0.116 + 0.011 * r, -0.302)
    p.ankleL.set(0, 11, -1)
    p.ankleR.set(9 + 4 * r, -45, 1)
  } else {
    p.hip.set(0.013 * h, 0.844 + 0.027 * s, -0.072 + 0.036 * r)
    p.pel.set(-1, -52 + 4 * r, -2 + 2 * h)
    p.chest.set(3 + 2 * r, -56 + 5 * h, -4)
    p.head.set(1, -28 + 2 * r, 4 + 2 * s)
    p.armL.set(0.101 + 0.024 * r, 1.21 + 0.054 * sin(n - 1), 0.502 + 0.042 * h)
    p.armR.set(-0.086 - 0.021 * h, 1.242 + 0.032 * sin(n - 0.55), 0.161 + 0.023 * r)
    p.legL.set(0.122, 0.105 + 0.007 * s, 0.355)
    p.legR.set(-0.141, 0.098, -0.353)
    p.ankleL.set(4 + 3 * s, -6, 0)
    p.ankleR.set(0, -66, 0)
  }
  p.kneeL.set(0.38, 0, 1)
  p.kneeR.set(-0.94, 0, 0.52)
  p.poleL.set(0.74, -1, -0.34)
  p.poleR.set(-0.83, -1, -0.58)
  p.roll.set(kaia ? -0.79 : -0.42, -0.55, 0)
  // Bring the lead glove back to guard at close range. Its idle motion
  // should never read as an attack or pass through the opponent's arm.
  const close = 1 - ramp(0.84, 1.32, state.gap ?? 2)
  add(p.armL, close, kaia ? 0.012 : -0.018, kaia ? 0.034 : 0.076, kaia ? -0.128 : -0.148)
  p.reach.set(0.023, 0.009, 0)
  p.twist.set(0, 0, 0)
  if (!kaia && id !== 'elara') readyPose(p, state, id, close)
  if (state.action === 'step') {
    strideMix.set(0, 0, 0)
    return id === star ? sweep(p, state) : quickStep(p, state, kaia)
  }
  const speed = Math.hypot(state.forward, state.lateral)
  // The stick accelerates almost instantly. Blend the direction and the
  // length of the stride together so an initial diagonal or reversal cannot
  // pull either foot across the body in the first frame.
  const amount = state.action === 'ready' ? ramp(0.03, 1.24, speed) : 0
  const norm = amount / max(0.75, Math.hypot(state.forward, state.lateral * 1.24))
  const desired = v(state.forward * norm, amount, state.lateral * norm)
  strideMix.add(desired.sub(strideMix).clampLength(0, dt * 16))
  const weight = strideMix.y
  if (id === star) return glide(p, strideMix)
  if (weight > 0.0001) {
    const a = state.walk * 2 * PI
    const forward = strideMix.x / weight,
      across = strideMix.z / weight
    const stride = 0.247
    // Staggered swing/stance cycles. The stance foot traces the ground backward.
    for (const leg of [0, 1]) {
      const phase = a + (leg ? PI : 0)
      // The support phase is almost linear, cancelling root travel. The
      // faster return travels above the ground with a small heel lift.
      const march =
        cos(phase) < 0 ? Math.asin(sin(phase)) * (2 / PI) * 0.955 + sin(phase) * 0.045 : sin(phase)
      const up = Math.max(0, cos(phase)) ** 1.18
      const b = leg ? p.legR : p.legL,
        z = leg ? -0.207 : 0.224
      move(
        b,
        weight,
        (leg ? -0.172 : 0.172) + stride * march * across,
        0.099 + up * (0.047 + 0.035 * speed),
        z + stride * march * forward,
      )
      const sole = leg ? p.ankleR : p.ankleL
      move(sole, weight, up * (14 - 16 * march) * forward + (leg ? 5 : 0), 14 * across + (leg ? -31 : 4), 0)
    }
    add(p.hip, weight, -0.031 * sin(a) + across * 0.034, -0.028 - 0.015 * cos(2 * a), 0.027 * forward)
    add(p.chest, weight, 6 * forward, 8 * sin(a), -7 * across)
    for (const [q, d] of [
      [p.armL, 1],
      [p.armR, -1],
    ] as const)
      add(q, weight, 0.024 * across, -0.036 - 0.019 * cos(2 * a), -0.048 * d * sin(a) + 0.032 * forward)
  }
}
// One push, one reach and a trailing foot that catches up. A dash is only
// 13 ticks of travel. Running through an arbitrary phase of the walk loop
// here made a foot race backwards when the stick changed direction.
function quickStep(p: Shape, state: StagePose, kaia: boolean) {
  const t = clamp(state.tick / 13)
  const drive = bell(-0.08, 1.08, t)
  const speed = Math.hypot(state.forward, state.lateral) || 1
  const forward = state.dashForward ?? state.forward / speed
  const across = state.dashSide ?? state.lateral / speed
  const push = ramp(0, 1, t)
  const leadLeft = forward * 0.32 + across * 0.19 >= 0
  const leading = leadLeft ? p.legL : p.legR
  const trailing = leadLeft ? p.legR : p.legL
  const liftOff = bell(-0.02, 0.58, t)
  const recover = bell(0.48, 1.04, t)
  add(leading, ramp(-0.024, 0.799, t) - push, across * 0.94, 0, forward * 0.961)
  add(trailing, ramp(0.207, 1.018, t) - push, across * 0.96, 0, forward * 0.944)
  leading.y += (kaia ? 0.081 : 0.111) * liftOff
  trailing.y += (kaia ? 0.092 : 0.127) * recover
  const front = leadLeft ? p.ankleL : p.ankleR
  const back = leadLeft ? p.ankleR : p.ankleL
  add(front, liftOff, -8 * forward, 10 * across, -3 * across)
  add(back, bell(0.07, 0.93, t), 18 * forward, 12 * across, 2 * across)
  // Kaia drives with a low shoulder, Elara steps through a higher sideways guard.
  add(p.hip, drive, 0.052 * across, kaia ? -0.103 : -0.078, 0.064 * forward)
  add(p.chest, drive, (kaia ? 13 : 8) * forward, 15 * across + forward * 4, -14 * across)
  add(p.head, drive, 3 * forward, 2 * across, 3 * across)
  const reset = bell(0.37, 1.11, t)
  add(p.armL, drive, 0.051 * across, -0.113, 0.092 * forward)
  add(p.armR, drive, 0.046 * across, -0.084, -0.084 * forward)
  add(p.armL, reset, 0, 0.047, -0.064 * forward)
  add(p.armR, reset, 0, 0.043, 0.072 * forward)
}
function protect(p: Shape, low: boolean) {
  const drop = low ? 0.245 : 0.044
  move(p.hip, 1, 0.01, 0.865 - drop, -0.032)
  p.pel.set(2, -21, 0)
  p.chest.set(17, -15, -1)
  p.head.set(14, -12, 0)
  p.armL.set(0.087, 1.454 - drop, 0.29)
  p.armR.set(-0.096, 1.435 - drop, 0.278)
  p.poleL.set(0.18, -1, 0.17)
  p.poleR.set(-0.18, -1, 0.14)
  p.legL.x = 0.247
  p.legR.x = -0.228
  p.kneeR.set(-0.67, 0, 0.77)
}
// A blow snaps the body to its extreme inside the hit stop, holds there, and
// only then lets go. The joint that was struck leads and the rest follows.
function impact(p: Shape, state: StagePose) {
  const t = state.tick,
    w = state.impact ?? 0.6,
    span = state.damage || 19
  const sign = state.variation ? 1 : -1
  // The first frames of the stop belong to the contact: glove on jaw, and only
  // then does the head go.
  // The blow that ends it prints both of them in ink first, and they still touch.
  const last = state.action === 'fall'
  const shock =
    (0.4 + 0.6 * max(ramp(0, 2.6, t), ramp(last ? 0.06 : 0.01, last ? 0.125 : 0.068, state.held ?? 0))) *
    (1 - 0.13 * ramp(3, 9, t)) *
    (1 - ramp(0.27 * span + 1, span, t))
  if (state.action === 'block') {
    protect(p, !!state.guardLow)
    const a = shock * (0.72 + 0.66 * w)
    add(p.hip, a, 0, -0.049, -0.085)
    add(p.chest, a, -11, 9 * sign, 0)
    add(p.head, a, 7, -4 * sign, 0)
    for (const q of [p.armL, p.armR]) add(q, a, 0.016 * sign, -0.042, -0.1)
    add(p.legR, a, 0, 0, -0.072)
    return
  }
  const late = state.dazed ? ramp(0.3 * span, span, t) : 0
  // Each blow of a run finds her looser than the one before it did.
  const run = state.strung ?? 0
  // It doesn't wait there. Half of the bend is gone by the middle of it, and what
  // carries on past upright is her own weight.
  const ebb = last || state.dazed ? 0 : ramp(0.12 * span, 0.56 * span, t)
  const a = max(shock * (1 - 0.56 * ebb), 0.56 * late) * (0.64 + 0.52 * w + 0.15 * run)
  // A whipped head lags the ribs by a beat on the way back.
  const neck = a + (1 - ramp(0.44 * span, span, t) - shock) * 0.4 * w
  const reaction = state.reaction ?? (state.lowHit ? 'legs' : 'head')
  // Nobody is hit with both arms held out in front of her. One folds across
  // the ribs with the blow, and the other goes slack, trails, and is late home.
  const s = sign,
    folded = s > 0 ? p.armL : p.armR,
    loose = s > 0 ? p.armR : p.armL
  // Elbows drop with the guard, whatever her school does with them.
  if (reaction !== 'body') {
    move(s > 0 ? p.poleL : p.poleR, 0.8 * a, 0.45 * s, -1, -0.15)
    move(s > 0 ? p.poleR : p.poleL, 0.8 * a, -0.6 * s, -1, -0.5)
  }
  if (reaction === 'legs') {
    add(p.hip, a, -0.035, -0.165, -0.064)
    move(p.pel, a, 9, -24, -10)
    move(p.chest, a, 33, -33, -19)
    move(p.head, neck, 29, -24, -9)
    add(p.legL, a, -0.17, 0.158, -0.2)
    move(p.kneeL, a, -0.42, 0, 1)
    add(p.ankleL, a, 31, -14, -9)
    move(p.armL, a, 0.424, 1.029, 0.331)
    move(p.armR, a, -0.412, 1.171, -0.094)
    return
  }
  if (reaction === 'body') {
    add(p.hip, a, 0, -0.028, -0.26)
    move(p.pel, a, 23, -13, 2 * sign)
    move(p.chest, a, 47, -9, 5 * sign)
    move(p.head, neck, 31, -8, 6 * sign)
    move(p.armL, a, 0.141, 0.913, 0.187)
    move(p.armR, a, -0.127, 0.889, 0.162)
    move(p.poleL, a, 1, -0.28, -0.33)
    move(p.poleR, a, -1, -0.28, -0.33)
  } else if (reaction === 'spin') {
    const near = sign > 0 ? p.armL : p.armR,
      far = sign > 0 ? p.armR : p.armL
    add(p.hip, a, 0.066 * sign, -0.067, -0.094)
    move(p.pel, a, -3, 29 * sign - 9, -7 * sign)
    move(p.chest, a, -11, 64 * sign, -23 * sign)
    move(p.head, neck, -12, 63 * sign, -22 * sign)
    move(near, a, 0.479 * sign, 1.085, -0.196)
    move(far, a, -0.33 * sign, 1.03, 0.2)
  } else if (reaction === 'chin') {
    add(p.hip, a, 0, 0.032, -0.112)
    move(p.pel, a, -23, -10, 0)
    move(p.chest, a, -47, -6 * sign, 3 * sign)
    move(p.head, neck, -61, 9 * sign - 17 * w, 3 * sign + 5)
    move(folded, a, 0.436 * s, 1.37, -0.06)
    move(loose, neck, -0.42 * s, 0.9, -0.16)
  } else if (reaction === 'crown') {
    // Struck from above: the head is driven into the collar and the knees
    // take what is left of it.
    add(p.hip, a, 0.02 * sign, -0.13, -0.17)
    move(p.pel, a, 12, -12, -4 * sign)
    move(p.chest, a, 31, 9 * sign - 11, 9 * sign)
    move(p.head, neck, 47, -27, 13 * sign)
    move(folded, a, 0.155 * s, 1.07, 0.23)
    move(loose, neck, -0.43 * s, 0.83, -0.06)
  } else {
    add(p.hip, a, 0, -0.034, -0.136)
    move(p.pel, a, -12, -14, 0)
    move(p.chest, a, -33, 15 * sign - 6, -5 * sign)
    move(p.head, neck, -51, 24 * sign, 10 * sign)
    move(folded, a, 0.22 * s, 1.14, 0)
    move(loose, neck, -0.437 * s, 0.867, -0.07)
  }
  if (!last && !state.dazed) {
    const reel = bell(0.3 * span, 1.04 * span, t) * (0.4 + 0.6 * w),
      loll = bell(0.42 * span, 1.1 * span, t) * (0.4 + 0.6 * w)
    add(p.hip, reel, 0.02 * sign, -0.05, 0.04)
    add(p.chest, reel, reaction === 'body' ? -9 : 30, -6 * sign, 5 * sign)
    add(p.head, loll, reaction === 'body' ? 13 : 31, -9 * sign, -8 * sign)
    add(loose, loll, 0, -0.13, 0.05)
  }
  if (late) {
    // Her hands are still up in her head. In the ring they have gone.
    const sway = sin(t * 0.19)
    move(loose, 0.9 * late, -0.35 * s, 0.87, 0.02)
    move(folded, 0.9 * late, 0.27 * s, 0.95, 0.13)
    add(p.hip, late, 0.03 * sway, -0.03, 0)
    add(p.chest, late, 5, 0, 5 * sway)
    add(p.head, late, 12, 0, 9 * sway)
  }
  // Rocked back on her heels, not sat down. The front leg goes long under her,
  // toes off the boards, and how low her school stands stops mattering.
  if (reaction !== 'crown') {
    const tall = clamp((a - 0.44) * 1.75) * clamp(0.35 + 0.8 * w) * (1 - 0.5 * ebb)
    const room = max(0, 0.865 - p.hip.y)
    add(p.hip, tall, 0, room, -0.02)
    add(p.legL, tall, 0, 0.012, 0.05)
    add(p.ankleL, tall, -19, 0, 0)
  }
  // Every blow costs her the back foot. Heavy contact knocks it out from under
  // the stance, and the front one has to hurry after it.
  const drive = clamp(0.34 + (w - 0.25) * 1.28 + 0.24 * run)
  const reset = 1 - ramp(0.58 * span, span, t)
  add(p.legR, drive * ramp(-1, 5, t) * reset, -0.03, 0, -0.226)
  add(p.legL, drive * ramp(3, 10, t) * reset, 0.02, 0, -0.144)
  p.legR.y += drive * 0.081 * bell(-1, 7, t)
  p.legL.y += drive * 0.068 * bell(3, 12, t)
  add(p.ankleR, drive * reset * a, 21, 0, 0)
  const stretch = ramp(0.014, 0.084, state.held ?? 0) * clamp((w - 0.3) * 1.5) * (1 - ramp(0, 7, t))
  if (stretch) jolt(p, state, stretch)
}
// A neck thrown straight back hides the face behind her own collar from where
// the camera stands, so it turns a cheek to the camera on the way.
// Hit stop exists so that a blow can be read, so the body it lands on spends it
// at full stretch: further than a neck should go, arms flung, a foot off the
// boards. It only lasts as long as the ring holds its breath.
function jolt(p: Shape, s: StagePose, k: number) {
  const d = s.variation ? 1 : -1,
    folded = d > 0 ? p.armL : p.armR,
    loose = d > 0 ? p.armR : p.armL
  switch (s.reaction ?? (s.lowHit ? 'legs' : 'head')) {
    case 'legs':
      add(p.hip, k, -0.04, -0.1, -0.05)
      move(p.chest, k, 39, -42, -24)
      move(p.head, k, 34, -30, -15)
      add(p.legL, k, -0.13, 0.25, -0.16)
      move(p.armL, k, 0.64, 1.19, 0.16)
      move(p.armR, k, -0.63, 1.33, -0.12)
      return
    case 'body':
      // Driven back off the glove from the belt, elbows thrown wide. Arms that
      // trail straight out in front would hang on to whoever threw it.
      add(p.hip, k, 0, 0.055, -0.19)
      move(p.pel, k, 36, -9, 2 * d)
      move(p.chest, k, 57, -5, 5 * d)
      move(p.head, k, 11, -6, 8 * d)
      move(p.armL, k, 0.53, 0.87, 0.13)
      move(p.armR, k, -0.55, 0.96, 0.02)
      add(p.legL, k, 0, 0.09, -0.02)
      add(p.ankleL, k, 27, 0, 0)
      add(p.ankleR, k, 24, 0, 0)
      return
    case 'spin': {
      const near = d > 0 ? p.armL : p.armR,
        far = d > 0 ? p.armR : p.armL
      add(p.hip, k, 0.03 * d, 0.02, -0.06)
      move(p.pel, k, -6, 44 * d - 9, -9 * d)
      move(p.chest, k, -18, 88 * d, -28 * d)
      move(p.head, k, -16, 91 * d, -31 * d)
      move(near, k, 0.6 * d, 1.29, -0.3)
      // Low and wide. Any higher and it would lie across the face of whoever hit her.
      move(far, k, -0.56 * d, 1.06, 0.2)
      add(p.legL, k, 0.02, 0.16, 0.02)
      add(p.ankleR, k, 19, 0, 0)
      return
    }
    case 'chin':
      add(p.hip, k, 0, 0.085, -0.08)
      move(p.pel, k, -31, -9, 0)
      move(p.chest, k, -52, -8 * d, 5 * d)
      move(p.head, k, -58, -38, 12)
      move(folded, k, 0.63 * d, 1.45, -0.13)
      move(loose, k, -0.54 * d, 0.97, -0.37)
      add(p.legL, k, 0.01, 0.21, 0.07)
      add(p.ankleL, k, -24, 0, 0)
      add(p.ankleR, k, 34, 0, 0)
      return
    case 'crown':
      add(p.hip, k, 0.03 * d, -0.06, -0.03)
      move(p.pel, k, 15, -14, -6 * d)
      move(p.chest, k, 37, 12 * d - 13, 14 * d)
      move(p.head, k, 52, -34, 19 * d)
      move(folded, k, 0.21 * d, 0.93, 0.27)
      move(loose, k, -0.56 * d, 0.85, -0.27)
      add(p.ankleR, k, 21, 0, 0)
      return
    default:
      add(p.hip, k, 0, 0.03, -0.1)
      move(p.pel, k, -21, -13, -3 * d)
      move(p.chest, k, -44, 25 * d - 5, -11 * d)
      move(p.head, k, -46, 14 * d - 34, 18 * d)
      move(folded, k, 0.35 * d, 1.19, -0.17)
      move(loose, k, -0.57 * d, 0.95, -0.33)
      add(p.legL, k, 0.02, 0.17, 0.06)
      add(p.ankleL, k, -26, 0, 0)
      add(p.ankleR, k, 23, 0, 0)
  }
}
// Folded in half or driven into the floor: either way she lands on her front.
// A knockout to the ribs lifts her clear instead, and she comes down on her back.
const facesDown = (r?: Reaction, out = false) => r === 'crown' || (r === 'body' && !out)
// Out on her feet. The breath goes first, then the knees, then the floor.
function collapse(p: Shape, s: StagePose) {
  const t = s.tick
  const fold = 0.7 + 0.3 * ramp(0, 5, t),
    sink = ramp(5, 21, t),
    kneel = ramp(13, 27, t),
    slump = ramp(23, 47, t)
  const sway = sin(t * 0.21) * sink
  move(p.hip, fold, 0, 0.744, -0.229)
  move(p.pel, fold, 24, -11, 3)
  move(p.chest, fold, 61, -7, -7)
  move(p.head, fold, 51, -8, -9)
  move(p.armL, fold, 0.131, 0.912, 0.267)
  move(p.armR, fold, -0.121, 0.887, 0.244)
  move(p.poleL, fold, 1, -0.28, -0.33)
  move(p.poleR, fold, -1, -0.28, -0.33)
  move(p.hip, sink, 0.02 * sway, 0.449, -0.133)
  move(p.pel, sink, -3, -5, 2 * sway)
  move(p.chest, sink, 32 + 16 * slump, 7 * sway, 5 * sway)
  move(p.head, sink, 41 + 19 * slump, 11 * sway, 9 * sway)
  move(p.legL, kneel, 0.166, 0.118, -0.431)
  move(p.legR, kneel, -0.151, 0.118, -0.489)
  move(p.ankleL, kneel, 64, 5, 0)
  move(p.ankleR, kneel, 66, -6, 0)
  move(p.kneeL, sink, 0.42, -0.34, 1)
  move(p.kneeR, sink, -0.42, -0.34, 1)
  move(p.armL, sink, 0.177, 0.68 - 0.13 * slump, 0.244)
  move(p.armR, sink, -0.158, 0.627 - 0.14 * slump, 0.207)
}
// Everything pulled in tight for five ticks, then thrown open at once.
function release(p: Shape, s: StagePose) {
  const t = s.tick
  const gather = ramp(-2, 3, t) * (1 - ramp(3, 9, t))
  const open = ramp(2.6, 9.4, t) * (1 - ramp(15, 30, t))
  move(p.hip, gather, 0, 0.612, 0.018)
  move(p.pel, gather, 9, -9, 0)
  move(p.chest, gather, 41, -6, 0)
  move(p.head, gather, 33, -4, 0)
  move(p.armL, gather, -0.071, 1.083, 0.294)
  move(p.armR, gather, 0.071, 1.041, 0.332)
  move(p.hip, open, 0, 0.894, 0.02)
  move(p.pel, open, -9, -9, 0)
  move(p.chest, open, -31, -7, 0)
  move(p.head, open, -27, -4, 0)
  move(p.armL, open, 0.601, 1.508, 0.027)
  move(p.armR, open, -0.601, 1.508, 0.027)
  move(p.poleL, open, 0.47, -1, -0.4)
  move(p.poleR, open, -0.47, -1, -0.4)
  const wide = max(gather, open)
  move(p.legL, wide, 0.271, 0.098, 0.172)
  move(p.legR, wide, -0.271, 0.098, -0.19)
  move(p.kneeL, wide, 0.72, 0, 0.8)
  move(p.kneeR, wide, -0.8, 0, 0.66)
}

function punch(p: Shape, key: Strike, t: number, gap = 2, defended = false, timing: Strike = key) {
  const m = moves[timing]
  const a = t / m.start,
    b = t - m.start
  const cross = key === 'cross',
    upper = key === 'upper',
    body = key === 'body'
  const hook = key === 'hook',
    smash = key === 'smash',
    jab = key === 'jab'
  const lead = jab || hook || body,
    side = lead ? 1 : -1
  const coil = bell(-0.13, 0.91, a),
    peak = ramp(0.3, 1.02, a) * (1 - ramp(0.7, m.end * 0.39, b))
  const step = ramp(0.06, 0.82, a) * (1 - ramp(3, m.end * 0.57, b))
  const follow = ramp(0.86, 1.19, a) * (1 - ramp(3, m.end * 0.54, b))
  const fist = lead ? p.armL : p.armR,
    other = lead ? p.armR : p.armL
  const elbow = lead ? p.poleL : p.poleR
  const power = smash ? 1.48 : 1
  const crouch = body ? 0.185 : upper ? 0.175 : smash ? 0.122 : 0
  const target = body ? 1.075 : upper ? 1.43 : smash ? 1.19 : 1.389
  const twist = lead ? (hook ? -74 : -53) : smash ? 63 : 50
  const room = clamp((smash ? 1.1 : 1) - gap + (defended ? 0.116 : 0), 0, 0.29)
  const push = (smash ? 0.195 : jab ? 0.116 : hook ? 0.2 : 0.157) - room * 0.39
  add(p.hip, coil, 0.024 * side, -0.04 - crouch * 0.7, -0.052 * power)
  add(p.chest, coil, 10, -side * -23, side * 10)
  add(p.head, coil, 5, side * 8, 4)
  move(p.pel, step, -4, twist * 0.58, 4 * side)
  move(p.hip, step, 0.01 * side, (upper ? 0.88 : 0.823) - (body ? 0.16 : 0), push)
  move(p.chest, peak, upper ? 3 : body ? 24 : smash ? 21 : 15, twist, side * 6)
  move(p.head, peak, body ? -5 : 6, side * -9, -4 * side)
  add(p.chest, follow, 0, side * (hook ? -18 : -7), 0)
  add(p.legL, step, 0.04, 0, 0.102)
  add(p.legR, step, 0.04, lead ? 0.026 : 0.058, 0.064)
  move(p.ankleR, step, lead ? 16 : 30, lead ? -43 : -8, 0)
  move(p.kneeR, step, -0.41, 0, 0.82)
  add(other, coil, 0, -crouch, 0.02)
  move(other, peak, -side * 0.126, body ? 1.158 : 1.322, 0.272)
  add(
    fist,
    coil,
    side * (hook ? 0.213 : body ? 0.052 : 0.092),
    -(crouch + (upper ? 0.145 : smash ? 0.18 : hook ? 0.04 : 0.062)),
    -(body ? 0.064 : lead ? (hook ? 0.131 : 0.11) : 0.093),
  )
  const reach = max(0.537, gap - (defended ? 0.342 : upper ? 0.145 : 0.189))
  move(fist, peak, (hook ? 0.03 : 0.013) * side, target, min(hook ? 0.93 : upper ? 0.83 : 0.99, reach))
  if (hook || upper || smash) {
    add(fist, peak * (1 - follow), side * (hook ? 0.23 : 0.06), upper ? -0.19 : 0, 0)
    add(fist, follow, side * (hook ? -0.28 : -0.087), upper ? 0.246 : 0.043, upper ? -0.15 : 0)
  }
  move(elbow, step, side * (hook ? 1.3 : 0.79), hook ? -0.015 : upper ? -1.3 : -0.63, -0.66)
  if (lead) {
    p.roll.x += peak * ((hook ? 0.42 : 1.33) - p.roll.x)
    p.reach.x += 0.049 * step
  } else {
    p.roll.y += peak * ((upper ? -0.17 : -1.29) - p.roll.y)
    p.reach.y += 0.067 * step
  }
  if (smash) {
    add(p.legL, coil, 0.042, 0.15, -0.13)
    add(p.armL, coil, 0.11, -0.11, 0.047)
    add(p.legR, peak, 0, 0.029, 0)
  }
  if (cross || smash) move(p.armL, peak, 0.143, 1.285, 0.157)
}

function kick(p: Shape, key: Strike, t: number, gap = 2, defended = false, timing: Strike = key, held = 0) {
  const m = moves[timing],
    u = t / m.start,
    b = t - m.start
  const wheel = key === 'wheel',
    round = key === 'round',
    sweep = key === 'sweep',
    lift = key === 'lift',
    axe = key === 'axe',
    knee = key === 'knee',
    side = key === 'side'
  const lead = key === 'push' || key === 'low' || side || axe || lift
  const d = lead ? 1 : -1
  const support = lead ? p.legR : p.legL,
    leg = lead ? p.legL : p.legR
  const shin = lead ? p.kneeL : p.kneeR,
    foot = lead ? p.ankleL : p.ankleR
  const pivotFoot = lead ? p.ankleR : p.ankleL,
    pivotKnee = lead ? p.kneeR : p.kneeL
  const near = lead ? p.armL : p.armR,
    far = lead ? p.armR : p.armL
  const a = ramp(0.03, 0.71, u) * (1 - ramp(5, m.end - m.start - 1, b))
  const chamber = ramp(0.1, 0.64, u) * (1 - ramp(3, m.end * 0.492, b))
  const swing = ramp(0.52, 1.005, u) * (1 - ramp(1.9, m.end * 0.298, b))
  // The hips turn first and the leg follows late, or a long windup has the heel
  // through her head before the blow lands.
  const whip = wheel ? ramp(0.72, 1.03, u) * (1 - ramp(1.9, m.end * 0.298, b)) : swing
  const trail = ramp(0.99, 1.25, u) * (1 - ramp(5, m.end * 0.43, b))
  const high = wheel || round || axe || lift

  const drop = sweep ? 0.17 : 0
  const arc = high || sweep || key === 'low'
  move(p.pel, a, side || high ? -15 : -7, lead ? -58 : 42, d * (high ? 28 : 10))
  move(p.hip, a, -0.099 * d, 0.889 - drop + (high ? 0.03 : 0), lead ? -0.027 : 0.128)
  add(p.hip, swing, 0.091 * d, 0.024, knee ? 0.244 : lead ? 0.193 : wheel ? 0.19 : 0.069)
  if (knee) add(p.hip, a, 0.065, 0, 0.053)
  move(p.chest, a, -14, lead ? -44 : 17, d * 9)
  move(
    p.chest,
    swing,
    axe ? -24 : high ? -27 : side ? -17 : sweep ? 9 : knee ? 4 : -18,
    side ? -71 : round ? 24 : wheel ? 53 : lead ? -39 : 27,
    d * (high ? 27 : side ? 29 : 16),
  )
  move(p.head, a, -2, -6, d * 5)
  add(p.head, swing, 3, 0, 9 * d)
  move(support, a, -0.158 * d, 0.115, lead ? -0.08 : knee ? 0.264 : 0.104)
  move(pivotFoot, a, 9, lead ? -67 : 41, 0)
  move(pivotFoot, swing, high ? 18 : 12, -d * (side || wheel ? 130 : high ? 101 : 66), 0)
  move(pivotKnee, a, -d, 0, 0.55)
  move(pivotKnee, swing, -d, 0, high ? -0.06 : 0.4)
  // Heel folds under the hip during chamber, then follows an arc through contact.
  move(leg, chamber, d * (arc ? 0.446 : 0.268), sweep ? 0.25 : high ? 0.732 : 0.592, 0.251)
  move(shin, chamber, d * (axe ? 0.88 : 0.25), axe ? 1.36 : 0.34, axe ? 0.24 : 1)
  move(foot, chamber, 46, d * -14, 0)
  let y =
    key === 'low'
      ? 0.4
      : round
        ? 1.36
        : wheel
          ? 1.42
          : side
            ? 1.087
            : axe
              ? 1.49
              : knee
                ? 0.828
                : sweep
                  ? 0.205
                  : 1.083
  move(leg, whip, d * (arc ? 0.13 : 0.033), y, knee ? 0.535 : sweep ? 0.95 : 1.145)
  move(shin, whip, arc ? 0.73 * d : 0.18 * d, 1, 0.13)
  move(foot, whip, arc ? -18 : -4, -d * (side ? 51 : arc ? 36 : 12), d * (arc ? 78 : side ? 31 : 8))
  if (lift) {
    // The taekwondo rising heel arcs up from a low chamber.
    add(p.hip, chamber, 0, -0.089, 0.044)
    add(p.chest, chamber, 9, -14, 0)
    move(leg, chamber, d * 0.14, 0.28, 0.384)
    const rising = ramp(0.49, 1.14, u) * (1 - ramp(3, 15, b))
    move(leg, rising, d * 0.038, 1.572, 1.149)
    move(shin, rising, d * 0.32, 0.94, 0.59)
    move(foot, rising, -22, -31, 22)
  }
  if (arc && !lift) add(leg, trail, -d * 0.72, axe ? -0.48 : round ? -0.084 : 0.026, -0.062)
  if (axe && key !== timing) add(leg, bell(0.45, 1.25, u), 0.041, 0.23, 0)
  // At boxing range a kicker sits back into the pivot. Meet a raised
  // forearm with the shin and keep the heel just outside the target line.
  if (!knee) {
    const ideal = wheel ? 1.25 : round ? 1.2 : axe ? (key === timing ? 0.97 : 1.105) : side ? 1.29 : 1.215
    const space = clamp(ideal - gap + (defended ? 0.118 : 0), 0, 0.49)
    add(p.hip, swing, 0, 0.03 * space, -space * 0.517)
    add(support, swing, 0, 0, -space * 0.366)
    leg.z -= whip * space * (side || key === 'push' ? 1.12 : wheel ? 0.963 : 1)
    if (round || wheel) leg.y += whip * space * 0.134
  }
  if (axe && key === timing) {
    // Straight up past her own ear, up on her toes, and then down: the heel
    // meets the crown of whoever stands there on its way to the floor.
    const home = 1 - ramp(5, m.end * 0.46, b)
    move(leg, ramp(0.07, 0.74, u) * home, 0.07, 1.96, 0.55)
    move(
      leg,
      ramp(0.7, 1, u) * home,
      0.04,
      defended ? 1.52 : 1.64,
      clamp(gap - (defended ? 0.2 : 0.02), 0.72, 1.12),
    )
    add(leg, ramp(0.01, 0.1, held) * home, 0, -0.24, -0.02)
    move(leg, ramp(0.5, 7, b) * home, 0.09, 0.66, 0.8)
    move(foot, ramp(0.3, 0.6, u) * home, -52, -8, 4)
    move(shin, swing, 0.3, 1, 0.1)
    add(p.hip, swing, 0, 0.055, 0.12)
    add(p.chest, bell(0.3, 1, u), -9, 0, 0)
    add(pivotFoot, swing, 17, 0, 0)
    add(support, swing, 0, 0.035, 0)
  }
  if (knee) {
    move(shin, swing, 0.05, 0.37, 1)
    move(foot, swing, 72, 0, 0)
  }
  move(near, a, d * 0.331, 1.215 - drop, -0.028)
  move(near, swing, d * 0.436, 1.095 - drop, -0.29)
  move(far, a, -d * 0.164, 1.35 - drop, 0.263)
  // The heel comes straight down over the far shoulder, so that arm opens wide.
  if (axe) move(far, swing, -d * 0.56, 1.06, -0.06)
  else move(far, swing, -d * 0.43, 1.3 - drop, 0.299)
  if (wheel) {
    const leap = bell(0.38, 1.52, u)
    add(p.hip, leap, 0, 0.147, 0)
    add(support, leap, -0.09, 0.342, -0.2)
    const gather = bell(0.13, 0.9, u)
    move(p.armL, gather, 0.16, 1.23, 0.27)
    move(p.armR, gather, -0.23, 1.084, 0.18)
    add(p.chest, gather, 6, 32, 1)
    add(p.head, gather, 0, 64, -7)
  }
}

function airborne(p: Shape, state: StagePose, k: boolean) {
  const { tick: t, action: key, gap = 1.3, airTime = t, height = 0, jumpDrive = 0 } = state
  const load = ramp(0, 0.9, t + 0.57) * (1 - ramp(0, 4, airTime))
  const lift = ramp(0, 8, airTime) * (1 - ramp(20, 32, airTime))
  const heightFactor = ramp(0.02, 0.36, height)
  const forward = clamp(jumpDrive / 3, -1, 1)
  const gather = Math.max(lift, heightFactor)
  // Compress on the last planted frame, then drive a knee and trail the other foot.
  add(p.hip, load, 0, -0.115, 0.043)
  add(p.chest, load, 11, 0, 0)
  add(p.armL, load, 0.03, -0.091, -0.027)
  add(p.armR, load, -0.03, -0.11, -0.097)
  move(p.hip, gather, 0, 0.808, 0.046 * forward)
  move(p.pel, gather, -6, k ? -28 : -52, -7)
  move(p.chest, gather, 5 + 8 * forward, k ? -16 : -48, -7)
  move(p.head, gather, 14, -8, 2)
  move(p.legL, lift, 0.154, k ? 0.57 : 0.63, 0.239)
  move(p.legR, lift, -0.168, 0.371, -0.37 - 0.093 * forward)
  move(p.kneeL, lift, 0.196, 0.51, 1)
  move(p.kneeR, lift, -0.437, -0.164, 0.813)
  move(p.ankleL, lift, 33, 4, 3)
  move(p.ankleR, lift, 56, -25, -4)
  move(p.armL, lift, 0.224, 1.333, 0.36)
  move(p.armR, lift, -0.27, 1.336, 0.163)
  add(p.armL, bell(1, 17, airTime), 0, 0.103, -0.059)
  add(p.armR, bell(5, 25, airTime), -0.075, 0.078, 0.033)
  if (!isAttack(key)) return
  const m = moves[key],
    u = t / m.start,
    recovery = 1 - ramp(m.active - 2, m.end - m.start - 1, t - m.start)
  const coil = bell(-0.18, 0.82, u)
  const a = ramp(0.08, 0.77, u) * recovery
  const strike = ramp(0.41, 0.96, u) * recovery
  const space = clamp(1.23 - gap + (state.defended ? 0.1 : 0), 0, 0.45)
  // Strike targets are in fighter space. Compensate for rise and descent.
  const drop = clamp(height, 0.03, 0.82)
  if (key === 'hammer') {
    move(p.armR, coil, -0.262, 1.66, 0.03)
    move(p.poleR, coil, -0.78, 0.35, -0.56)
    move(p.pel, a, 6, 23, -9)
    move(p.hip, a, 0.017, 0.767, 0.144 - 0.16 * space)
    move(p.chest, a, 32, 56, -9)
    move(p.head, a, 22, 9, 7)
    move(p.armL, a, 0.303, 1.075, 0.161)
    move(p.armR, strike, -0.015, 1.36 - drop, 0.99 - space * 0.65)
    move(p.poleR, a, -0.84, 0.55, -0.38)
    p.reach.y += 0.066 * strike
  } else if (key === 'meteor') {
    move(p.pel, a, -17, 44, -13)
    move(p.hip, a, 0.041, 0.786, 0.461 - space * 0.44)
    move(p.chest, a, -8, 31, -8)
    move(p.head, a, 19, -4, -8)
    move(p.armL, a, 0.284, 1.391, 0.42)
    move(p.armR, a, -0.31, 1.08, -0.097)
    move(p.legR, strike, -0.026, 0.551 - 0.33 * drop, 0.595 - 0.31 * space)
    move(p.kneeR, strike, 0.068, 0.154, 1)
    move(p.ankleR, strike, 68, -15, 13)
    move(p.legL, a, 0.188, 0.504, -0.272)
    move(p.ankleL, a, 76, 12, 11)
    move(p.kneeL, a, 0.551, 0.023, 1)
  } else {
    // Scissor the feet as the lead knee retracts. A late kick aims lower.
    move(p.hip, a, 0.033, 0.814, 0.212 - space * 0.57)
    move(p.pel, a, -6, 46, -36)
    move(p.chest, a, -33, 38, -34)
    move(p.head, a, 3, 3, -14)
    move(p.legR, coil, -0.489, 0.558, 0.12)
    move(p.legR, strike, -0.066, 1.39 - drop, 1.201 - space)
    move(p.kneeR, a, -0.82, 1, 0.14)
    move(p.ankleR, strike, -6, 36, -72)
    move(p.legL, a, 0.252, 0.496, -0.485)
    move(p.kneeL, a, 0.721, -0.239, 0.333)
    move(p.ankleL, a, 39, 14, 22)
    move(p.armR, a, -0.469, 1.214, -0.089)
    move(p.armL, a, 0.437, 1.097, 0.422)
  }
}
// Contact poses use the same mirrored IK targets as normal attacks. The
// break window holds both forearms in reach before the throw commits.
function grapple(p: Shape, s: StagePose, kaia: boolean) {
  const t = s.tick
  if (s.action === 'caught') {
    const clampIn = ramp(0, 6, t)
    const lift = bell(11, 30, t)
    const tip = ramp(14, 31, t)
    const dir = kaia ? -1 : 1
    move(p.hip, clampIn, 0.018, 0.817 + 0.197 * lift - 0.555 * tip, 0.101 - 0.219 * tip)
    move(p.chest, clampIn, 25 - 92 * tip, 6 + 39 * dir * lift, 3 + 33 * dir * lift)
    move(p.pel, clampIn, 7 - 62 * tip, 39 * dir * lift, 28 * dir * lift)
    move(p.head, clampIn, 19 - 83 * tip, 21 * dir, 9 * dir)
    move(p.armL, clampIn, 0.203 + 0.238 * tip, 1.22 + 0.24 * lift - 0.95 * tip, 0.315 - 0.638 * tip)
    move(p.armR, clampIn, -0.21 - 0.254 * tip, 1.24 + 0.43 * lift - 0.92 * tip, 0.231 - 0.46 * tip)
    move(p.legL, lift + tip * (1 - lift), 0.266, 0.477 + 0.32 * lift, 0.427)
    move(p.legR, lift + tip * (1 - lift), -0.212, 0.28 + 0.25 * lift, 0.56)
    move(p.kneeL, tip, 0.32, 0.94, 0.3)
    move(p.kneeR, tip, -0.68, 0.88, 0.5)
    return
  }
  const lock = s.action === 'throw'
  const take = lock ? 1 : ramp(0, 10, t) * (1 - ramp(13, 32, t))
  const slam = lock ? ramp(13, 30, t) : 0
  const gather = lock ? bell(10, 27, t) : 0
  const contact = min(0.792, (s.gap ?? 1) - 0.185)
  move(p.hip, take, -0.04, 0.777 - 0.097 * gather - 0.146 * slam, 0.136 - 0.078 * gather)
  move(p.pel, take, -3, -6 - 36 * gather + 44 * slam, 7 * slam)
  move(p.chest, take, 24 - 18 * gather + 14 * slam, 3 - 43 * gather + 51 * slam, 6 + 10 * gather)
  move(p.head, take, 17 + 16 * slam, 0, 2)
  move(
    p.armL,
    take,
    0.173 + 0.234 * gather,
    1.316 - 0.118 * gather - 0.576 * slam,
    contact - 0.345 * gather - 0.35 * slam,
  )
  move(p.armR, take, -0.195 + 0.293 * slam, 1.331 + 0.16 * gather - 0.834 * slam, contact - 0.17 * gather)
  move(p.legL, take, 0.201, 0.099, 0.324)
  move(p.legR, take, -0.181, 0.123, -0.225)
  if (kaia) {
    move(p.legR, gather, -0.125, 0.509, 0.25)
    move(p.kneeR, gather, -0.24, 0.2, 1)
    move(p.ankleR, gather, 72, -5, 2)
  } else {
    const reap = lock ? bell(9, 33, t) : 0
    move(p.legR, reap, -0.298, 0.242, 0.843)
    move(p.kneeR, reap, -0.24, 1, 0.18)
    move(p.ankleR, reap, 18, 29, 59)
  }
}
function defense(p: Shape, s: StagePose, falling = false) {
  const t = s.tick
  if (s.action === 'parry') {
    const sweep = ramp(0, 7, t) * (1 - ramp(9, 23, t))
    const drop = s.guardLow ? 0.32 : 0
    protect(p, !!s.guardLow)
    move(p.chest, sweep, 11, -45, -7)
    move(p.armL, sweep, 0.409, 1.42 - 1.52 * drop, 0.491)
    move(p.armR, sweep, 0.03, 1.335 - drop, 0.411)
    move(p.poleL, sweep, 0.31, -0.33, 0.79)
  } else if (s.action === 'stagger' && s.walled) {
    // Pinned against the ring light, arms wide, before she drops off it.
    const pin = ramp(-3, 2, t) * (1 - ramp(11, 23, t)),
      droop = ramp(13, 24, t) * (1 - ramp(27, s.damage ?? 33, t))
    move(p.hip, pin, 0, 0.887, -0.166)
    move(p.pel, pin, -17, -8, 0)
    move(p.chest, pin, -33, -4, 3)
    move(p.head, pin, -44, 13, 6)
    move(p.armL, pin, 0.642, 1.326, -0.179)
    move(p.armR, pin, -0.642, 1.264, -0.194)
    move(p.legL, pin, 0.198, 0.151, 0.142)
    move(p.legR, pin, -0.187, 0.13, -0.091)
    move(p.ankleL, pin, 24, 9, 0)
    move(p.hip, droop, 0, 0.676, -0.064)
    move(p.chest, droop, 39, -9, -6)
    move(p.head, droop, 37, -7, -8)
    move(p.armL, droop, 0.248, 0.749, 0.266)
    move(p.armR, droop, -0.227, 0.726, 0.219)
  } else if (s.action === 'stagger') {
    const recoil = ramp(-2, 5, t) * (1 - ramp(7, s.damage ?? 24, t))
    move(p.hip, recoil, 0, 0.721, -0.145)
    move(p.chest, recoil, -17, 14, 15)
    move(p.head, recoil, -32, 28, 14)
    move(p.armL, recoil, 0.589, 1.293, -0.044)
    move(p.armR, recoil, -0.565, 1.041, -0.062)
    move(p.legR, recoil, -0.189, 0.105, -0.407)
  } else if (s.action === 'roll') {
    // Tuck around the shoulders. The whole solved skeleton rotates below.
    const tuck = ramp(-1, 5, t) * (1 - ramp(16, 23, t))
    move(p.hip, tuck, 0, 0.383, 0)
    move(p.pel, tuck, 15, 0, 0)
    move(p.chest, tuck, 61, 2, -2)
    move(p.head, tuck, 83, 3, -4)
    for (const d of [-1, 1]) {
      move(d > 0 ? p.armL : p.armR, tuck, d * 0.209, 0.419, 0.49)
      move(d > 0 ? p.legL : p.legR, tuck, d * 0.177, 0.145, 0.012 + 0.093 * d)
      move(d > 0 ? p.kneeL : p.kneeR, tuck, d * 0.43, 0.54, 0.92)
      move(d > 0 ? p.ankleL : p.ankleR, tuck, 10, 18 * d, -6)
    }
  } else {
    if (s.felled) return floored(p, s)
    if (falling && flight(s.reaction) === 'knife') return kneel(p, t)
    // Fall on one hip, post with a palm and gather the near leg to rise.
    // A body already in the air or on its knees only has to finish the drop.
    const settle = ramp(-1, falling ? 6 : 11, t) * (1 - ramp(11, 18, t)),
      recover = bell(8, 19, t)
    move(p.hip, settle, -0.044, 0.194, -0.195)
    move(p.pel, settle, -51, -22, 10)
    move(p.chest, settle, -52, -21, 19)
    move(p.head, settle, -27, 1, 8)
    move(p.armL, settle, 0.431, 0.368, 0.057)
    move(p.armR, settle, -0.327, 0.22, -0.29)
    move(p.legL, settle, 0.191, 0.098, 0.548)
    move(p.legR, settle, -0.192, 0.106, 0.177)
    move(p.kneeL, settle, 0.3, 0.92, 0.26)
    move(p.kneeR, settle, -0.44, 1, 0.17)
    move(p.ankleL, settle, -54, 21, 8)
    move(p.ankleR, settle, -19, -5, 3)
    move(p.hip, recover, 0, 0.44, -0.091)
    move(p.chest, recover, 26, -28, -2)
    move(p.armR, recover, -0.34, 0.06, -0.078)
  }
}
// Where a body flies when a blow takes it off both feet. Every version keeps
// the same clock: it leaves the floor inside the slow motion, lands flat on
// `slam`, and the bounce runs from the hips out to the heels and the hands.
const laid = shape()
// Feet that nothing holds up. On her back they fall open or stand on the heel,
// on her front they lie along the instep.
const soles = {
  right: [
    foot(v(-0.66, 0.67, 0.34), v(0.1, 0.36, -1)),
    foot(v(0.2, -0.04, 1), v(0, 1, 0)),
    foot(v(0.74, 0.3, 0.6), v(0.05, 1, -0.5)),
  ],
  left: [
    foot(v(0.66, 0.67, 0.34), v(-0.1, 0.36, -1)),
    foot(v(-0.2, -0.04, 1), v(0, 1, 0)),
    foot(v(-0.74, 0.3, 0.6), v(-0.05, 1, -0.5)),
  ],
  prone: [foot(v(0.34, -0.2, -1), v(0.05, -1, 0.2)), foot(v(-0.56, -0.18, -0.8), v(-0.1, -1, 0.2))],
}
function plummet(p: Shape, s: StagePose, slam: number) {
  // The last blow of a round holds the whole ring, and a body hung up in the air
  // for that long would only sit there. She is already leaving: off the mark at
  // once, then slowly, and the rest of her fall makes up the difference.
  const held = s.held ?? 0
  const early = slam > 20 ? 4.5 * ramp(0.075, 0.2, held) + 4 * ramp(0.1, 0.85, held) : 0
  const t = s.tick < slam ? early + (s.tick * (slam - early)) / slam : s.tick,
    x = t / slam,
    after = t - slam
  const how = s.reaction ?? 'head',
    d = s.variation ? 1 : -1
  impact(p, { ...s, tick: min(s.tick, 3), damage: 1000, impact: 1 })
  const long = slam > 20
  if (facesDown(how, long)) return fold(p, t, slam, d)
  const chin = how === 'chin',
    swept = how === 'legs'
  // Off the floor. Arms and head are late, because nothing is holding them.
  const rise = ramp(long ? 0 : 0.02, long ? 0.34 : 0.5, x),
    limbs = ramp(long ? 0.04 : 0, long ? 0.5 : 0.72, x)
  if (swept) {
    move(p.hip, rise, 0, 0.9, -0.12)
    move(p.pel, rise, -74, -8, 4 * d)
    move(p.chest, rise, -61, -12 * d, 6 * d)
    move(p.head, limbs, -24, 8 * d, 4)
    move(p.legL, rise, 0.17, 1.02, 0.66)
    move(p.legR, rise, -0.16, 0.83, 0.71)
    move(p.armL, limbs, 0.5, 0.78, -0.39)
    move(p.armR, limbs, -0.46, 0.69, -0.47)
  } else if (how === 'body') {
    // Bent double around the blow. Her back leads the way, and hands and feet
    // are still reaching for the fist that left.
    move(p.hip, rise, 0, long ? 1.1 : 0.94, long ? -0.5 : -0.42)
    move(p.pel, rise, long ? 12 : -34, -8 * d, 4 * d)
    move(p.chest, rise, long ? 86 : 44, -13 * d, 7 * d)
    move(p.head, rise, long ? 112 : 60, 7 * d, 8 * d)
    move(p.legL, rise, 0.17, long ? 0.88 : 0.78, long ? 0.48 : 0.42)
    move(p.legR, rise, -0.16, long ? 0.66 : 0.6, long ? 0.42 : 0.47)
    move(p.armL, limbs, 0.27, long ? 1.08 : 1.02, long ? 0.56 : 0.5)
    move(p.armR, limbs, -0.24, long ? 0.9 : 0.83, long ? 0.5 : 0.56)
  } else if (long) {
    // Thrown open like a bow: the head leads, the hips are the top of the arc,
    // and hands and feet are still where the blow found them.
    move(p.hip, rise, 0, chin ? 1.2 : 1.08, -0.3)
    move(p.pel, rise, chin ? -58 : -47, -12 * d, 7 * d)
    move(p.chest, rise, chin ? -112 : -93, -17 * d, 9 * d)
    move(p.head, limbs, chin ? -134 : -114, 12 * d - 12, 9 * d)
    move(p.legL, rise, 0.15, chin ? 0.6 : 0.42, chin ? 0.3 : 0.25)
    move(p.legR, rise, -0.2, chin ? 0.82 : 0.66, chin ? 0.24 : 0.27)
    move(p.armL, limbs, 0.44, chin ? 1.5 : 1.42, -0.37)
    move(p.armR, limbs, -0.55, chin ? 1.3 : 1.19, -0.33)
  } else {
    move(p.hip, rise, 0, chin ? 1.16 : 1.03, chin ? -0.28 : -0.24)
    move(p.pel, rise, chin ? -61 : -42, -6, 5 * d)
    move(p.chest, rise, chin ? -70 : -58, 7 * d, 6 * d)
    move(p.head, limbs, chin ? -66 : -35, 8 * d - 24, 7)
    move(p.legL, rise, 0.16, chin ? 0.57 : 0.39, chin ? 0.44 : 0.39)
    move(p.legR, rise, -0.17, chin ? 0.42 : 0.25, chin ? 0.33 : 0.27)
    move(p.armL, limbs, 0.33, 1.39, chin ? 0.14 : 0.37)
    move(p.armR, limbs, -0.43, 1.02, chin ? 0.49 : 0.52)
  }
  move(p.kneeL, rise, 0.24, 0.95, 0.3)
  move(p.kneeR, rise, -0.3, 0.92, 0.42)
  move(p.ankleL, rise, -24, 7, 6)
  move(p.ankleR, rise, -8, -12, -6)
  // Down. A chin shot comes in on the shoulders with the heels still overhead.
  // On the way she goes on turning over, or she would only be hung up there.
  if (long && !swept) {
    const turn = ramp(0.2, 0.64, x),
      bent = how === 'body'
    add(p.pel, turn, bent ? -62 : -17, 0, 3 * d)
    add(p.chest, turn, bent ? -118 : -12, -6 * d, 4 * d)
    add(p.head, turn, bent ? -142 : -9, 9 * d, 0)
    add(p.legL, turn, 0.03, bent ? 0.46 : 0.17, 0.02)
    add(p.legR, turn, -0.05, bent ? 0.34 : 0.1, 0.05)
    add(p.armL, turn, 0.12, bent ? 0.34 : 0.12, bent ? -0.5 : -0.16)
    add(p.armR, turn, -0.16, bent ? 0.5 : 0.16, bent ? -0.42 : -0.1)
  }
  const drop = ramp(long ? 0.4 : 0.45, 1, x) ** 1.4
  move(p.hip, drop, 0, chin ? 0.34 : 0.15, chin ? -0.36 : -0.3)
  move(p.pel, drop, chin ? -113 : -86, -5, 2 * d)
  move(p.chest, drop, chin ? -112 : -95, 3 * d, 2 * d)
  move(p.head, drop, chin ? -84 : -64, 14 * d, 0)
  move(p.legL, drop, 0.19, chin ? 1.02 : 0.63, chin ? 0.29 : 0.47)
  move(p.legR, drop, -0.17, chin ? 0.83 : 0.47, chin ? 0.43 : 0.51)
  move(p.ankleL, drop, -43, 12, 6)
  move(p.ankleR, drop, -34, -15, -6)
  move(p.armL, drop, 0.55, 0.47, -0.22)
  move(p.armR, drop, -0.53, 0.38, -0.36)
  move(p.poleL, drop, 1, 0.12, -0.3)
  move(p.poleR, drop, -1, 0.12, -0.3)
  // The last blow of a round puts daylight under her.
  if (long) add(p.hip, bell(0.1, 0.95, x), 0, 0.2, 0)
  // Flat out, and limp. Nothing lands square: one leg lies long with its foot
  // fallen open, the other knee stays up for a moment and then gives way.
  const flat = ramp(0, chin ? 9 : 5, after),
    give = ramp(17, 39, after)
  const near = d < 0
  const long_ = near ? p.legR : p.legL,
    bent = near ? p.legL : p.legR
  const w = near ? 1 : -1
  move(p.hip, flat, 0, 0.113, -0.27)
  move(p.pel, flat, -84, -5 * w, 1)
  move(p.chest, flat, -93, 7 * w, 1)
  move(p.head, ramp(0, 3, after), -93, 0, 0)
  move(p.head, ramp(6, 15, after), -86, -9 * w, 0)
  move(p.twist, flat, -13 * w, -5, 0)
  move(p.twist, ramp(5, 17, after), -13 * w, -7, -47)
  move(p.twist, give, -5 * w, -9, -64)
  move(near ? p.armL : p.armR, ramp(0, 4, after), 0.49 * w, 0.06, -0.9)
  move(near ? p.armR : p.armL, ramp(1, 6, after), -0.53 * w, 0.06, -0.53)
  move(near ? p.poleL : p.poleR, flat, w, 0.16, 0.5)
  move(near ? p.poleR : p.poleL, flat, -w, 0.14, -0.35)
  move(long_, ramp(0, 7, after), -0.27 * w, 0.083, 0.57)
  move(bent, ramp(1, 8, after), 0.13 * w, 0.088, 0.24)
  move(bent, give, 0.29 * w, 0.076, 0.37)
  move(near ? p.kneeR : p.kneeL, ramp(0, 6, after), -0.9 * w, 0.72, 0)
  move(near ? p.kneeL : p.kneeR, ramp(0, 6, after), 0.36 * w, 1, 0.12)
  move(near ? p.kneeL : p.kneeR, give, 1.1 * w, 0.26, 0.05)
  const [fallen, planted, spent] = near ? soles.right : soles.left
  const [far, close] = near ? [p.ankleR, p.ankleL] : [p.ankleL, p.ankleR]
  far.lerp(fallen, ramp(2, 11, after))
  close.lerp(planted, ramp(2, 8, after))
  close.lerp(spent, give)
  const hop = bell(1, 11, after) + 0.27 * bell(11, 18, after)
  add(p.hip, hop, 0, chin ? 0.045 : 0.1, -0.03)
  add(p.pel, hop, 7, 0, 0)
  add(p.chest, bell(2, 13, after), 9, 0, 0)
  add(p.head, bell(3, 12, after), 17, 0, 0)
  for (const [q, from, side] of [
    [p.armL, 4, 1],
    [p.armR, 5, -1],
  ] as const)
    add(q, bell(from, from + 9, after), -0.05 * side, 0.1, 0)
  add(p.legL, bell(8, 15, after), 0, 0.055, 0)
  add(p.legR, bell(6, 13, after), 0, 0.075, 0)
}
// The wind goes, the knees go, and then the floor comes up to meet her face.
function fold(p: Shape, t: number, slam: number, d: number) {
  const x = t / slam,
    after = t - slam
  const lift = ramp(0, 0.24, x),
    kneel = ramp(0.24, 0.55, x),
    tip = ramp(0.57, 1, x) ** 1.5
  move(p.hip, lift, 0, 0.95, -0.36)
  move(p.pel, lift, 34, -8, 2 * d)
  move(p.chest, lift, 73, -5, 3 * d)
  move(p.head, lift, 49, 0, 4 * d)
  move(p.armL, lift, 0.12, 0.86, 0.15)
  move(p.armR, lift, -0.11, 0.9, 0.13)
  move(p.legL, lift, 0.13, 0.2, 0.01)
  move(p.legR, lift, -0.14, 0.16, -0.14)
  move(p.ankleL, lift, 24, 5, 0)
  move(p.ankleR, lift, 31, -8, 0)
  move(p.hip, kneel, 0.01, 0.45, -0.31)
  move(p.pel, kneel, 19, -5, 2 * d)
  move(p.chest, kneel, 68, 4 * d, 7 * d)
  move(p.head, kneel, 74, 9 * d, 9 * d)
  move(p.legL, kneel, 0.166, 0.118, -0.61)
  move(p.legR, kneel, -0.151, 0.118, -0.66)
  move(p.ankleL, kneel, 66, 5, 0)
  move(p.ankleR, kneel, 68, -6, 0)
  move(p.kneeL, kneel, 0.32, -0.5, 1)
  move(p.kneeR, kneel, -0.32, -0.5, 1)
  move(p.armL, kneel, 0.15, 0.58, 0.02)
  move(p.armR, kneel, -0.12, 0.55, 0)
  const flat = ramp(0, 5, after),
    give = ramp(13, 33, after)
  move(p.hip, tip, 0, 0.15, -0.3)
  move(p.pel, tip, 81, 0, 4 * d)
  move(p.chest, tip, 92, 0, 5 * d)
  move(p.chest, flat, 95, 0, 4 * d)
  move(p.head, tip, 71, 0, 0)
  move(p.head, flat, 92, 0, 7)
  // Her cheek finds the boards, and the last of her breath lets the rest go.
  move(p.twist, tip, -6, -4, -38)
  move(p.twist, ramp(1, 11, after), -11, -9, -73)
  move(p.legL, tip, 0.17, 0.13, -1.05)
  move(p.legR, tip, -0.19, 0.19, -0.98)
  move(p.legL, flat, 0.21, 0.07, -1.07)
  move(p.legR, flat, -0.25, 0.07, -0.95)
  move(p.legR, give, -0.33, 0.066, -0.87)
  move(p.kneeL, tip, 1, -0.16, 0.1)
  move(p.kneeR, tip, -1, -0.1, 0.16)
  p.ankleL.lerp(soles.prone[0], tip)
  p.ankleR.lerp(soles.prone[1], tip)
  move(p.armL, tip, 0.37, 0.16, 0.3)
  move(p.armR, tip, -0.33, 0.16, 0.05)
  move(p.armL, flat, 0.41, 0.055, 0.49)
  move(p.armR, flat, -0.39, 0.055, -0.06)
  move(p.armR, give, -0.41, 0.05, -0.19)
  move(p.poleL, tip, 1, 0.16, -0.25)
  move(p.poleR, tip, -1, 0.16, 0.3)
  const hop = bell(1, 9, after)
  add(p.hip, hop, 0, 0.045, 0)
  add(p.chest, hop, -5, 0, 0)
  add(p.head, bell(1, 8, after), -11, 0, 0)
  add(p.legL, bell(2, 10, after), 0, 0.1, 0)
  add(p.legR, bell(3, 12, after), 0, 0.16, 0)
}
// How far a body in the air has turned about its own spine.
const corkscrew = (s: StagePose, slam: number) =>
  s.reaction === 'spin' ? 2 * PI * ramp(0, 0.95, s.tick / slam) * (s.variation ? -1 : 1) : 0
// The same turn in the middle of a juggle, which has no floor to be in time for.
const JUGGLED = 24
// A hard landing costs more time than a trip. Lie there, roll to one hip,
// post a hand, and find the feet again.
function floored(p: Shape, s: StagePose) {
  const t = s.tick
  copyShape(laid, p)
  plummet(p, s, SLAM.down)
  const sit = ramp(23, 31, t),
    up = ramp(29, 39, t)
  move(p.hip, sit, -0.044, 0.23, -0.2)
  move(p.pel, sit, -38, -22, 10)
  move(p.chest, sit, -18, -25, 17)
  move(p.head, sit, 2, -8, 6)
  move(p.twist, sit, 0, 0, 0)
  move(p.armL, sit, 0.36, 0.55, 0.19)
  move(p.armR, sit, -0.35, 0.1, -0.33)
  move(p.legL, sit, 0.19, 0.098, 0.36)
  move(p.legR, sit, -0.24, 0.1, 0.11)
  move(p.kneeL, sit, 0.3, 0.92, 0.26)
  move(p.kneeR, sit, -0.9, 0.6, 0.3)
  move(p.ankleL, sit, 0, 14, 0)
  move(p.ankleR, sit, 0, -38, 0)
  move(p.poleL, sit, 0.74, -1, -0.34)
  move(p.poleR, sit, -0.83, -0.4, -0.7)
  add(p.hip, bell(27, 38, t), 0, 0.1, 0)
  add(p.chest, bell(27, 40, t), 31, 0, 0)
  copyShape(p, laid, up)
}
// Down on her knees and both hands, head hanging, and up off the front foot.
function kneel(p: Shape, t: number) {
  const settle = ramp(-1, 5, t) * (1 - ramp(10, 18, t)),
    sag = bell(1, 11, t)
  move(p.hip, settle, 0, 0.45, -0.37)
  move(p.pel, settle, 21, -4, 2)
  move(p.chest, settle, 71, -6, 4)
  move(p.head, settle, 62, -10, 7)
  move(p.legL, settle, 0.166, 0.118, -0.71)
  move(p.legR, settle, -0.151, 0.118, -0.77)
  move(p.kneeL, settle, 0.32, -0.5, 1)
  move(p.kneeR, settle, -0.32, -0.5, 1)
  move(p.ankleL, settle, 66, 5, 0)
  move(p.ankleR, settle, 68, -6, 0)
  move(p.armL, settle, 0.27, 0.06, 0.2)
  move(p.armR, settle, -0.24, 0.06, 0.13)
  move(p.poleL, settle, 1, 0.1, -0.4)
  move(p.poleR, settle, -1, 0.1, -0.4)
  add(p.chest, sag, 9, 0, 0)
  add(p.head, sag, 17, 0, 0)
  add(p.hip, sag, 0, -0.03, 0)
}
function touchedDown(p: Shape, state: StagePose) {
  const compress = (0.7 + 0.3 * ramp(0, 1.4, state.tick)) * (1 - ramp(1, 6, state.tick))
  add(p.hip, compress, 0, -0.126, 0.044)
  add(p.chest, compress, 16, 4, 1)
  add(p.armL, compress, 0.147, -0.157, -0.083)
  add(p.armR, compress, -0.11, -0.192, -0.046)
}
// How a blow sends a body through the air. Under the ribs it folds her, a blow
// that comes round wrings her, and everything else bends her back like a bow.
export type Flight = 'bow' | 'knife' | 'screw'
export const flight = (r?: Reaction): Flight => (facesDown(r) ? 'knife' : r === 'spin' ? 'screw' : 'bow')
// Launched. The stop belongs to the blow that did it, so her feet are still on
// the boards while her chin goes up, and only then does the rest of her follow.
// Nobody sits down in the air: the hips are always the far end of the bend, the
// legs hang off them long, and the whole of her tips over as she goes.
function thrown(p: Shape, state: StagePose) {
  const { tick: t, height = 0.45, juggle = 1 } = state
  const flip = state.variation ? 1 : -1
  const aloft = max(ramp(0, 6, t), ramp(0.08, 0.42, height))
  if (aloft < 1) impact(p, { ...state, action: 'hurt', damage: 1000, impact: max(0.85, state.impact ?? 0) })
  const a = aloft
  const way = flight(state.reaction)
  // A second launch starts from where the first left her, so it tips sooner.
  const over = juggle > 1 ? ramp(3, 16, t) : ramp(7, 23, t)
  const fresh = state.stopped || t < 1 ? ramp(0, 0.055, state.held ?? 0) : 1
  const snap = juggle > 1 ? aloft * fresh * (1 - ramp(3, 13, t)) : 0
  const sway = sin(t * 0.31 + state.clock * 1.7) * 0.035
  // How near the boards are, on the way down.
  const near = ramp(0.4, 0.03, height) * ramp(juggle > 1 ? 7 : 13, juggle > 1 ? 14 : 20, t)
  if (way === 'knife') {
    // Shut round it. Hips high and behind, hands and feet left where she was.
    move(p.hip, a, 0, 1.0 - 0.07 * over, -0.42)
    move(p.pel, a, 44 + 12 * over, 9 * flip, 4 * flip)
    move(p.chest, a, 86 + 12 * over, 13 * flip, 9 * flip)
    move(p.head, a, 96 + 14 * over, 9 * flip, 13 * flip)
    move(p.legL, a, 0.16, 0.3 + 0.03 * over, 0.02 - 0.36 * over + sway)
    move(p.legR, a, -0.17, 0.22 + 0.19 * over, -0.19 - 0.39 * over - sway)
    move(p.kneeL, a, 0.3, -0.25, 0.95)
    move(p.kneeR, a, -0.34, -0.25, 0.9)
    move(p.armL, a, 0.27, 0.57 + 0.05 * over, 0.28 + sway)
    move(p.armR, a, -0.25, 0.5 + 0.13 * over, 0.11 + 0.14 * over - sway)
    move(p.poleL, a, 0.9, 0.2, -0.5)
    move(p.poleR, a, -0.9, 0.2, -0.5)
    move(p.ankleL, a, 52, 4, 0)
    move(p.ankleR, a, 64, -8, 0)
    // Her knees get to the floor first, and then her hands.
    move(p.hip, near, 0, 0.56, -0.36)
    move(p.pel, near, 26, -4, 3 * flip)
    move(p.chest, near, 69, 4 * flip, 6 * flip)
    move(p.head, near, 47, 8 * flip, 8 * flip)
    move(p.legL, near, 0.16, 0.17, -0.62)
    move(p.legR, near, -0.16, 0.2, -0.69)
    move(p.armL, near, 0.27, 0.3, 0.16)
    move(p.armR, near, -0.24, 0.36, 0.1)
    return
  }
  // Chest to the sky. The knees trail under her on the way up, and swing long
  // over the top when her shoulders have gone.
  move(p.hip, a, 0, 0.86 - 0.05 * over, -0.07)
  move(p.pel, a, -34 - 42 * over, (13 - 4 * over) * flip, 7 * flip)
  move(p.chest, a, -82 - 17 * over, (19 + 3 * over) * flip, 11 * flip)
  move(p.head, a, -108 - 6 * over, 15 * flip, 9 * flip)
  move(p.legL, a, 0.17, 0.2 + 0.72 * over, -0.19 + 0.8 * over + sway)
  move(p.kneeL, a, 0.24, 0.3 + 0.55 * over, 1 - 0.55 * over)
  move(p.legR, a, -0.2, 0.33 + 0.2 * over, -0.42 + 1.03 * over - sway)
  move(p.kneeR, a, -0.34, 0.25 + 0.6 * over, 1 - 0.5 * over)
  move(p.armL, a, 0.52, 1.36 - 0.09 * over, -0.31 - 0.24 * over - sway)
  move(p.armR, a, -0.5, 0.86 + 0.26 * over, -0.66 - 0.13 * over + sway)
  move(p.poleL, a, 1, -0.2, -0.35)
  move(p.poleR, a, -1, -0.1, 0.25)
  move(p.ankleL, a, 62 - 88 * over, 6, 0)
  move(p.ankleR, a, 71 - 60 * over, -12, 0)
  if (snap) {
    // Hit again in the air. It opens her further than she should go, one leg
    // kicked out long from under her and the other thrown behind.
    move(p.hip, snap, 0, 0.93, -0.12)
    move(p.pel, snap, -47, -22 * flip, -9 * flip)
    move(p.chest, snap, -104, 38 * flip, 16 * flip)
    move(p.head, snap, -122, 27 * flip, 19 * flip)
    const long = flip > 0 ? p.legL : p.legR,
      back = flip > 0 ? p.legR : p.legL
    move(long, snap, 0.25 * flip, 0.3, 0.4)
    move(back, snap, -0.26 * flip, 0.36, -0.46)
    move(p.armL, snap, 0.68, 1.3, -0.37)
    move(p.armR, snap, -0.64, 1.08, -0.67)
  }
  // Flat to the boards, so that what lands is her back and not her feet.
  move(p.hip, near, 0, 0.44, -0.14)
  move(p.pel, near, -69, -8, 6 * flip)
  move(p.chest, near, -76, -6, 10 * flip)
  move(p.head, near, -49, 4, 8 * flip)
  move(p.legL, near, 0.19, 0.36, 0.53)
  move(p.legR, near, -0.19, 0.25, 0.37)
  move(p.armL, near, 0.49, 0.62, -0.31)
  move(p.armR, near, -0.42, 0.32, -0.49)
}
function showcase(p: Shape, state: StagePose, k: boolean) {
  const u = state.clock * 2.9,
    h = sin(u) * 0.007,
    l = cos(u * 0.55)
  p.hip.set(-0.023, 0.912 + h, 0.032)
  p.chest.set(3 + sin(u) * 0.9, k ? 24 : -30, (k ? -6 : 6) + l)
  p.pel.set(1, k ? 20 : -19, k ? -5 : 3)
  p.head.set(k ? 4 : 1, -6 + (state.turn ?? 0) + 2 * l, (k ? -6 : 4) + sin(u * 0.75) * 2)
  p.legL.set(0.203, 0.099, 0.117)
  p.legR.set(-0.162, 0.098, -0.17)
  p.ankleR.set(0, -22, 0)
  if (k) {
    p.armR.set(-0.141, 1.361 + 0.009 * l, 0.228)
    p.armL.set(0.246, 0.913 + h, 0.203)
    p.poleR.set(-0.46, -1, -0.3)
    p.poleL.set(0.34, -1, -0.6)
    p.roll.y = -0.55
  } else {
    p.armL.set(0.143, 1.317 - h, 0.29)
    p.armR.set(-0.206, 1.058 + h, 0.021)
    p.poleL.set(0.4, -1, -0.1)
    p.poleR.set(-0.36, -0.91, -0.81)
    p.roll.x = 0.71
  }
}
function ending(p: Shape, state: StagePose, k: boolean) {
  const t = state.tick
  if (state.action === 'fall') return plummet(p, state, SLAM.fall)
  const win = state.action === 'win'
  const a = win ? ramp(3, 43, t) : 1 - ramp(33, 73, t)
  const wave = sin(state.clock * 3)
  move(p.hip, a, -0.034, 0.924 + 0.006 * wave, 0.01)
  move(p.pel, a, 1, -24, 4)
  move(p.chest, a, 1 + wave, -32, 1)
  move(p.head, a, -2 + 3 * wave, -6 + (state.turn || 0), -4)
  move(p.legL, a, 0.102, 0.098, 0.202)
  move(p.legR, a, -0.171, 0.098, -0.164)
  move(p.ankleR, a, 0, -40, 0)
  move(p.armL, a, 0.268, 0.941, 0.198)
  move(p.armR, a, -0.251, 0.946, -0.031)
  if (k) {
    const raise = win ? ramp(46, 81, t) : bell(0, 50, t)
    // In her entrance the fist comes up well in front of her, elbow out, so the
    // arm never has to pass through her jacket.
    move(p.armR, raise, win ? -0.22 : -0.05, win ? 1.855 : 1.41, win ? 0.01 : 0.34)
    if (!win) move(p.poleR, raise, -1, -0.62, 0.1)
    move(p.head, raise, win ? -3 : 12, win ? -3 + (state.turn || 0) : -4, 4)
  } else {
    move(p.armL, a, 0.07, 1.27, 0.32)
    move(p.poleL, a, 0.35, -1, 0.22)
    move(p.armR, a, -0.188, 1.124, 0.084)
    add(p.head, a, 3, 0, 9)
    if (win) {
      const flourish = ramp(19, 58, t)
      const bow = bell(21, 90, t)
      add(p.head, bow, 23, -3, 0)
      move(p.armL, flourish, 0.078, 1.236 + 0.008 * wave, 0.318)
      move(p.armR, flourish, -0.074, 1.254 + 0.008 * wave, 0.308)
      p.poleR.set(-0.625, -1, -0.05)
    }
  }
}

// Aim a segment's rest axis at its target while retaining a meaningful bend plane.
function basis(dir: V, pole: V) {
  const z = new V().crossVectors(dir, pole).normalize()
  if (z.lengthSq() < 0.001) z.set(1, 0, 0)
  return new Q().setFromRotationMatrix(new Matrix4().makeBasis(dir, new V().crossVectors(z, dir), z))
}
// The fastest an arm segment may turn, in radians a second.
const ARM_RATE = 48
class Chain {
  top: Bone
  mid: Bone
  end: Bone
  a: number
  b: number
  baseA: Q
  baseB: Q
  lastAxis = new V()
  lastDir = new V()
  lastUpper = new Q()
  lastLower = new Q()
  leg: boolean
  constructor(actor: Actor, side: string, leg: boolean) {
    const bones = actor.bones
    this.leg = leg
    this.top = bones[side + (leg ? 'UpperLeg' : 'UpperArm')]
    this.mid = bones[side + (leg ? 'LowerLeg' : 'LowerArm')]
    this.end = bones[side + (leg ? 'Foot' : 'Hand')]
    this.a = this.mid.position.length()
    this.b = this.end.position.length()
    const pole = leg ? front : back
    this.baseA = basis(this.mid.position.clone().normalize(), pole).invert()
    this.baseB = basis(this.end.position.clone().normalize(), pole).invert()
  }
  solve(goal: V, pole: V, dt: number, reset: boolean, origin: V, parent: Q, floor = -9) {
    const root = this.top.position.clone().applyQuaternion(parent).add(origin)
    const dir = goal.clone().sub(root)
    const span = this.a + this.b
    const soft = goal.y > 0.26 ? 0.084 : 0.005
    const d = max(abs(this.a - this.b) + (this.leg ? 0.018 : 0.09), dir.length())
    // Soften the last few centimetres of extension. The raw cosine-law
    // solution otherwise straightens a knee abruptly as it reaches full length.
    let distance = d > span - soft ? span - max(0.00048, soft * Math.exp((span - soft - d) / soft)) : d
    dir.normalize()
    // Retain the previous bend plane through singularities. A pole near the
    // limb axis must not suddenly swap the elbow or knee to the other side.
    // Grounded feet remain locked. Limit the free swing in radians / second.
    const along = this.lastDir
    if (!reset) {
      const arc = along.angleTo(dir),
        allowed = dt * (this.leg ? 25 : 20)
      if (arc > allowed) {
        const rot = new Q().setFromUnitVectors(along, dir)
        dir
          .copy(along)
          .applyQuaternion(new Q().slerp(rot, allowed / arc))
          .normalize()
      }
    }
    // A leg still swinging towards its mark points somewhere steeper than it
    // should. Bend the knee until it gets there, or the shoe cuts the floor.
    if (dir.y < 0 && root.y + dir.y * distance < floor)
      distance = max(abs(this.a - this.b) + 0.018, (floor - root.y) / dir.y)
    const axis = pole.clone().addScaledVector(dir, -pole.dot(dir))
    const plane = this.lastAxis.clone().addScaledVector(dir, -this.lastAxis.dot(dir))
    if (!reset && plane.lengthSq() > 0.0001) {
      plane.normalize()
      if (axis.lengthSq() < 1e-6) axis.copy(plane)
      else {
        axis.normalize()
        const turn = Math.atan2(dir.dot(plane.clone().cross(axis)), plane.dot(axis))
        const bound = (this.leg ? 23 : 17) * dt
        axis.copy(plane).applyAxisAngle(dir, clamp(turn, -bound, bound))
      }
    } else if (axis.lengthSq() < 1e-6) {
      axis.crossVectors(dir, abs(dir.x) < 0.94 ? v(1, 0, 0) : v(0, 0, 1))
    }
    axis.normalize()
    this.lastAxis.copy(axis)
    this.lastDir.copy(dir)
    const axial = (distance * distance + this.a * this.a - this.b * this.b) / (2 * distance)
    const offset = sqrt(max(0, this.a * this.a - axial * axial))
    // Both segment directions are already known in model space. Carry
    // their rotations straight through the chain instead of walking the
    // transform tree for each of the shoulder, elbow, knee and ankle.
    const upper = dir.clone().multiplyScalar(axial).addScaledVector(axis, offset)
    const lower = dir.multiplyScalar(distance).sub(upper)
    const rootRotation = basis(upper.normalize(), axis).multiply(this.baseA)
    const jointRotation = basis(lower.normalize(), axis).multiply(this.baseB)
    // An arm turns on a light elbow, so a fold, a reach and a change of bend
    // plane can add up to a flicker. Trail by a frame instead.
    if (!this.leg && !reset)
      for (const [from, to] of [
        [this.lastUpper, rootRotation],
        [this.lastLower, jointRotation],
      ]) {
        const arc = from.angleTo(to)
        if (arc > ARM_RATE * dt) to.copy(from.clone().slerp(to, (ARM_RATE * dt) / arc))
      }
    this.lastUpper.copy(rootRotation)
    this.lastLower.copy(jointRotation)
    this.top.quaternion.copy(parent).invert().multiply(rootRotation)
    this.mid.quaternion.copy(rootRotation).invert().multiply(jointRotation)
    return jointRotation
  }
}
// How thick the body is at each joint that can touch down in a roll.
const tucked = [
  ['Head', 0.05],
  ['LHand', 0.03],
  ['RHand', 0.03],
  ['LLowerArm', 0.04],
  ['RLowerArm', 0.04],
  ['LLowerLeg', 0.05],
  ['RLowerLeg', 0.05],
] as const
// Her eyes stay on the rival: down at one on the floor, up at one in the air.
// A strike or a blow moves the head itself, and the gaze waits.
function regard(p: Shape, state: StagePose) {
  const { action, tick } = state
  const hold =
    action === 'ready' || action === 'guard' || action === 'step' || action === 'landing'
      ? 1
      : action === 'win'
        ? 1 - ramp(22, 52, tick)
        : action === 'block'
          ? 0.5
          : action === 'down'
            ? 0.7 * ramp(27, 40, tick)
            : 0
  if (hold) p.head.x += hold * clamp(state.sight ?? 0, -32, 36)
}
// Every blow to the head goes to where that head is.
function homeIn(p: Shape, move: Strike, t: number, brow: number) {
  const { start, end } = moves[move],
    b = t - start
  const lift = correction(move, brow) * ramp(0.4, 1, t / start) * (1 - ramp(3, 0.45 * (end - start), b))
  const limb = hand[move]
  const q = /Hand|Arm/.test(limb) ? (limb[0] === 'L' ? p.armL : p.armR) : limb[0] === 'L' ? p.legL : p.legR
  q.y += lift
  p.hip.y += 0.24 * lift
}
// What she hits gives way, and she goes in after it: hips, shoulders, then limb.
function goIn(p: Shape, move: Strike, by: number) {
  const limb = hand[move]
  const arm = /Hand|Arm/.test(limb),
    whole = /Head|Upper|LowerLeg/.test(limb)
  if (!whole) (arm ? (limb[0] === 'L' ? p.armL : p.armR) : limb[0] === 'L' ? p.legL : p.legR).z += by
  else if (limb === 'RLowerLeg') p.legR.z += by
  p.hip.z += by * (whole ? 1 : 0.55)
  p.hip.y -= 0.12 * by
  if (arm) p.chest.x += 38 * by
}
// Where a hand comes down to hold her up.
const posted = new Set<string>(['sunwheel', 'rasteira', 'down'])
const laidOut = [...tucked, ['Hips', 0.09], ['UpperChest', 0.1]] as const
const facedown = [...tucked, ['Hips', 0.12], ['UpperChest', 0.112]] as const
export class Animator {
  actor: Actor
  p = shape()
  raw = shape()
  source = shape()
  lastState = ''
  lastTick = 0
  held = 0
  target?: number
  blend = 0
  blendDuration = 0
  first = true
  legs: Chain[]
  arms: Chain[]
  shoulder: V[]
  strands: Strand[]
  // The air that hair and cloth hang in, in metres a second squared.
  wind = v()
  // The turn of the current strike, and what is left of one cut short.
  turned = 0
  slack = 0
  turning = ''
  // The same for a body wrung round in the air.
  wrung = 0
  coil = 0
  // Caught again so near the boards that there is no room left to turn in.
  private skims = false
  falling = false
  talking = false
  facing = new Q()
  // Which way each hand faces while it rests on the floor.
  palms = [new Q(), new Q()]
  planted = [false, false]
  strideMix = new V()
  soles = [0, 1].map(() => ({ fixed: false, world: v(), offset: v() }))
  constructor(actor: Actor) {
    this.actor = actor
    this.legs = ['L', 'R'].map((side) => new Chain(actor, side, true))
    this.arms = ['L', 'R'].map((side) => new Chain(actor, side, false))
    this.shoulder = this.arms.map((a) => a.top.position.clone())
    this.strands = dress(actor)
  }
  reset() {
    this.first = true
  }
  plantFeet(state: StagePose, dt: number, reset: boolean) {
    const {
      p,
      actor: { figure },
    } = this
    const walking = state.action === 'ready' && Math.hypot(state.forward, state.lateral) > 0.55
    for (const [i, hold] of this.soles.entries()) {
      if (reset || state.action !== 'ready') {
        hold.fixed = false
        hold.offset.set(0, 0, 0)
        continue
      }
      const foot = i ? p.legR : p.legL
      // Compensate for turning around the opponent. Anchor the ball of
      // the planted foot in the arena rather than the ankle in model space.
      const loaded = walking && cos(2 * PI * state.walk + i * PI) < 0
      if (loaded) {
        const ankle = i ? p.ankleR : p.ankleL
        const ball = v(0, -0.094, 0.16).applyQuaternion(xyz(ankle)).add(foot)
        if (!hold.fixed) {
          figure.localToWorld(hold.world.copy(ball).add(hold.offset))
          hold.fixed = true
        }
        const offset = figure.worldToLocal(hold.world.clone()).sub(ball)
        offset.y = 0
        // Release progressively during a direction reversal or a ring stop.
        hold.offset.add(
          offset
            .clampLength(0, 0.145)
            .sub(hold.offset)
            .clampLength(0, dt * 1.12),
        )
      } else {
        hold.fixed = false
        hold.offset.multiplyScalar(Math.exp(-24 * dt))
      }
      foot.add(hold.offset)
    }
  }
  // How long a new action takes to take over the body. A punch cuts in at
  // once. A leg still in the air or a body still turning needs more room.
  private handoff(action: State) {
    const from = this.lastState as State,
      struck = isAttack(from),
      interrupted = struck || from === 'tumble'
    const raised = max(this.p.legL.y, this.p.legR.y) > 0.69
    const turned = from === 'compass'
    if (isAttack(action)) {
      const room = (moves[action].start - 1) / 60
      // Plant an extended kicking leg before transferring weight to the
      // opposite foot. Keep the short blend on punches and normal footwork.
      // A spin starts at full speed, so the arms open into it later.
      if (action === 'spiral') return 0.15
      if (raised && (interrupted || from === 'step')) return min(0.16, room)
      if (interrupted) return min(0.114, room)
      return from === 'step' || moves[action].start > 9 ? min(0.084, room) : 0.069
    }
    switch (action) {
      case 'hurt':
      case 'block':
      case 'fall':
        // Up off her knees is a long way for a leg to come in one frame.
        if (from === 'crumple') return 0.125
        // A second blow may send her head right around from where the first left it.
        if (from === 'hurt') return 0.056
        return turned ? 0.19 : interrupted || from === 'burst' ? (raised ? 0.135 : 0.104) : 0.049
      case 'crumple':
      case 'stagger':
        return turned ? 0.19 : from === 'armada' ? 0.26 : raised ? 0.16 : 0.085
      case 'tumble':
        return turned ? 0.17 : 0.115
      case 'jump':
        return interrupted ? (raised ? 0.117 : 0.092) : 0.049
      case 'landing':
        return inFlight(from) ? 0.108 : 0.074
      case 'step':
        // A surge cuts a strike short, so the leg comes down on the move.
        return turned
          ? 0.3
          : struck
            ? raised
              ? 0.262
              : 0.2
            : from === 'hurt' || from === 'block'
              ? 0.11
              : 0.135
      case 'down':
        // A body swept or thrown from its feet still has to travel to the floor.
        return from === 'crumple' ? 0.16 : from === 'tumble' ? 0.092 : 0.24
      case 'ready':
      case 'guard':
        return from === 'burst' || from === 'step' ? 0.15 : from === 'landing' ? 0.115 : 0.09
      default:
        return 0.092
    }
  }
  // Whatever comes round lowest carries the weight. Ride over each part in
  // turn rather than through the floor.
  private settle(parts: readonly (readonly [string, number])[]) {
    const { figure, bones: b } = this.actor
    const at = v()
    figure.updateMatrixWorld(true)
    let low = 0
    for (const [part, pad] of parts) low = min(low, b[part].matrixWorld.elements[13] - pad)
    for (const foot of [b.LFoot, b.RFoot])
      for (const z of [-0.04, 0.198])
        for (const x of [-0.043, 0.043]) low = min(low, foot.localToWorld(at.set(x, -0.094, z)).y)
    figure.position.y -= low
  }
  apply(state: StagePose, dt: number, instant = false) {
    const { actor, p, raw } = this
    const k = actor.id === 'kaia',
      { action, clock, tick } = state
    const stateKey = action === 'guard' && state.guardLow ? 'duck' : (state.gesture ?? action)
    let cut = false
    if (
      this.lastState !== stateKey ||
      (tick < this.lastTick - 0.5 &&
        (isAttack(action) || action === 'tumble' || action === 'hurt' || action === 'block'))
    ) {
      copyShape(this.source, p)
      // Nobody is in a hurry while they are talking.
      this.blendDuration = state.gesture || this.talking ? 0.36 : this.handoff(action)
      this.talking = !!state.gesture
      this.blend = this.blendDuration
      this.held = 0
      cut = true
      this.falling = this.lastState === 'tumble' || this.lastState === 'crumple'
      this.lastState = stateKey
    }
    this.lastTick = tick
    // Counted here, because nothing in the fight's own clock moves in a stop. It
    // stays put once the ring lets go, and the pose lets go of it.
    if (state.stopped) this.held += dt
    if (this.held && state.held === undefined) state = { ...state, held: this.held }
    stance(raw, state, actor.id, this.strideMix, this.first || instant ? 1 : dt)
    if (action === 'jump' || inFlight(action)) {
      airborne(raw, state, k)
      airStyle(raw, state, actor.id)
    } else if (action === 'landing') touchedDown(raw, state)
    else if (action === 'tumble') thrown(raw, state)
    else if (action === 'clinch' || action === 'caught' || action === 'throw') grapple(raw, state, k)
    else if (action === 'stagger' || action === 'parry' || action === 'roll' || action === 'down')
      defense(raw, state, this.falling)
    else if (isAttack(action)) {
      const base = poseStrike[action]?.base ?? action
      if ((legs as readonly string[]).includes(base))
        kick(raw, base, tick, state.gap, state.defended, action, state.held)
      else punch(raw, base, tick, state.gap, state.defended, action)
      poseStrike[action]?.pose(raw, state)
      // The eye stays on the target until the blow lands, and not after.
      if (tick < moves[action].start) this.target = state.brow
      if (this.target) homeIn(raw, action, tick, this.target)
      if (state.into) goIn(raw, action, state.into)
      if (state.glance) {
        raw.head.y += state.glance * (max(min(raw.head.y, -44), raw.chest.y - 82) - raw.head.y)
        raw.head.x -= 7 * state.glance
      }
    } else if (action === 'show') {
      if (state.gesture) converse(raw, state, actor.id)
      else showcase(raw, state, k)
    } else if (action === 'ready' && state.gesture) agree(raw)
    else if (action === 'guard') protect(raw, !!state.guardLow)
    else if (action === 'hurt' || action === 'block') impact(raw, state)
    else if (action === 'crumple') collapse(raw, state)
    else if (action === 'burst') release(raw, state)
    else if (action === 'fall' || action === 'win' || action === 'intro') ending(raw, state, k)
    if (
      action === 'win' ||
      action === 'intro' ||
      (action === 'show' && !state.gesture) ||
      action === 'throw'
    )
      flair(raw, state, actor.id)
    if (action === 'guard' || action === 'block') guardStyle(raw, state, actor.id)
    regard(raw, state)
    copyShape(p, raw)
    if (this.first || instant) this.blend = 0
    if (this.blend > 0) {
      this.blend = max(0, this.blend - dt)
      copyShape(p, this.source, ramp(0, this.blendDuration, this.blend))
    }
    this.plantFeet(state, dt, instant || this.first)
    // The toe is further from the ankle than the heel. Correct its
    // contact height before IK, including when pivoting on a raised heel.
    const floors = [-9, -9]
    const slam = action === 'fall' ? SLAM.fall : action === 'down' && state.felled ? SLAM.down : 0
    if (!slam || (action === 'down' && tick > 24)) {
      let lower = 0
      for (const j of [0, 1]) {
        const ankle = j ? p.ankleR : p.ankleL,
          foot = j ? p.legR : p.legL
        const z = ankle.x >= 0 ? 0.203 : -0.048
        const ground = -v(ankle.z >= 0 ? -0.043 : 0.043, -0.094, z).applyQuaternion(xyz(ankle)).y
        floors[j] = ground + 0.002
        foot.y = max(foot.y, floors[j])
        if (foot.y > 0.21) continue
        const joint = this.legs[j].top.position.clone().applyQuaternion(rolled(p.pel, p.twist.x)).add(p.hip)
        const span = this.legs[j].a + this.legs[j].b - 0.004
        const projected = (joint.x - foot.x) ** 2 + (joint.z - foot.z) ** 2
        const dz = joint.y - foot.y - sqrt(max(0, span * span - projected))
        lower = max(lower, min(0.063, dz) * ramp(0.21, 0.135, foot.y))
      }
      p.hip.y -= lower
    }
    // Model-space IK is independent of the arena transform, including
    // the negative scale of the right-hand fighter. Traverse the torso once.
    const { figure, bones: b } = actor
    const yaw = figure.quaternion,
      sc = figure.scale
    b.Hips.position.copy(p.hip)
    const upper = rolled(p.chest, p.twist.y),
      face = rolled(p.head, p.twist.z)
    b.Hips.quaternion.copy(rolled(p.pel, p.twist.x))
    const relative = b.Hips.quaternion.clone().invert().multiply(upper)
    b.Spine.quaternion.identity().slerp(relative, 0.26)
    b.Chest.quaternion.identity().slerp(relative, 0.38)
    b.UpperChest.quaternion.identity().slerp(relative, 0.36)
    b.Neck.quaternion.identity().slerp(upper.clone().invert().multiply(face), 0.36)
    const chestRotation = b.Hips.quaternion.clone()
    const chest = p.hip.clone()
    const offset = new V()
    for (const part of [b.Spine, b.Chest, b.UpperChest]) {
      chest.add(offset.copy(part.position).applyQuaternion(chestRotation))
      chestRotation.multiply(part.quaternion)
    }
    b.Head.quaternion.copy(chestRotation).multiply(b.Neck.quaternion).invert().multiply(face)
    for (const i of [0, 1]) {
      const a = this.arms[i],
        l = this.legs[i]
      const reach = i ? p.reach.y : p.reach.x
      a.top.position.copy(this.shoulder[i]).addScaledVector(front, reach)
      // Shoulder sockets have fixed translations in the shared rig.
      const shoulder = offset.copy(a.top.parent!.position).applyQuaternion(chestRotation).add(chest)
      const hand = i ? p.armR : p.armL
      const forearm = a.solve(
        hand,
        i ? p.poleR : p.poleL,
        dt,
        instant || this.first,
        shoulder,
        chestRotation,
      )
      const roll = new Q().setFromAxisAngle(a.end.position.clone().normalize(), i ? -p.roll.y : p.roll.x)
      a.mid.quaternion.multiply(roll)
      // A hand that takes her weight bends at the wrist and lies palm down,
      // turned whichever way its forearm already faces.
      a.end.quaternion.identity()
      const press = posted.has(action) ? ramp(0.24, 0.08, hand.y) : 0
      if (press || this.planted[i]) {
        forearm.multiply(roll)
        const palm = new Q(0, forearm.y, 0, forearm.w).normalize()
        const local = forearm.clone().invert()
        // A forearm that rolls past upright would turn the hand half round in
        // one picture. From the moment it reaches for the floor, a hand turns no
        // faster than a wrist can, until it has caught up with the arm again.
        const rest = this.palms[i],
          fresh = !this.planted[i]
        if (fresh) rest.copy(forearm)
        forearm.slerp(palm, press)
        if (instant || this.first) rest.copy(forearm)
        else if (!fresh) rest.rotateTowards(forearm, dt * 30)
        a.end.quaternion.copy(local).multiply(rest)
        this.planted[i] = press > 0 || rest.angleTo(forearm) > 0.01
      }
      const shin = l.solve(
        i ? p.legR : p.legL,
        i ? p.kneeR : p.kneeL,
        dt,
        instant || this.first,
        p.hip,
        b.Hips.quaternion,
        floors[i],
      )
      l.end.quaternion
        .copy(shin)
        .invert()
        .multiply(xyz(i ? p.ankleR : p.ankleL))
    }
    // If a sidestep beat a locked punch, let the feet turn back into guard
    // over several pictures. Strike and hit timing stay on the fight clock.
    if (this.first || instant) this.facing.copy(yaw)
    else this.facing.rotateTowards(yaw, dt * (isAttack(action) ? 18 : 11))
    figure.quaternion.copy(this.facing)
    // Root-space spin keeps the hip, head, legs and accessories coherent.
    const turn = spins(action, tick) ?? 0
    if (instant || this.first) this.slack = 0
    else {
      // A turn cut short unwinds the short way round, never faster than a
      // real one, even while the next strike is already starting its own.
      // The picture that cuts it short still shows where the body had got to.
      if (this.turning !== stateKey) this.slack += this.turned - turn
      const left = Math.atan2(sin(this.slack), cos(this.slack))
      const most = this.turning === stateKey ? 22 * dt : 0
      this.slack = left - clamp(left * (1 - Math.exp(-26 * dt)), -most, most)
    }
    this.turning = stateKey
    this.turned = turn
    figure.rotateY((turn + this.slack) * sc.x)
    if (action === 'roll' && tick >= 3 && tick <= 19) {
      const across = state.dashSide ?? 0
      const axis = v(-max(0.18, abs(state.dashForward ?? -1)), 0, -across * sc.x).normalize()
      // Rotate about the tucked hip, never the scene origin. Keep the body
      // clear of the floor as the shoulders and then the back take the load.
      const q = new Q().setFromAxisAngle(axis, 2 * PI * ramp(3, 19, tick))
      const offset = v(0, 0.393, 0)
      const shift = offset.clone().sub(offset.applyQuaternion(q))
      shift.y += bell(4, 16, tick) * 0.123
      figure.position.add(shift.applyQuaternion(figure.quaternion))
      figure.quaternion.multiply(q)
      this.settle(tucked)
    }
    // About the spine and through the hips, so the head stays on its arc. A turn
    // that the next blow or the floor cuts short still has to come round.
    if (cut || instant) this.skims = (state.juggle ?? 1) > 1 && (state.height ?? 1) < 0.34
    const wrung =
      slam || (action === 'tumble' && flight(state.reaction) === 'screw' && !this.skims)
        ? corkscrew(state, slam || JUGGLED)
        : 0
    if (instant || this.first) this.coil = 0
    else {
      if (cut) this.coil += this.wrung - wrung
      const left = Math.atan2(sin(this.coil), cos(this.coil))
      this.coil = left - clamp(left * (1 - Math.exp(-19 * dt)), -22 * dt, 22 * dt)
    }
    this.wrung = wrung
    const spin = wrung + this.coil
    if (abs(spin) > 0.001) {
      const axis = v(0, 1, 0).applyQuaternion(b.Hips.quaternion)
      axis.x *= sc.x
      const q = new Q().setFromAxisAngle(axis, spin * sc.x)
      const pivot = p.hip.clone()
      pivot.x *= sc.x
      const shift = pivot.clone().sub(pivot.applyQuaternion(q))
      figure.position.add(shift.applyQuaternion(figure.quaternion))
      figure.quaternion.multiply(q)
      if (!slam) this.settle(laidOut)
    }
    if (slam) this.settle(facesDown(state.reaction, action === 'fall') ? facedown : laidOut)
    figure.updateMatrixWorld(true)
    for (const strand of this.strands) strand.step(dt, clock, instant || this.first, this.wind)
    this.first = false
  }
}
