import type { Identity, State, Strike } from '../sim/moves.ts'
import { moves, star } from '../sim/moves.ts'
import type { Shape, StagePose } from './pose.ts'
import { add, move, ramp, bell, clamp } from './targets.ts'

const { sin, cos, PI } = Math

// Stances share foot planting, not a breathing loop. Hands, hips, elbow
// guides and rear heels move at different phases even between inputs.
export function readyPose(p: Shape, s: StagePose, id: Identity, close: number) {
  const t = s.clock
  if (id === 'rumi') {
    const a = t * 12.7,
      bounce = sin(a),
      slip = sin(a * 0.5),
      load = cos(a)
    p.hip.set(0.043 * slip, 0.776 + 0.038 * bounce, 0.043 + 0.037 * load)
    p.pel.set(-4, -17 + 11 * slip, 4 * slip)
    p.chest.set(19 - 4 * bounce, -21 + 15 * slip, 9 * slip)
    p.head.set(10 - 4 * bounce, -11 + 5 * slip, 5 * slip)
    p.armL.set(0.124 - 0.048 * slip, 1.298 + 0.033 * bounce, 0.384 - 0.058 * close + 0.045 * load)
    p.armR.set(-0.135 - 0.041 * slip, 1.285 + 0.044 * sin(a - 0.47), 0.292 - 0.028 * load)
    p.poleL.set(0.35, -1, 0.08)
    p.poleR.set(-0.48, -1, 0.12)
    p.roll.set(-0.7, -0.61, 0)
    p.legL.set(0.17, 0.098, 0.268)
    p.legR.set(-0.172, 0.124 + 0.014 * bounce, -0.255)
    p.ankleL.set(0, 8, 0)
    p.ankleR.set(12 + 4 * bounce, -28, 0)
    p.kneeR.set(-0.47, 0, 1)
  } else if (id === 'zuri') {
    // Ginga. Transfer weight over one foot, slide the free foot behind it,
    // and sweep the opposite forearm across the face.
    const a = t * 4.34,
      step = sin(a),
      wave = cos(a),
      left = clamp(step),
      right = clamp(-step)
    p.hip.set(0.103 * step, 0.747 + 0.048 * cos(2 * a + 0.36), -0.017 + 0.05 * wave)
    p.pel.set(0, -6 - 35 * step, -7 * step)
    p.chest.set(23 - 5 * wave, 29 * step - 8, 13 * step)
    p.head.set(6 + 3 * wave, -9 + 7 * step, 7 * step)
    p.armL.set(
      0.21 + 0.224 * step,
      1.071 - 0.231 * step - 0.074 * wave,
      0.231 - 0.163 * step - 0.045 * close,
    )
    p.armR.set(
      -0.21 + 0.224 * step,
      1.071 + 0.231 * step + 0.074 * wave,
      0.231 + 0.163 * step - 0.045 * close,
    )
    // Her profile looks her in the face, so there the arm sweeps lower.
    if (s.faced) for (const hand of [p.armL, p.armR]) hand.y = 1.01 + 0.36 * (hand.y - 1.071)
    p.poleL.set(0.94, -0.53, 0.37)
    p.poleR.set(-0.94, -0.53, 0.37)
    p.legL.set(0.297 - 0.133 * right, 0.098 + 0.045 * right, 0.147 - 0.55 * right * right)
    p.legR.set(-0.297 + 0.133 * left, 0.098 + 0.045 * left, 0.147 - 0.55 * left * left)
    p.ankleL.set(14 * right, 24 + 13 * right, 0)
    p.ankleR.set(14 * left, -24 - 13 * left, 0)
    p.kneeL.set(0.63, 0, 1)
    p.kneeR.set(-0.63, 0, 1)
  } else if (id === 'veyra') {
    const a = t * 3.16,
      wave = sin(a),
      curl = cos(a)
    p.hip.set(0.026 * curl, 0.822 + 0.013 * wave, -0.044 + 0.037 * curl)
    p.pel.set(-4, -48 - 6 * wave, 2)
    p.chest.set(2, -56 - 8 * wave, 2 + 2 * curl)
    p.head.set(1 + 2 * wave, -27, 3 + 2 * curl)
    p.armL.set(0.123 - 0.069 * wave, 1.278 + 0.082 * curl, 0.539 - 0.153 * close + 0.04 * curl)
    p.armR.set(-0.094 - 0.034 * curl, 1.016 - 0.05 * wave, 0.228 + 0.057 * wave)
    p.poleL.set(1, -0.713, -0.36)
    p.poleR.set(-0.36, -0.52, -1)
    p.roll.set(1.1 + 0.47 * wave, -1.27, 0)
    p.legL.set(0.137, 0.102, 0.389)
    p.legR.set(-0.199, 0.098, -0.378)
    p.ankleL.set(1, -21 + 4 * wave, 0)
    p.ankleR.set(0, -73, 0)
    p.kneeL.set(0.13, 0, 1)
  } else if (id === 'tara') {
    const a = t * 5.73,
      pulse = sin(a),
      rock = cos(a)
    p.hip.set(-0.033 * rock, 0.635 + 0.025 * pulse, -0.036 + 0.076 * rock)
    p.pel.set(5, -21 + 7 * rock, 2 * pulse)
    p.chest.set(22 + 5 * rock, -24 - 6 * pulse, -15 + 4 * rock)
    p.head.set(4, -10 - 3 * rock, -6 + 3 * pulse)
    p.armL.set(0.198 + 0.032 * pulse, 0.931 + 0.067 * rock, 0.561 - 0.147 * close + 0.044 * rock)
    p.armR.set(-0.186 - 0.042 * rock, 1.437 + 0.039 * pulse, 0.146 + 0.031 * pulse)
    p.poleL.set(0.912, -0.534, -0.63)
    p.poleR.set(-1, 0.16, -0.38)
    p.roll.set(0.07, -0.39, 0)
    p.legL.set(0.248, 0.098, 0.414)
    p.legR.set(-0.231, 0.098, -0.448)
    p.ankleL.set(0, 26, 0)
    p.ankleR.set(0, -60, 0)
    p.kneeL.set(0.87, 0, 0.85)
    p.kneeR.set(-0.98, 0, 0.21)
  } else if (id === star) {
    // She rests on the air a hand above the boards, and only comes down to
    // strike, to guard or to be hit.
    const a = t * 1.94,
      swell = sin(a),
      sway = cos(a * 0.5),
      aloft = s.action === 'ready' || s.action === 'step' || s.action === 'intro' || s.action === 'win'
    p.hip.set(0.016 * sway, (aloft ? 0.945 : 0.836) + 0.021 * swell, -0.03 + 0.012 * sway)
    p.pel.set(aloft ? 5 : 0, -27 + 3 * sway, 0)
    p.chest.set(-4 + 2 * swell, -24 + 4 * sway, 2 * sway)
    p.head.set(3, -12 + 2 * sway, 3 * sway)
    p.armL.set(0.264 - 0.07 * close, 1.083 + 0.038 * sin(a - 0.9), 0.394 - 0.05 * close + 0.02 * sway)
    p.armR.set(-0.346 + 0.09 * close, 0.936 + 0.034 * sin(a - 1.7), 0.147 + 0.04 * sway)
    p.poleL.set(0.9, -0.84, -0.3)
    p.poleR.set(-1, -0.52, -0.42)
    p.roll.set(1.36, -1.52, 0)
    if (aloft) {
      p.legL.set(0.088, 0.244 + 0.034 * sin(a - 0.5), 0.187)
      p.legR.set(-0.083, 0.171 + 0.025 * sin(a - 1.1), -0.108 - 0.02 * swell)
      p.ankleL.set(38 + 5 * swell, -6, 0)
      p.ankleR.set(58 + 4 * swell, -19, 0)
      p.kneeL.set(0.22, 0.12, 1)
      p.kneeR.set(-0.31, 0, 1)
    } else {
      p.legL.set(0.154, 0.098, 0.289)
      p.legR.set(-0.178, 0.098, -0.281)
      p.ankleL.set(0, 4, 0)
      p.ankleR.set(0, -42, 0)
      p.kneeR.set(-0.62, 0, 0.78)
    }
  }
}
// The evening star does not walk. She leans, and the distance closes. `drift`
// is where she is going: ahead, how much, and across.
export function glide(p: Shape, drift: { x: number; y: number; z: number }) {
  const { x: ahead, y: pace, z: across } = drift
  add(p.hip, pace, 0, -0.022, 0)
  add(p.pel, 1, 15 * ahead, 0, -7 * across)
  add(p.chest, 1, 13 * ahead, 5 * across, -12 * across)
  add(p.head, 1, -6 * ahead, 0, 5 * across)
  for (const [leg, sole, d] of [
    [p.legL, p.ankleL, 1],
    [p.legR, p.ankleR, -1],
  ] as const) {
    // Both feet are left behind, one further than the other.
    add(leg, 1, -0.15 * across, 0.03 * pace, (d > 0 ? -0.27 : -0.2) * ahead)
    add(sole, 1, 17 * ahead, 0, 0)
  }
  add(p.armL, 1, -0.05 * across, -0.05 * pace, -0.13 * ahead)
  add(p.armR, 1, -0.05 * across, 0.05 * pace, -0.17 * ahead)
}
// A dash is the same lean all at once, flat along the boards.
export function sweep(p: Shape, s: StagePose) {
  const t = clamp(s.tick / 13),
    rush = bell(-0.1, 1.06, t)
  const speed = Math.hypot(s.forward, s.lateral) || 1
  const ahead = s.dashForward ?? s.forward / speed,
    across = s.dashSide ?? s.lateral / speed
  glide(p, { x: ahead * rush * 1.5, y: rush, z: across * rush * 1.5 })
  add(p.hip, rush, 0, -0.072, 0.05 * ahead)
  add(p.armL, rush, 0.17, 0.05, -0.2 * ahead)
  add(p.armR, rush, -0.15, 0.06, -0.14 * ahead)
}

