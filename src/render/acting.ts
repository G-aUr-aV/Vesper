import type { Identity } from '../sim/moves.ts'
import { star } from '../sim/moves.ts'
import type { Shape, StagePose } from './pose.ts'
import { add, move, ramp, bell } from './targets.ts'

const { sin, cos, PI } = Math

// Two people talking, rather than two people about to hit each other. Weight
// sinks into one leg, hands come down, and each of them has her own way of
// standing about. Angles below zero open a body toward the camera, and the
// right-hand speaker is the mirror image, so both are always seen three
// quarters on.
type Manner = {
  // Breaths, and how much of her moves with them.
  tempo: number
  sway: number
  // Where her hands go when they have nothing to do.
  left: readonly [number, number, number]
  right: readonly [number, number, number]
  stance: number
  chin: number
  tilt: number
}
const manners: Record<Identity, Manner> = {
  // On the balls of her feet, as if the bell might still go.
  kaia: {
    tempo: 3.4,
    sway: 1.5,
    left: [0.279, 0.94, 0.117],
    right: [-0.287, 0.925, 0.083],
    stance: 1.18,
    chin: 1,
    tilt: -5,
  },
  // Nothing moves that does not have to.
  elara: {
    tempo: 1.7,
    sway: 0.45,
    left: [0.226, 0.872, 0.047],
    right: [-0.221, 0.869, 0.014],
    stance: 0.82,
    chin: -3,
    tilt: 4,
  },
  // There is always a beat going somewhere.
  rumi: {
    tempo: 5.2,
    sway: 1.35,
    left: [0.264, 0.921, 0.151],
    right: [-0.271, 0.902, 0.098],
    stance: 1.1,
    chin: 2,
    tilt: -6,
  },
  zuri: {
    tempo: 2.9,
    sway: 2.3,
    left: [0.291, 0.907, 0.036],
    right: [-0.296, 0.921, 0.101],
    stance: 1.24,
    chin: -4,
    tilt: -7,
  },
  // Hands together in front of her, where a book would be.
  veyra: {
    tempo: 1.9,
    sway: 0.6,
    left: [0.058, 1.041, 0.241],
    right: [-0.041, 1.017, 0.233],
    stance: 0.78,
    chin: -2,
    tilt: 5,
  },
  tara: {
    tempo: 1.5,
    sway: 0.5,
    left: [0.287, 0.892, 0.072],
    right: [-0.289, 0.889, 0.041],
    stance: 1.31,
    chin: 1,
    tilt: 0,
  },
  vesper: {
    tempo: 1.3,
    sway: 0.9,
    left: [0.334, 0.967, 0.131],
    right: [-0.331, 0.954, 0.112],
    stance: 0.5,
    chin: 3,
    tilt: 3,
  },
}

