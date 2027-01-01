import type { Fight } from './sim/fight.ts'
import type { Take } from './replay.ts'

/** What the lens is pointed at, and from where. The size is a height in metres. */
export type Shot = {
  x: number
  z: number
  bearing: number
  height: number
  center: number
  elevation: number
  /** The camera's head on one side, in radians. */
  roll?: number
}
const { PI, abs, sin, cos, max, min, exp } = Math
const clamp = (n: number, a: number, b: number) => min(b, max(a, n))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
function ease(a: number, b: number, t: number) {
  const u = clamp((t - a) / (b - a), 0, 1)
  return u * u * (3 - 2 * u)
}
// How far back a 25 degree lens stands to see one metre from top to bottom.
export const throwOf = 1 / (2 * Math.tan((12.5 * PI) / 180))

type Arm = { turn: number; pitch: number; size: number; x: number; y: number; z: number }
const handles = ['turn', 'pitch', 'size', 'x', 'y', 'z'] as const
/** Keep the lens above the boards, and this side of straight down. */
const floor = 0.07
const steepest = 1.32
/**
 * A camera on the end of an arm. The arm is held at a point between the two of
 * them and goes where they go, but it only turns when somebody turns it.
 */
export class Orbit {
  /** Where it is, and where the hand has asked it to be. */
  now: Arm
  aim: Arm
  private start: Arm
  private slid = false
  constructor(shot: Shot, mid: { x: number; z: number }) {
    const back = throwOf * shot.height
    this.now = {
      turn: shot.bearing,
      pitch: Math.atan2(shot.elevation, back),
      size: Math.hypot(back, shot.elevation) / throwOf,
      x: shot.x - mid.x,
      y: shot.center,
      z: shot.z - mid.z,
    }
    this.aim = { ...this.now }
    this.start = { ...this.now }
  }
  /** Parts of a turn, and parts of a quarter turn. */
  swing(across: number, down: number) {
    this.aim.turn += across * PI * 2
    this.aim.pitch = clamp(this.aim.pitch + down * PI * 0.5, -0.5, steepest)
  }
  /** Closer above 1, further below it. */
  zoom(by: number) {
    const { aim, start } = this
    aim.size = clamp(aim.size / by, 0.42, 7)
    // Someone who comes closer wants to see a face. Until they've said otherwise.
    if (!this.slid && start.size > 1.5)
      aim.y = start.y + (1.36 - start.y) * (1 - ease(0.9, start.size, aim.size))
  }
  /** Slide the picture, in parts of its height. */
  slide(right: number, up: number) {
    const { aim } = this,
      { size } = this.now
    this.slid = true
    aim.x = clamp(aim.x - right * size * cos(this.now.turn), -3, 3)
    aim.z = clamp(aim.z - right * size * sin(this.now.turn), -3, 3)
    aim.y = clamp(aim.y - up * size, 0.05, 3)
  }
  /** Catch up with the hand. */
  settle(dt: number) {
    const k = 1 - exp(-min(0.1, dt) * 15)
    for (const key of handles) this.now[key] = lerp(this.now[key], this.aim[key], k)
  }
  /** Still some way to go. */
  get moving() {
    return handles.some((key) => abs(this.aim[key] - this.now[key]) > 0.0004)
  }
  shot(mid: { x: number; z: number }): Shot {
    const { turn, size, x, y, z } = this.now
    const reach = throwOf * size
    // A lens that would go through the boards slides along them instead.
    const pitch = max(this.now.pitch, Math.asin(clamp((floor - y) / reach, -1, 1)))
    return {
      x: mid.x + x,
      z: mid.z + z,
      bearing: turn,
      height: size * cos(pitch),
      center: y,
      elevation: reach * sin(pitch),
    }
  }
}

/** Part of the way from one picture to another, round the shorter side. */
export function between(a: Shot, b: Shot, t: number): Shot {
  const round = (b.bearing - a.bearing) % (2 * PI)
  const turn = round > PI ? round - 2 * PI : round < -PI ? round + 2 * PI : round
  return {
    x: lerp(a.x, b.x, t),
    z: lerp(a.z, b.z, t),
    bearing: a.bearing + turn * t,
    height: lerp(a.height, b.height, t),
    center: lerp(a.center, b.center, t),
    elevation: lerp(a.elevation, b.elevation, t),
  }
}

/**
 * How fast to run the film at this point of a take. Full speed up to the blow,
 * a third of it through the blow, and full speed away. A round that ends on a
 * knockout slows down by itself as soon as it lands, and an ultimate has been
 * directed already.
 */
export function tempo(take: Take, at: number, g: Pick<Fight, 'freeze' | 'rate'>) {
  const { peak, beat } = take
  if (beat === 'ultimate' || g.rate < 1) return 1
  // The ring is already holding its breath.
  if (g.freeze > 1) return 0.75
  const into = ease(peak - 9, peak - 3, at)
  const away = beat === 'ko' ? 1 : 1 - ease(peak + 13, peak + 34, at)
  return 1 - 0.68 * into * (beat === 'ko' ? (at <= peak ? 1 : 0) : away)
}
/**
 * Where to stand for a take. Every other one is from the other side, and every
 * third from up high. The game's own camera keeps the two kinds of ending.
 */
export function direct(
  take: Take,
  n: number,
  at: number,
  scene: { x: number; z: number; span: number; bearing: number; rise: number },
  aspect: number,
): Shot | null {
  if (take.beat === 'ko' || take.beat === 'ultimate') return null
  const side = n % 2 ? 1 : -1
  const along = clamp((at - take.from) / max(1, take.to - take.from), 0, 1)
  const close = ease(take.peak - 40, take.peak - 4, at) * (1 - ease(take.peak + 26, take.peak + 70, at))
  const off = side * (0.44 + 0.5 * along)
  // From an angle they stand closer together, so the lens can come closer too.
  const room = (scene.span * cos(off) + lerp(1.5, 1.18, close)) / aspect
  const height = max(lerp(2.3, aspect < 1 ? 1.9 : 1.72, close), room) + scene.rise * 0.8
  const pitch = n % 3 === 2 ? lerp(0.42, 0.3, along) : lerp(0.02, 0.1, along)
  return {
    x: scene.x,
    z: scene.z,
    bearing: scene.bearing + off,
    height: height * cos(pitch),
    // An upright picture is mostly sky, and its foot is where the controls are.
    center: (aspect < 1 ? 0.98 : max(0.93, 0.47 * height)) + scene.rise * 0.4,
    elevation: throwOf * height * sin(pitch),
  }
}