export function guardStyle(p: Shape, s: StagePose, id: Identity) {
  if (id === 'zuri') {
    p.chest.y = -38
    add(p.armL, 1, 0.096, -0.03, 0.045)
    p.legR.set(-0.25, 0.117, -0.316)
    p.legL.set(0.21, 0.098, 0.292)
  } else if (id === 'rumi') {
    p.armL.x = 0.121
    p.armR.x = -0.121
    p.chest.x = 22
    p.armL.z += 0.063
    p.armR.z += 0.06
  } else if (id === 'veyra') {
    p.armL.x = -0.074
    p.armR.x = 0.099
    p.armL.z += 0.111
  } else if (id === 'tara') {
    add(p.hip, 1, 0, -0.065, 0)
    add(p.armL, 1, 0.023, -0.123, 0.071)
    add(p.armR, 1, -0.016, -0.032, 0.071)
    p.poleR.set(-0.974, -0.27, -0.6)
  } else if (id === star) {
    // One open palm is enough. The other rests behind it.
    add(p.armL, 1, -0.06, -0.08, 0.172)
    p.armR.set(-0.061, p.armL.y - 0.266, 0.263)
    p.poleL.set(0.82, -0.9, 0.1)
    p.roll.x += 1.5
    p.chest.y = -31
  }
  if (s.guardLow && id === 'tara') p.kneeL.x = 1
}

export function spins(action: State, tick: number) {
  if (action === 'nightfall') {
    // One slow turn on the way up, over before she looks down.
    const u = clamp((tick - 1) / (moves.nightfall.start * 0.7))
    return 2 * PI * u * u * (3 - 2 * u)
  }
  if (action === 'compass') {
    // Meia lua. Her back is to the rival while the heel comes round, then
    // the same turn carries her up into guard.
    const { start, active, end } = moves.compass
    return PI * (ramp(0, start * 0.74, tick) + ramp(start + active * 0.5, end - 4, tick))
  }
  if (action === 'spiral') {
    // Turn with both hands close, then brake as the palm reaches out.
    const u = clamp(tick / moves.spiral.start)
    const rise = 0.14,
      brake = 0.47
    const phase =
      u < rise
        ? (u * u) / (2 * rise)
        : u > 1 - brake
          ? 1 - rise / 2 - brake / 2 - (1 - u) ** 2 / (2 * brake)
          : u - rise / 2
    return (2 * PI * phase) / (1 - rise / 2 - brake / 2)
  }
  if (action === 'wheel' || action === 'armada' || action === 'parafuso' || action === 'iris') {
    const lead = action === 'iris' ? -1 : 1
    if (action === 'armada') {
      // The turn is spent before the leg is, so the heel never outruns the eye.
      const u = clamp(tick / moves[action].start)
      const rise = 0.09,
        brake = 0.5
      const phase =
        u < rise
          ? (u * u) / (2 * rise)
          : u > 1 - brake
            ? 1 - rise / 2 - brake / 2 - (1 - u) ** 2 / (2 * brake)
            : u - rise / 2
      return (2 * PI * phase) / (1 - rise / 2 - brake / 2)
    }
    if (action !== 'wheel') {
      // Short spins preserve a steady middle speed, with a brief
      // acceleration and braking phase under the planting foot.
      const u = clamp(tick / moves[action].start)
      const ease = 0.11
      const phase =
        u < ease
          ? (u * u) / (2 * ease)
          : u > 1 - ease
            ? 1 - ease - (1 - u) ** 2 / (2 * ease)
            : u - 0.5 * ease
      return (lead * 2 * PI * phase) / (1 - ease)
    }
    return 2 * PI * ramp(2.2, moves[action].start - 0.25, tick)
  }
}

// The original IK attacks supply weight transfer, reach and recoil. Apply
// each discipline's contact plane, arc and recovery at its own frame data.
function timing(s: StagePose) {
  const m = moves[s.action as Strike]
  const t = s.tick,
    u = t / m.start,
    b = t - m.start
  const coil = bell(-0.07, 0.87, u)
  const load = ramp(0.06, 0.6, u) * (1 - ramp(3, m.end - m.start - 1, b))
  const hit = ramp(0.46, 1, u) * (1 - ramp(1.2, 0.76 * (m.end - m.start), b))
  const pass = ramp(0.9, 1.26, u) * (1 - ramp(3, m.end * 0.46, b))
  const space = clamp(m.range - (s.gap ?? 2) + (s.defended ? 0.124 : 0), 0, 0.46)
  return { t, u, b, coil, load, hit, pass, space }
}