// Hands up, and low enough to still see who is behind them.
export function agree(p: Shape) {
  add(p.armL, 1, 0.034, -0.158, 0.03)
  add(p.armR, 1, -0.034, -0.17, 0.03)
}
export function converse(p: Shape, s: StagePose, id: Identity) {
  const way = manners[id]
  const t = s.clock,
    since = s.tick / 60,
    a = ramp(0, 0.34, since),
    talk = s.talk ?? 0
  const u = t * way.tempo,
    breathe = sin(u),
    lean = sin(t * 0.47 + way.tempo) * way.sway
  // The weight is on the far leg, and the near knee has nothing to do.
  const w = way.stance
  p.hip.set(-0.021 + 0.007 * lean, 0.909 + 0.004 * breathe, -0.012)
  p.pel.set(1, -24 + 1.4 * lean, 3)
  p.chest.set(1 + 0.9 * breathe, -31 + 1.9 * lean, -2 - 0.6 * lean)
  p.head.set(way.chin + 2.4 * sin(u * 0.5), -17 + (s.turn ?? 0) + 2 * lean, way.tilt * 0.6)
  p.legL.set(0.117 * w, 0.098, 0.146)
  p.legR.set(-0.129 * w, 0.098, -0.117)
  p.ankleL.set(0, 9, 0)
  p.ankleR.set(0, -41, 0)
  p.kneeL.set(0.24, 0, 1)
  p.kneeR.set(-0.62, 0, 0.78)
  p.armL.set(way.left[0], way.left[1] + 0.006 * breathe, way.left[2])
  p.armR.set(way.right[0], way.right[1] + 0.006 * breathe, way.right[2])
  p.poleL.set(0.72, -0.36, -0.9)
  p.poleR.set(-0.72, -0.36, -0.9)
  p.roll.set(0.2, -0.2, 0)
  p.reach.set(0, 0, 0)
  if (id === 'rumi') {
    // One heel keeps time whatever she is saying.
    p.ankleL.x += 9 * Math.max(0, sin(t * 11.3))
    p.armL.y += 0.011 * Math.max(0, sin(t * 11.3))
  } else if (id === 'zuri') p.hip.x += 0.016 * sin(t * 1.9)
  else if (id === star) {
    const swell = sin(t * 1.94)
    p.hip.set(0.01, 0.962 + 0.016 * swell, -0.01)
    p.legL.set(0.074, 0.281 + 0.018 * swell, 0.127)
    p.legR.set(-0.071, 0.186, -0.061)
    p.ankleL.set(49, 0, 0)
    p.ankleR.set(62, 0, 0)
    for (const q of [p.armL, p.armR]) q.y += 0.05 + 0.014 * swell
  }
  pose(p, s, id, a, since, breathe)
  // A speaker nods her way through a line, and her hand comes along.
  add(p.head, talk, 5.5 * sin(t * 7.3), 2.2 * sin(t * 4.1), 2 * sin(t * 3.3))
  add(p.chest, talk, 1.6 * sin(t * 7.3 - 0.5), 0, 0)
  if (s.gesture === 'open' || s.gesture === 'point')
    add(p.armL, talk, 0, 0.034 * sin(t * 6.1), 0.021 * cos(t * 6.1))
}
function pose(p: Shape, s: StagePose, id: Identity, a: number, since: number, breathe: number) {
  const lift = id === star ? 0.05 : 0
  switch (s.gesture) {
    case 'open':
      // Palm up, an arm's length short of her.
      move(p.armL, a, 0.229, 1.142 + lift, 0.403)
      move(p.poleL, a, 0.66, -1, -0.28)
      move(p.roll, a, 1.47, p.roll.y, 0)
      add(p.chest, a, 3, 4, 0)
      break
    case 'point':
      move(p.armL, a, 0.072, 1.307 + lift, 0.547)
      move(p.poleL, a, 0.71, -1, -0.2)
      move(p.roll, a, -0.9, p.roll.y, 0)
      add(p.chest, a, 4, -7, 0)
      add(p.head, a, 2, 5, 0)
      break
    case 'folded':
      move(p.armL, a, -0.121, 1.139, 0.187)
      move(p.armR, a, 0.118, 1.083, 0.214)
      move(p.poleL, a, 1, -0.62, 0.24)
      move(p.poleR, a, -1, -0.62, 0.24)
      move(p.roll, a, -0.5, 0.5, 0)
      add(p.chest, a, -3, 4, 0)
      break
    case 'hips':
      move(p.armL, a, 0.206, 0.989, -0.004)
      move(p.armR, a, -0.206, 0.983, -0.021)
      move(p.poleL, a, 1, 0.02, -0.44)
      move(p.poleR, a, -1, 0.02, -0.44)
      add(p.chest, a, -4, 0, 2)
      add(p.hip, a, -0.017, 0, 0)
      break
    case 'chin':
      move(p.armR, a, -0.037, 1.379, 0.193)
      move(p.poleR, a, -0.57, -1, 0.17)
      move(p.armL, a, -0.071, 1.083, 0.239)
      move(p.poleL, a, 1, -0.62, 0.2)
      move(p.roll, a, -0.5, -0.9, 0)
      add(p.head, a, 5, 2, 6)
      break
    case 'heart':
      move(p.armR, a, 0.066, 1.241 + lift, 0.187)
      move(p.poleR, a, -1, -0.44, 0.1)
      move(p.roll, a, p.roll.x, 0.3, 0)
      add(p.head, a, 7, 0, 3)
      break
    case 'belly':
      move(p.armL, a, 0.031, 1.044 + 0.009 * sin(s.clock * 6), 0.203)
      move(p.poleL, a, 1, -0.44, 0.06)
      add(p.chest, a, 5, 0, 0)
      break
    case 'bow': {
      const down = ramp(0.06, 0.5, since) * (1 - 0.72 * ramp(1.25, 1.9, since))
      move(p.armL, a, 0.044, 1.181 + lift, 0.301)
      move(p.armR, a, -0.044, 1.173 + lift, 0.301)
      move(p.poleL, a, 1, -0.7, 0)
      move(p.poleR, a, -1, -0.7, 0)
      add(p.hip, down, 0, -0.008, -0.057)
      add(p.chest, down, 31, 13, 0)
      add(p.head, down, 29, 7, 0)
      for (const q of [p.armL, p.armR]) add(q, down, 0, -0.087, 0.092)
      break
    }
    case 'away':
      add(p.chest, a, 2, -19, 0)
      add(p.head, a, 9, -47, -3)
      add(p.pel, a, 0, -9, 0)
      break
    case 'up':
      add(p.chest, a, -7, -3, 0)
      add(p.head, a, -24, -9, 0)
      break
    case 'tired': {
      // Both hands on her knees until she has her breath back.
      const ease = a * (1 - 0.55 * ramp(2.4, 3.6, since))
      const heave = 0.5 + 0.5 * sin(s.clock * 5.1)
      add(p.hip, ease, 0, -0.103, -0.122)
      add(p.chest, ease, 46 - 5 * heave, 8, 0)
      add(p.head, ease, 20 - 6 * heave, 6, 0)
      if (id === star) break
      move(p.armL, ease, 0.187, 0.636, 0.206)
      move(p.armR, ease, -0.177, 0.609, 0.063)
      move(p.poleL, ease, 0.9, 0, -0.44)
      move(p.poleR, ease, -0.9, 0, -0.44)
      move(p.legL, ease, 0.171, 0.098, 0.178)
      move(p.legR, ease, -0.176, 0.098, -0.097)
      break
    }
    case 'count': {
      // Two fingers on the air, four to the bar.
      const beat = Math.abs(sin(s.clock * 2 * PI * 0.92))
      move(p.armR, a, -0.262, 1.142 + 0.058 * beat, 0.253)
      move(p.poleR, a, -0.72, -1, -0.1)
      add(p.head, a, 4 * (1 - beat), 0, 0)
      break
    }
    case 'touch': {
      // Gloves together, and nobody lets go first.
      const meet = ramp(0, 0.42, since)
      add(p.hip, meet, 0.004, -0.012, 0.073)
      move(p.chest, meet, 9, -47, 0)
      move(p.armL, meet, 0.006, 1.226 + 0.006 * bell(0.36, 0.7, since), 0.604)
      move(p.poleL, meet, 0.7, -1, -0.2)
      move(p.roll, meet, -0.79, p.roll.y, 0)
      break
    }
    case 'ready':
      break
    default:
      // Stood down, with a little of whatever she was doing still in her hands.
      add(p.armL, 1 - a, 0, 0.012 * breathe, 0.02)
  }
}