// Kaia and Elara keep the original kicks and punches. Only the strike that
// comes out of a dash needs a silhouette of its own.
function striker(p: Shape, s: StagePose) {
  const { u, b, coil, load, hit, pass, space } = timing(s)
  if (s.action === 'ember') {
    // A superman punch. The fist waits at the ear, the back leg fires
    // behind her, and everything lands on the front foot.
    const gather = bell(-0.1, 0.84, u)
    const flick = ramp(0.52, 1, u) * (1 - ramp(4, 15, b))
    move(p.hip, gather, 0.014, 0.682, 0.021)
    move(p.chest, gather, 17, -43, 9)
    move(p.armR, gather, -0.302, 1.492, -0.142)
    move(p.poleR, gather, -1, 0.34, -0.39)
    move(p.armL, gather, 0.082, 1.322, 0.463)
    move(p.hip, hit, 0.031, 0.816, 0.364 - 0.41 * space)
    move(p.pel, hit, 22, 47, -5)
    move(p.chest, hit, 31, 72, -13)
    move(p.head, hit, 13, 8, -5)
    move(p.armR, hit, 0.006, 1.318, 1.086 - space)
    move(p.armL, hit, 0.344, 1.021, -0.177)
    move(p.legL, load, 0.118, 0.098, 0.407)
    move(p.kneeL, load, 0.27, 0, 1)
    move(p.legR, flick, -0.197, 0.587, -0.562)
    move(p.kneeR, flick, -0.44, -0.66, 0.31)
    move(p.ankleR, flick, 78, -12, 0)
    add(p.armR, pass, 0.187, -0.169, -0.03)
  } else {
    // Icebreaker. She drops under the line of fire onto one hand and
    // glides in on her hip with the blade of the foot leading.
    const drop = ramp(0.1, 0.72, u) * (1 - ramp(8, 21, b))
    move(p.hip, drop, -0.052, 0.308, -0.021 - 0.29 * space)
    move(p.pel, drop, -34, 38, -17)
    move(p.chest, drop, -41, 29, -31)
    move(p.head, drop, 4, 6, -14)
    move(p.armR, drop, -0.401, 0.121, -0.391)
    move(p.poleR, drop, -0.71, 0.1, -0.3)
    move(p.armL, drop, 0.221, 1.012, 0.428)
    move(p.legL, drop, 0.239, 0.098, 0.287)
    move(p.kneeL, drop, 0.66, 1, 0.36)
    move(p.ankleL, drop, -4, 31, 0)
    move(p.hip, hit, -0.041, 0.312, 0.129 - 0.34 * space)
    move(p.legR, hit, -0.041, 0.139, 1.262 - space)
    move(p.kneeR, hit, -0.38, 1, 0.1)
    move(p.ankleR, hit, -48, 31, -41)
    add(p.legR, pass, 0.241, 0.021, -0.04)
  }
  add(p.head, coil, 4, 0, 0)
}

function boxer(p: Shape, s: StagePose) {
  const { u, coil, load, hit, pass, space } = timing(s)
  switch (s.action) {
    case 'dempsey': {
      // One full figure of eight. Under, across and up behind a left hook
      // that carries the whole of the weave.
      const under = bell(-0.04, 0.62, u),
        across = bell(0.34, 1.02, u)
      move(p.hip, under, -0.161, 0.581, 0.112)
      move(p.chest, under, 42, 31, 31)
      move(p.head, under, 17, 9, 22)
      move(p.hip, across, 0.152, 0.627, 0.168)
      move(p.chest, across, 37, 24, -29)
      move(p.head, across, 14, 11, -19)
      move(p.armL, across, 0.418, 1.063, 0.106)
      move(p.poleL, load, 1, 0.13, -0.32)
      move(p.armR, load, -0.107, 1.309, 0.319)
      move(p.hip, hit, 0.061, 0.738, 0.238 - 0.32 * space)
      move(p.pel, hit, 4, -51, 0)
      move(p.chest, hit, 19, -81, -11)
      move(p.head, hit, 9, 7, -7)
      move(p.armL, hit, 0.033, 1.291, 0.949 - space)
      add(p.armL, pass, -0.361, 0.052, -0.11)
      break
    }
    case 'flick':
      add(p.armL, coil, -0.037, 0.072, 0.227)
      move(p.armR, load, -0.103, 1.38, 0.298)
      add(p.chest, hit, -2, -6, 8)
      add(p.armL, pass, -0.114, 0.082, -0.062)
      break
    case 'straight':
      move(p.chest, hit, 24, 58, -8)
      move(p.armL, load, 0.156, 1.341, 0.292)
      add(p.armR, hit, 0.025, 0.022, 0.006)
      add(p.hip, coil, 0.05, -0.078, -0.047)
      add(p.hip, hit, 0, -0.01, 0.03)
      break
    case 'shovel':
      move(p.hip, hit, 0.043, 0.531, 0.193 - 0.19 * space)
      move(p.pel, hit, 5, -38, -9)
      move(p.chest, hit, 32, -49, -17)
      move(p.head, hit, 0, -12, -9)
      move(p.armL, hit, 0.037, 0.823, 0.921 - space)
      move(p.armR, hit, -0.109, 1.055, 0.416)
      add(p.armL, pass, -0.1, 0.131, -0.038)
      break
    case 'overhand':
      move(p.armR, coil, -0.389, 1.593, -0.021)
      move(p.poleR, load, -0.69, 1, -0.45)
      move(p.chest, hit, 34, 43, -22)
      move(p.armR, hit, -0.031, 1.302, 0.967 - space)
      add(p.armR, bell(0.43, 1.12, u), -0.147, 0.292, 0)
      add(p.armR, pass, 0.142, -0.228, -0.05)
      break
    case 'gazelle':
      add(p.hip, coil, 0, -0.164, 0.035)
      add(p.legL, coil, 0, 0.048, -0.149)
      move(p.poleL, load, 1, 0.176, -0.56)
      move(p.hip, hit, 0, 0.872, 0.318 - 0.34 * space)
      add(p.armL, pass, -0.129, 0.07, 0.038)
      break
    case 'corkscrew':
      move(p.armR, coil, -0.184, 0.821, 0.162)
      add(p.chest, coil, 12, -21, 12)
      move(p.pel, load, 0, 47, 7)
      move(p.chest, hit, -2, 69, -17)
      add(p.hip, hit, 0.037, 0.006, 0.092 - space * 0.18)
      add(p.armR, pass, 0.112, 0.11, 0)
      break
    case 'heartbeat': {
      // The weave is held through the same high-invulnerable frames as combat.
      const slip = ramp(0, 0.26, u) * (1 - ramp(0.63, 0.98, u))
      move(p.legL, load, 0.17, 0.098, 0.381)
      move(p.hip, slip, 0.127, 0.498, 0.16)
      move(p.chest, slip, 41, -36, -28)
      move(p.head, slip, 13, -16, -21)
      move(p.armR, slip, -0.101, 0.779, -0.017)
      move(p.armL, slip, 0.171, 0.947, 0.45)
      move(p.hip, hit, 0, 0.836, 0.247 - 0.34 * space)
      move(p.armR, hit, 0.006, 1.366, 0.968 - space)
      add(p.armR, pass, 0.21, 0.268, -0.096)
      move(p.poleR, hit, -1, -0.79, 0.35)
      move(p.chest, hit, 9, 77, -15)
      break
    }
  }
}

function roda(p: Shape, s: StagePose) {
  const { u, b, coil, load, hit, pass, space } = timing(s)
  switch (s.action) {
    case 'compass': {
      // The root has turned her back to the rival, so every target here
      // points away from them except the heel. See spins().
      const fold = ramp(0.16, 0.8, u) * (1 - ramp(7, 19, b))
      const sweep = ramp(0.5, 1, u) * (1 - ramp(5, 15, b))
      move(p.hip, fold, -0.021, 0.747, -0.061 + 0.14 * space)
      move(p.hip, sweep, -0.026, 0.756, -0.271 + 0.39 * space)
      move(p.pel, fold, 71, 9, 6)
      move(p.chest, fold, 126, 4, 2)
      move(p.head, fold, 108, 11, 4)
      move(p.armL, fold, 0.151, 0.128, 0.512)
      move(p.armR, fold, -0.179, 0.143, 0.392)
      move(p.poleL, fold, 1, 0.27, -0.44)
      move(p.poleR, fold, -1, 0.27, -0.44)
      move(p.legL, fold, 0.094, 0.098, 0.104)
      move(p.kneeL, fold, 0.36, 0, 1)
      move(p.ankleL, fold, 7, 12, 0)
      move(p.legR, fold, -0.518, 0.62, -0.47)
      move(p.legR, sweep, -0.046, 1.187, -1.393 + space)
      move(p.kneeR, fold, -0.42, -0.79, -0.27)
      move(p.ankleR, sweep, 84, 11, 4)
      add(p.legR, pass, 0.418, -0.066, 0.09)
      break
    }
    case 'galopante':
      move(p.armL, coil, 0.427, 1.343, 0.143)
      move(p.poleL, load, 0.929, 0.15, -0.23)
      move(p.chest, hit, 17, -65, 17)
      add(p.armL, pass, -0.285, 0.04, -0.08)
      move(p.armR, load, -0.45, 1.067, -0.009)
      break
    case 'cabecada':
      // A low entrada into a short driving head strike.
      move(p.hip, coil, 0, 0.567, -0.14)
      move(p.chest, coil, 43, -27, 4)
      move(p.hip, hit, 0.033, 0.787, 0.35 - 0.53 * space)
      move(p.pel, hit, 29, 0, 0)
      move(p.chest, hit, 54, 0, -3)
      move(p.head, hit, 43, 0, 0)
      move(p.armL, load, 0.452, 0.964, -0.12)
      move(p.armR, load, -0.452, 0.884, -0.071)
      move(p.legL, load, 0.193, 0.1, 0.489)
      move(p.legR, load, -0.221, 0.152, 0.009)
      break
    case 'rasteira':
      move(p.hip, load, -0.048, 0.396, 0.206 - 0.4 * space)
      move(p.pel, load, -16, 54, -12)
      move(p.chest, load, -31, 43, 39)
      move(p.head, load, 3, 16, 21)
      move(p.armR, load, -0.34, 0.055, -0.2)
      move(p.poleR, load, -0.73, 0, 0.11)
      move(p.armL, hit, 0.26, 1.007, 0.417)
      move(p.legL, load, 0.274, 0.096, 0.079)
      move(p.kneeL, load, 0.7, 0, 0.651)
      move(p.legR, hit, -0.05, 0.158, 1.167 - space)
      move(p.ankleR, hit, -61, 52, -15)
      add(p.legR, pass, 0.582, 0.012, -0.265)
      break
    case 'ponteira':
      move(p.armL, load, 0.53, 0.893, -0.088)
      move(p.armR, load, -0.092, 1.36, 0.386)
      move(p.ankleL, hit, 41, 0, 9)
      add(p.legL, hit, 0.031, 0.129, 0.062)
      break
    case 'armada':
      move(p.chest, load, -36, 64, -38)
      move(p.head, load, -8, 27, -19)
      move(p.armL, load, 0.481, 0.911, 0.19)
      move(p.armR, load, -0.354, 1.031, -0.594)
      add(p.legR, coil, -0.232, 0.128, 0.075)
      move(p.ankleR, hit, -11, 61, -73)
      break
    case 'crescent':
      move(p.legL, coil, 0.019, 0.652, 0.555)
      add(p.legL, bell(0.5, 1.39, u), 0.125, 0.042, 0.014)
      move(p.chest, load, -22, -55, 22)
      move(p.armL, load, 0.49, 0.926, -0.173)
      move(p.armR, load, -0.31, 1.073, 0.453)
      break
    case 'parafuso':
      add(p.hip, hit, 0, 0.076, 0.035)
      move(p.legR, load, -0.187, 0.416, -0.263)
      move(p.armL, load, 0.422, 1.334, -0.024)
      move(p.armR, load, -0.36, 1.03, 0.23)
      add(p.legL, pass, 0.133, 0.056, -0.075)
      break
    case 'sunwheel': {
      // Tip into a two-hand balance. The trailing leg scissors overhead
      // while the striking foot carves a wide arc above the mat.
      const turn = ramp(0.12, 0.88, u) * (1 - ramp(1.15, 2.21, u))
      const post = ramp(0.08, 0.69, u) * (1 - ramp(1.35, 2, u))
      const arc = sin(PI * clamp((u - 0.36) / 1.46))
      move(p.hip, post, 0.028, 0.655 + 0.19 * arc, 0.332 - space * 0.55)
      move(p.pel, turn, -7, 32, 139)
      move(p.chest, turn, -6, -7, 159)
      move(p.head, turn, 12, -27, 142)
      move(p.armL, post, -0.3, 0.032, 0.262)
      move(p.armR, turn, 0.094, 0.032, 0.192)
      move(p.poleL, post, -1, 0.15, -0.25)
      move(p.poleR, post, 1, -0.15, -0.49)
      move(p.legL, post, 0.34, 1.686, -0.158)
      move(p.kneeL, turn, 0.32, 0.092, 1)
      move(p.ankleL, post, -142, 42, 18)
      move(p.legR, post, -0.639, 0.546, 0.47)
      move(p.legR, hit, -0.022, 1.342, 1.242 - space)
      move(p.kneeR, turn, -0.065, 1, 0.37)
      move(p.ankleR, turn, -6, 16, -94)
      add(p.legR, pass, 0.307, 0.26, -0.245)
      break
    }
  }
}

function circle(p: Shape, s: StagePose) {
  const { u, coil, load, hit, pass, space } = timing(s)
  switch (s.action) {
    case 'spiral':
      // A full turn on the ball of the foot, sleeves open, that closes
      // into a low driving palm.
      move(p.hip, load, 0, 0.741, 0.072)
      move(p.armL, bell(-0.2, 1.16, u), 0.31, 1.29, 0.17)
      move(p.armR, bell(-0.2, 0.98, u), -0.214, 1.063, 0.246)
      move(p.chest, coil, 9, -4, 9)
      move(p.hip, hit, 0.008, 0.694, 0.205 - 0.3 * space)
      move(p.pel, hit, 5, 31, -3)
      move(p.chest, hit, 24, 36, -7)
      move(p.head, hit, 4, 9, 0)
      // The palm leaves last, once the turn is nearly spent.
      move(p.armR, hit * ramp(0.5, 0.94, u), 0.01, 1.137, 0.98 - space)
      move(p.armL, hit, 0.291, 1.489, -0.271)
      move(p.legL, load, 0.166, 0.098, 0.442)
      p.roll.y += 1.33 * load
      add(p.armR, pass, 0.039, 0.179, -0.04)
      break
    case 'chop':
      move(p.armL, coil, 0.224, 1.535, 0.21)
      move(p.poleL, load, 1, -0.32, -0.23)
      move(p.armR, hit, -0.122, 1.041, 0.321)
      add(p.armL, pass, -0.12, -0.154, -0.067)
      break
    case 'palm':
      move(p.armR, coil, -0.075, 1.065, 0.321)
      move(p.chest, hit, 13, 42, -8)
      move(p.armL, hit, 0.283, 1.369, -0.151)
      move(p.armR, hit, 0.014, 1.239, 1.01 - space)
      p.roll.y += 1.81 * hit
      break
    case 'silk':
      move(p.armL, coil, -0.179, 1.13, 0.362)
      move(p.armR, coil, 0.096, 1.421, 0.221)
      move(p.chest, hit, 7, -69, 3)
      move(p.armR, load, -0.447, 1.017, -0.377)
      move(p.armL, hit, 0.041, 1.417, 0.947 - space)
      add(p.armL, pass, 0.271, 0.069, -0.05)
      break
    case 'fan':
      move(p.armR, coil, -0.441, 0.811, 0.139)
      move(p.armL, hit, 0.47, 1.15, -0.209)
      move(p.armR, hit, 0.04, 1.431, 0.984 - space)
      move(p.poleR, load, -0.34, -1, 0.13)
      move(p.chest, hit, -7, 56, -28)
      add(p.armR, pass, -0.091, 0.298, -0.129)
      add(p.hip, hit, 0.018, 0.024, 0.088)
      break
    case 'lotus':
      move(p.chest, hit, 1, -59, 4)
      move(p.armR, load, -0.101, 1.287, 0.296)
      move(p.armL, load, 0.38, 1.395, 0.234)
      add(p.legL, hit, 0.072, -0.133, -0.033)
      break
    case 'willow':
      move(p.legL, coil, 0.441, 0.87, 0.21)
      add(p.legL, hit, -0.09, 0.114, 0)
      move(p.ankleL, hit, -26, -34, 43)
      move(p.armL, load, 0.391, 1.622, 0.028)
      move(p.armR, load, -0.326, 1.051, 0.214)
      break
    case 'reel':
      move(p.chest, load, 5, 1, -23)
      move(p.armR, load, -0.245, 1.401, -0.169)
      move(p.armL, load, 0.283, 1.024, 0.357)
      move(p.hip, hit, -0.046, 0.469, 0.212 - 0.45 * space)
      move(p.legR, hit, -0.054, 0.184, 1.108 - space)
      break
    case 'iris':
      move(p.armL, load, 0.398, 1.181, 0.334)
      move(p.armR, load, -0.368, 1.411, 0.073)
      move(p.chest, hit, -24, 41, -22)
      add(p.legR, hit, -0.089, 0.039, 0.056)
      break
    case 'mirror': {
      const catchTime = ramp(0, 0.27, u) * (1 - ramp(0.64, 0.93, u))
      move(p.chest, catchTime, 8, -58, -16)
      move(p.armL, catchTime, 0.352 - 0.44 * u, 1.385, 0.566)
      move(p.armR, catchTime, -0.28 + 0.41 * u, 1.049, 0.383)
      move(p.hip, load, 0.003, 0.747, 0.244 - 0.39 * space)
      move(p.chest, hit, 18, 2, -1)
      move(p.pel, hit, 0, -19, -3)
      move(p.head, hit, 3, 1, -4)
      for (const d of [1, -1]) {
        const palm = d > 0 ? p.armL : p.armR
        move(palm, hit, d * 0.073, 1.244 + 0.093 * d, 1.026 - space)
        add(palm, pass, d * 0.27, 0.112 * d, -0.126)
      }
      break
    }
  }
}

function kalari(p: Shape, s: StagePose) {
  const { b, coil, load, hit, pass, space } = timing(s)
  switch (s.action) {
    case 'ram': {
      // No fist at all. The shoulder, the hip and the back leg arrive as
      // one piece, and the free arm is thrown behind her for balance.
      const brace = hit * (1 - ramp(6, 19, b))
      move(p.hip, coil, -0.021, 0.508, -0.061)
      move(p.chest, coil, 37, 18, 6)
      move(p.armL, coil, 0.197, 1.093, 0.437)
      move(p.armR, coil, -0.169, 0.926, 0.298)
      move(p.hip, brace, -0.022, 0.664, 0.516 - 0.47 * space)
      move(p.pel, brace, 9, 66, 11)
      move(p.chest, brace, 17, 84, 29)
      move(p.head, brace, 14, 21, 6)
      move(p.armR, brace, 0.174, 0.964, 0.661 - 0.4 * space)
      move(p.poleR, brace, -0.34, -0.21, 1)
      move(p.armL, brace, 0.521, 1.184, -0.243)
      move(p.legL, load, 0.212, 0.098, 0.563)
      move(p.legR, load, -0.161, 0.129, -0.171)
      add(p.chest, pass, 4, 9, -4)
      break
    }
    case 'knuckle':
      move(p.armL, coil, 0.302, 0.886, 0.257)
      move(p.armR, load, -0.241, 1.489, 0.106)
      move(p.armL, hit, 0.025, 1.368, 0.93 - space)
      move(p.chest, hit, 23, -41, -11)
      break
    case 'elbow':
      move(p.pel, load, -8, 53, -3)
      move(p.chest, hit, 32, 77, -22)
      move(p.head, hit, 14, 24, -17)
      move(p.hip, hit, -0.078, 0.779, 0.43 - 0.41 * space)
      move(p.armL, hit, 0.152, 1.176, 0.395)
      move(p.armR, hit, 0.156, 1.374, 0.566 - 0.42 * space)
      move(p.poleR, load, -0.31, 0.36, 1.18)
      move(p.legL, hit, 0.236, 0.1, 0.438)
      move(p.legR, hit, -0.182, 0.144, -0.036)
      break
    case 'maul':
      move(p.armL, coil, 0.161, 1.709, 0.216)
      move(p.armR, coil, -0.144, 1.781, 0.153)
      move(p.chest, hit, 38, 5, 0)
      move(p.pel, hit, 13, -11, -3)
      move(p.hip, hit, -0.027, 0.743, 0.231 - space * 0.27)
      move(p.armL, hit, 0.083, 1.127, 0.973 - space)
      move(p.armR, hit, -0.083, 1.123, 0.973 - space)
      for (const arm of [p.armL, p.armR]) add(arm, pass, 0, -0.24, -0.06)
      break
    case 'talon':
      move(p.armL, coil, 0.493, 1.487, 0.052)
      move(p.poleL, hit, 0.88, 0.17, 0.318)
      move(p.armL, hit, 0.037, 1.367, 0.97 - space)
      add(p.armL, pass, -0.309, -0.239, -0.06)
      add(p.hip, hit, 0.033, -0.065, 0.049)
      break
    case 'anklet':
      move(p.armR, load, -0.212, 1.515, 0.27)
      move(p.armL, load, 0.237, 1.023, 0.464)
      move(p.legL, hit, 0.04, 0.294, 1.092 - space)
      move(p.hip, hit, -0.067, 0.714, 0.134 - space * 0.36)
      move(p.chest, hit, 6, -14, -13)
      break
    case 'tusk':
      move(p.armL, load, 0.454, 1.249, 0.16)
      move(p.armR, load, -0.321, 1.531, 0.236)
      move(p.ankleL, hit, -41, -29, 7)
      add(p.hip, coil, 0, -0.19, -0.053)
      add(p.legL, pass, -0.142, 0.06, -0.017)
      break
    case 'sickle':
      move(p.armL, load, 0.283, 1.51, 0.224)
      move(p.armR, load, -0.448, 1.216, -0.206)
      move(p.chest, hit, -33, 23, -44)
      move(p.legR, hit, 0.057, 1.456, 1.244 - space)
      add(p.hip, hit, 0, 0.024, 0.033)
      break
    case 'stomp':
      move(p.legL, coil, 0.183, 0.81, 0.434)
      move(p.hip, hit, 0.02, 0.569, 0.216 - 0.25 * space)
      move(p.pel, hit, 6, -18, 2)
      move(p.chest, hit, 11, -27, -9)
      move(p.armR, load, -0.266, 1.364, 0.122)
      move(p.armL, load, 0.191, 1.101, 0.482)
      move(p.legL, hit, 0.073, 0.128, 1.019 - space)
      move(p.ankleL, hit, -12, -4, 0)
      break
    case 'sunder':
      move(p.hip, coil, -0.022, 0.455, -0.093)
      move(p.chest, coil, 42, -32, 16)
      move(p.armL, coil, 0.323, 1.156, 0.112)
      move(p.armR, coil, -0.198, 0.77, -0.214)
      move(p.hip, hit, -0.073, 0.73, 0.437 - 0.31 * space)
      move(p.pel, load, 15, 41, 0)
      move(p.chest, hit, 48, 68, -19)
      move(p.head, hit, 21, 9, 4)
      move(p.armR, hit, 0.231, 1.278, 0.756 - 0.54 * space)
      move(p.poleR, load, -0.46, 0.409, 1)
      move(p.armL, hit, 0.369, 0.93, -0.071)
      move(p.legL, load, 0.195, 0.098, 0.56)
      move(p.legR, load, -0.182, 0.139, -0.057)
      add(p.chest, pass, -18, 7, 0)
      add(p.armR, pass, -0.308, 0.255, 0.11)
      break
  }
}

type Discipline = { base: Strike; pose: (p: Shape, s: StagePose) => void }
// Nobody taught her these. Each one is something the sky does.
function firmament(p: Shape, s: StagePose) {
  const { t, u, b, coil, load, hit, pass, space } = timing(s)
  switch (s.action) {
    case 'nightfall': {
      // She rises with the last light in her hands, holds it overhead, and
      // brings the whole night down with both palms.
      const rise = ramp(0.02, 0.5, u) * (1 - ramp(0.74, 0.98, u)),
        hold = ramp(0.16, 0.56, u) * (1 - ramp(0.8, 1, u)),
        fall = ramp(0.76, 1, u) * (1 - ramp(15, 31, b))
      const lift = 0.34 * rise
      move(p.hip, rise, 0, 0.94 + lift, 0.02)
      move(p.pel, rise, -6, -8, 0)
      move(p.chest, hold, -19, -4, 0)
      move(p.head, hold, -24, -2, 0)
      move(p.legL, rise, 0.072, 0.302 + lift, 0.142)
      move(p.legR, rise, -0.064, 0.188 + lift, -0.113)
      move(p.ankleL, rise, 52, 0, 0)
      move(p.ankleR, rise, 66, 0, 0)
      move(p.kneeL, rise, 0.1, 0.1, 1)
      move(p.kneeR, rise, -0.14, 0, 1)
      // The wrists cross over her head, then turn out.
      move(p.armL, ramp(0, 0.34, u) * (1 - hold), 0.31, 1.02 + lift, 0.27)
      move(p.armR, ramp(0, 0.34, u) * (1 - hold), -0.31, 1.02 + lift, 0.27)
      move(p.armL, hold, -0.043, 1.87 + lift, 0.13)
      move(p.armR, hold, 0.043, 1.83 + lift, 0.17)
      move(p.poleL, hold, 1, -0.1, 0.35)
      move(p.poleR, hold, -1, -0.1, 0.35)
      move(p.hip, fall, 0, 0.545, 0.147 - 0.2 * space)
      move(p.pel, fall, 11, -6, 0)
      move(p.chest, fall, 37, 0, 0)
      move(p.head, fall, -11, 0, 0)
      move(p.legL, fall, 0.289, 0.098, 0.318)
      move(p.legR, fall, -0.301, 0.098, -0.262)
      move(p.ankleL, fall, 0, 21, 0)
      move(p.ankleR, fall, 4, -38, 0)
      move(p.kneeL, fall, 0.74, 0, 0.8)
      move(p.kneeR, fall, -0.86, 0, 0.55)
      move(p.armL, fall, 0.118, 0.992, 0.944 - space)
      move(p.armR, fall, -0.118, 0.968, 0.958 - space)
      move(p.poleL, fall, 1, -0.34, -0.2)
      move(p.poleR, fall, -1, -0.34, -0.2)
      // The palms keep pressing, out to both sides, until the ring has gone.
      const settle = ramp(3, 13, b) * (1 - ramp(17, 31, b))
      move(p.armL, settle, 0.487, 0.69, 0.421)
      move(p.armR, settle, -0.487, 0.69, 0.421)
      move(p.head, settle, 6, 0, 0)
      break
    }
    case 'comet': {
      // Out of a dash, and already halfway there. Her whole length is behind
      // the heel.
      const fly = ramp(0.1, 0.72, u) * (1 - ramp(5, 19, b)),
        kick = ramp(0.48, 0.98, u) * (1 - ramp(5, 17, b))
      move(p.hip, fly, 0.022, 0.932, 0.07 - 0.45 * space)
      move(p.pel, fly, -38, 52, -9)
      move(p.chest, fly, -49, 42, -12)
      move(p.head, fly, 11, 6, -3)
      move(p.legL, fly, 0.126, 0.548, 0.144)
      move(p.kneeL, fly, 0.5, 0.42, 1)
      move(p.ankleL, fly, 61, 0, 0)
      move(p.legR, coil, -0.158, 0.789, 0.318)
      move(p.legR, kick, -0.014, 1.139, 1.262 - space)
      move(p.kneeR, fly, -0.74, 0.7, 0.3)
      move(p.ankleR, kick, -37, 8, 0)
      move(p.armL, fly, 0.351, 1.161, 0.041)
      move(p.armR, fly, -0.398, 0.982, -0.387)
      move(p.poleR, fly, -0.7, -0.1, -0.9)
      add(p.legR, pass, 0.05, -0.117, -0.051)
      break
    }
    case 'eventide': {
      // A long shadow. She folds to the boards and one arm goes round at the
      // height of a shin.
      const fold = ramp(0.05, 0.62, u) * (1 - ramp(7, 20, b)),
        round = ramp(0.44, 1, u) * (1 - ramp(9, 21, b))
      move(p.hip, fold, 0.02, 0.437, 0.044 - 0.25 * space)
      move(p.pel, fold, 12, -19 + 33 * round, 0)
      move(p.chest, fold, 51, -49 + 92 * round, -8 + 16 * round)
      move(p.head, fold, -31, -16, 0)
      move(p.legL, fold, 0.214, 0.098, 0.416)
      move(p.kneeL, fold, 0.56, 0.3, 1)
      move(p.legR, fold, -0.338, 0.148, -0.349)
      move(p.kneeR, fold, -0.72, -0.5, 0.32)
      move(p.ankleR, fold, 48, -34, 0)
      move(p.armR, coil, -0.642, 0.521, -0.094)
      move(p.armR, round, 0.03, 0.317, 0.959 - space)
      move(p.poleR, fold, -0.9, 0.55, -0.3)
      move(p.armL, fold, 0.474, 1.02 + 0.16 * round, -0.149)
      move(p.poleL, fold, 1, -0.1, -0.5)
      add(p.armR, pass, 0.432, 0.046, -0.22)
      break
    }
    case 'moonrise': {
      // Two palms, wrist to wrist, come up out of the floor like a moon out
      // of the sea, and she leaves the ground after them.
      const sink = ramp(0, 0.5, u) * (1 - ramp(0.56, 0.96, u)),
        rise = ramp(0.55, 1.04, u) * (1 - ramp(6, 20, b))
      move(p.hip, sink, 0, 0.541, 0.067)
      move(p.chest, sink, 38, -11, 0)
      move(p.head, sink, -17, -2, 0)
      for (const d of [1, -1]) {
        const palm = d > 0 ? p.armL : p.armR,
          elbow = d > 0 ? p.poleL : p.poleR
        move(palm, sink, 0.052 * d, 0.557, 0.398)
        move(palm, rise, 0.061 * d, 1.494 + 0.2 * ramp(1, 8, b), 0.744 - 0.72 * space)
        move(elbow, load, d, -0.34, -0.1)
        add(palm, pass, 0.187 * d, 0.06, -0.1)
      }
      move(p.hip, rise, 0, 1.012, 0.209 - 0.3 * space)
      move(p.pel, rise, -7, -4, 0)
      move(p.chest, rise, -16, -4, 0)
      move(p.head, rise, -27, -2, 0)
      move(p.legL, rise, 0.083, 0.372, 0.263)
      move(p.ankleL, rise, 55, 0, 0)
      move(p.kneeL, rise, 0.18, 0.2, 1)
      move(p.legR, rise, -0.095, 0.17 * hit + 0.06, -0.052)
      move(p.ankleR, rise, 63, -8, 0)
      break
    }
  }
  p.roll.y += (t < 1 ? 0 : 0.4) * load
}

function actions(pose: Discipline['pose'], bases: Partial<Record<Strike, Strike>>) {
  return Object.fromEntries(Object.entries(bases).map(([key, base]) => [key, { base, pose }]))
}
export const poseStrike: Partial<Record<Strike, Discipline>> = {
  ...actions(striker, { ember: 'cross', glide: 'sweep' }),
  ...actions(boxer, {
    flick: 'jab',
    straight: 'cross',
    shovel: 'body',
    overhand: 'cross',
    gazelle: 'hook',
    corkscrew: 'upper',
    heartbeat: 'smash',
    dempsey: 'hook',
  }),
  ...actions(roda, {
    rasteira: 'sweep',
    ponteira: 'push',
    armada: 'round',
    parafuso: 'lift',
    crescent: 'axe',
    galopante: 'jab',
    cabecada: 'body',
    sunwheel: 'round',
    compass: 'sweep',
  }),
  ...actions(circle, {
    chop: 'jab',
    palm: 'cross',
    silk: 'jab',
    fan: 'upper',
    mirror: 'smash',
    lotus: 'low',
    willow: 'side',
    iris: 'round',
    reel: 'sweep',
    spiral: 'cross',
  }),
  ...actions(kalari, {
    knuckle: 'jab',
    elbow: 'cross',
    talon: 'hook',
    maul: 'smash',
    sunder: 'smash',
    anklet: 'low',
    sickle: 'round',
    stomp: 'push',
    tusk: 'lift',
    ram: 'cross',
  }),
  ...actions(firmament, {
    nightfall: 'smash',
    comet: 'push',
    eventide: 'cross',
    moonrise: 'cross',
  }),
}

export function airStyle(p: Shape, s: StagePose, id: Identity) {
  if (id === 'kaia' || id === 'elara') return
  if (s.action === 'jump' || s.action === 'hammer') {
    const a = ramp(0, 7, s.airTime ?? 0)
    if (id === 'rumi') move(p.armL, a, 0.132, 1.322, 0.37)
    if (id === 'zuri') move(p.legR, a, -0.361, 0.611, -0.199)
    if (id === 'veyra') move(p.armL, a, 0.317, 1.626, 0.13)
    if (id === 'tara') move(p.kneeL, a, 0.876, 0.32, 1)
    if (id === star) {
      move(p.armL, a, 0.462, 1.412, -0.02)
      move(p.armR, a, -0.462, 1.402, -0.03)
      move(p.chest, a, -9, -18, 0)
    }
    return
  }
  const { load, hit, space, coil } = timing(s)
  const y = 1.341 - clamp(s.height ?? 0, 0, 0.76)
  if (s.action === 'dive' || s.action === 'thorn') {
    const thorn = s.action === 'thorn'
    move(p.hip, load, 0, 0.764, 0.186 - space * 0.33)
    move(p.pel, load, 11, thorn ? -37 : 41, 4)
    move(p.chest, load, 34, thorn ? -51 : 54, thorn ? 17 : -18)
    move(p.head, load, 19, 0, 0)
    move(p.legL, load, 0.156, 0.538, thorn ? -0.28 : 0.091)
    move(p.legR, load, -0.154, 0.422, thorn ? 0.133 : -0.368)
    move(p.ankleR, load, 62, -12, 4)
    const hand = thorn ? p.armL : p.armR
    move(hand, coil, thorn ? 0.213 : -0.234, 1.5, 0.16)
    move(hand, hit, 0, y, 1.045 - space)
    move(
      thorn ? p.armR : p.armL,
      load,
      thorn ? -0.423 : 0.114,
      thorn ? 1.613 : 1.315,
      thorn ? -0.086 : 0.321,
    )
    move(thorn ? p.poleL : p.poleR, load, thorn ? 1 : -1, 0.371, -0.124)
  } else if (s.action === 'au') {
    move(p.chest, hit, -63, -7, -67)
    move(p.head, hit, -29, 4, -38)
    move(p.pel, hit, -24, 29, -53)
    move(p.legL, load, 0.182, 1.45, 0.006)
    move(p.ankleL, load, -88, 0, -39)
    move(p.armL, hit, 0.277, 0.752, -0.401)
    move(p.armR, hit, -0.091, 0.744, -0.54)
  } else if (s.action === 'pounce') {
    move(p.hip, hit, 0, 0.701, 0.18 - 0.33 * space)
    move(p.pel, hit, -21, 7, 0)
    move(p.chest, hit, -26, 0, 0)
    move(p.armL, load, 0.351, 1.229, -0.08)
    move(p.armR, load, -0.35, 1.532, -0.24)
    for (const d of [1, -1]) {
      move(d > 0 ? p.legR : p.legL, load, -0.076 * d, y - 0.123 * d, 1.109 - space)
      move(d > 0 ? p.ankleR : p.ankleL, hit, -26, 11 * d, 20 * d)
      move(d > 0 ? p.kneeR : p.kneeL, hit, -0.48 * d, 1, 0.164)
    }
  }
}

export function flair(p: Shape, s: StagePose, id: Identity) {
  if (id === 'kaia' || id === 'elara') return
  const t = s.tick,
    win = s.action === 'win',
    intro = s.action === 'intro'
  if (s.action === 'throw') {
    const drive = bell(7, 34, t)
    if (id === 'rumi') {
      move(p.legR, drive, -0.18, 0.118, -0.078)
      move(p.armR, drive, -0.02, 0.913, 0.45)
      add(p.armR, bell(21, 36, t), 0.026, 0.581, 0.193)
    } else if (id === 'zuri') {
      add(p.hip, drive, 0, -0.137, 0.023)
      add(p.chest, drive, -27, 46, 19)
      add(p.legR, drive, 0.38, 0.016, 0.1)
    } else if (id === 'veyra') {
      add(p.armL, drive, -0.149, 0.07, 0.072)
      add(p.chest, drive, -16, -18, -14)
    } else if (id === star) {
      add(p.hip, drive, 0, 0.061, 0)
      add(p.chest, drive, -21, 0, 0)
      add(p.head, drive, -12, 0, 0)
      move(p.armL, drive, 0.118, 1.46, 0.512)
      move(p.armR, drive, -0.118, 1.43, 0.512)
    } else {
      add(p.chest, drive, 14, 23, 3)
      move(p.legR, drive, -0.174, 0.593, 0.275)
      move(p.kneeR, drive, -0.15, 0.173, 1)
    }
    return
  }
  const a = win ? ramp(7, 56, t) : intro ? 1 - ramp(33, 73, t) : 1
  const u = s.clock * 3.1,
    breathe = sin(u),
    turn = s.turn ?? 0
  if (id === 'rumi') {
    const bump = intro ? bell(0, 47, t) : 0
    move(p.hip, a, 0, 0.893 + 0.014 * breathe, 0.04)
    move(p.chest, a, 8, -23, 3 + 2 * breathe)
    move(p.head, a, 2, -4 + turn, -7 + 2 * cos(u))
    move(
      p.armR,
      a,
      -0.261 + 0.161 * bump,
      win ? 1.842 : 1.285 + 0.024 * breathe,
      win ? 0.063 : 0.184 + 0.183 * bump,
    )
    move(
      p.armL,
      a,
      0.177 - 0.081 * bump,
      win ? 1.805 : 1.191 + 0.019 * breathe + 0.168 * bump,
      win ? 0.085 : 0.355,
    )
    move(p.poleL, a, 0.472, -1, 0.06)
    move(p.poleR, a, -0.52, -1, 0.03)
  } else if (id === 'zuri') {
    move(p.pel, a, -4, 21, 6)
    move(p.chest, a, 1, 26, -8 + 2 * breathe)
    move(p.head, a, -3, turn - 8, -8 + 3 * cos(u))
    move(p.armL, a, 0.174, 1.016 + 0.011 * breathe, 0.023)
    move(p.poleL, a, 1, -0.126, -0.2)
    move(p.armR, a, win ? -0.367 : -0.197, win ? 1.771 : 1.555 + 0.027 * breathe, win ? 0.07 : -0.042)
    move(p.poleR, a, -1, 0.091, -0.08)
    if (intro) add(p.armR, bell(3, 49, t), -0.145, -0.211, 0.491)
  } else if (id === 'veyra') {
    move(p.hip, a, 0.027, 0.913 + 0.005 * breathe, -0.007)
    move(p.chest, a, -4, -38, 3)
    move(p.head, a, 4, turn - 11, 4 + 2 * cos(u))
    move(p.armL, a, 0.109, 1.302 + 0.01 * breathe, 0.217)
    move(p.armR, a, 0.074, 1.117, 0.274)
    move(p.poleR, a, -0.36, -1, 0.12)
    move(p.roll, a, 1.17, -1, 0)
    if (win) add(p.armL, bell(19, 92, t), 0.332, 0.206, 0.074)
  } else if (id === star) {
    // She comes down out of the sky, and once it's over she goes back up.
    const high = win ? 0.17 * ramp(12, 74, t) : intro ? 1.35 * (1 - ramp(-10, 42, t)) : 0
    move(p.hip, a, 0.01, 0.957 + 0.012 * breathe, -0.01)
    move(p.pel, a, 3, -14, 0)
    move(p.chest, a, -6, -12 + 2 * breathe, 0)
    move(p.head, a, win ? -19 : 7, turn * 0.6, 3)
    move(p.armL, a, intro ? 0.452 : 0.371, intro ? 1.147 : 0.951, 0.147)
    move(p.armR, a, win ? -0.117 : -0.452, win ? 1.866 + 0.012 * breathe : 1.139, win ? 0.118 : 0.139)
    move(p.poleL, a, 0.9, -0.7, -0.3)
    move(p.poleR, a, -1, win ? 0.1 : -0.7, -0.3)
    move(p.legL, a, 0.074, 0.283 + 0.02 * breathe, 0.124)
    move(p.legR, a, -0.071, 0.177, -0.061)
    move(p.ankleL, a, 51, 0, 0)
    move(p.ankleR, a, 64, 0, 0)
    for (const q of [p.hip, p.armL, p.armR, p.legL, p.legR]) q.y += high
  } else {
    move(p.hip, a, 0.013, 0.879 + 0.007 * breathe, 0)
    move(p.pel, a, 0, 14, 0)
    move(p.chest, a, 1, 18, -4)
    move(p.head, a, -2, turn - 7, 2 * breathe)
    // Far enough apart that the wraps on one arm never cut into the other's.
    move(p.armR, a, 0.108, 1.197 + 0.01 * breathe, 0.186)
    move(p.armL, a, -0.1, 1.26 + 0.01 * breathe, 0.3)
    move(p.poleR, a, -0.932, -1, 0.22)
    move(p.poleL, a, 0.5, -1, 0.1)
    add(p.head, intro ? bell(5, 38, t) : win ? bell(12, 70, t) : 0, 14, 0, 0)
  }
}
