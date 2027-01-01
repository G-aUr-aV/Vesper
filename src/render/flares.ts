import * as T from 'three/webgpu'
import { materialColor } from 'three/tsl'
import { light } from './light.ts'
import type { Actor } from './model.ts'
import { LIMIT } from '../sim/fight.ts'
import type { Cue, Combatant } from '../sim/fight.ts'
import { isAttack, moves, launches, inFlight, star } from '../sim/moves.ts'
import type { Identity, Strike } from '../sim/moves.ts'
const { PI, sin, cos, pow, min, max } = Math
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
type V = T.Vector3
const color = (q: number) => new T.Color(q)
const gold = color(0xffbc46),
  white = color(0xfff4db),
  ice = color(0xbbfaff),
  red = color(0xff3b16),
  blue = color(0x3296ff),
  cyan = color(0x5efbfe)
// Shared by footwork, trails, impact shards and the six focus techniques.
const palette = {
  kaia: { edge: red, glow: gold, hot: gold },
  elara: { edge: blue, glow: cyan, hot: ice },
  rumi: { edge: color(0xff1768), glow: color(0xff9fcc), hot: color(0xffcbe4) },
  zuri: { edge: color(0x00deab), glow: color(0xcaff2e), hot: color(0xfff064) },
  veyra: { edge: color(0x8e46ff), glow: color(0xff88fa), hot: color(0xe5caff) },
  tara: { edge: color(0xff5725), glow: color(0xffcb29), hot: color(0xffed9c) },
  vesper: { edge: color(0x5a5cff), glow: color(0xffd48a), hot: color(0xfff2cf) },
}
const clip = (n: number) => max(0, min(n, 1))
const pick = (a: number, b: number) => a + (b - a) * Math.random()
const hand: Record<Strike, string> = {
  clinch: 'RHand',
  jab: 'LHand',
  cross: 'RHand',
  hook: 'LHand',
  body: 'LHand',
  smash: 'RHand',
  upper: 'RHand',
  low: 'LFoot',
  side: 'LFoot',
  axe: 'LFoot',
  push: 'LFoot',
  round: 'RFoot',
  sweep: 'RFoot',
  wheel: 'RFoot',
  knee: 'RLowerLeg',
  hammer: 'RHand',
  lift: 'LFoot',
  meteor: 'RLowerLeg',
  scissor: 'RFoot',
  flick: 'LHand',
  straight: 'RHand',
  shovel: 'LHand',
  overhand: 'RHand',
  gazelle: 'LHand',
  corkscrew: 'RHand',
  heartbeat: 'RHand',
  dive: 'RHand',
  rasteira: 'RFoot',
  ponteira: 'LFoot',
  armada: 'RFoot',
  parafuso: 'LFoot',
  crescent: 'LFoot',
  galopante: 'LHand',
  cabecada: 'Head',
  sunwheel: 'RFoot',
  au: 'RFoot',
  chop: 'LHand',
  palm: 'RHand',
  silk: 'LHand',
  fan: 'RHand',
  mirror: 'RHand',
  lotus: 'LFoot',
  willow: 'LFoot',
  iris: 'RFoot',
  reel: 'RFoot',
  thorn: 'LHand',
  knuckle: 'LHand',
  elbow: 'RLowerArm',
  talon: 'LHand',
  maul: 'RHand',
  sunder: 'RLowerArm',
  anklet: 'LFoot',
  sickle: 'RFoot',
  stomp: 'LFoot',
  tusk: 'LFoot',
  pounce: 'LFoot',
  ember: 'RHand',
  dempsey: 'LHand',
  spiral: 'RHand',
  ram: 'RUpperArm',
  glide: 'RFoot',
  compass: 'RFoot',
  nightfall: 'RHand',
  comet: 'RFoot',
  eventide: 'RHand',
  moonrise: 'RHand',
}
const emblemJoint = {
  kaia: 'RHand',
  elara: 'RFoot',
  rumi: 'RHand',
  zuri: 'Hips',
  veyra: 'Chest',
  tara: 'UpperChest',
  vesper: 'Head',
}
const tip = (a: Actor, move: Strike) => {
  const name = hand[move]
  if (name === 'Head') return a.bones.Head.localToWorld(v(0, 0.119, 0.083))
  return a.bones[name].localToWorld(
    name.includes('Hand')
      ? v(name[0] === 'L' ? 0.096 : -0.096, 0, 0)
      : name.includes('Foot')
        ? v(0, -0.042, 0.123)
        : v(0.02, -0.023, 0.044),
  )
}
// A tiny radial fan shares the geometry and draw call of the motion trails.
// The ring radii, colors and soft edges are projected in the camera plane.
const rays = Array.from({ length: 16 }, (_, i) => {
  const angle = (i * PI) / 8
  return [cos(angle), sin(angle)]
})
const stops = [
  [0, 1],
  [0.12, 0.76],
  [0.29, 0.3],
  [0.55, 0.082],
  [1, 0],
]

// Thin streaks and the tapered motion ribbons share a single dynamic buffer.
const capacity = 1750
class Sparks {
  pos = new T.BufferAttribute(new Float32Array(capacity * 4 * 3), 3).setUsage(T.DynamicDrawUsage)
  rgba = new T.BufferAttribute(new Float32Array(capacity * 4 * 4), 4).setUsage(T.DynamicDrawUsage)
  geom = new T.BufferGeometry()
  index = 0
  mesh: T.Mesh
  constructor() {
    // Stream four corners per ribbon. The two triangles reuse the same
    // diagonal at every frame, so the index buffer is immutable.
    const order = new Uint16Array(capacity * 6)
    for (let i = 0, j = 0; i < order.length; i += 6, j += 4) {
      order[i] = order[i + 3] = j
      order[i + 1] = j + 1
      order[i + 2] = order[i + 4] = j + 2
      order[i + 5] = j + 3
    }
    this.geom.setIndex(new T.BufferAttribute(order, 1))
    this.geom.setAttribute('position', this.pos)
    this.geom.setAttribute('color', this.rgba)
    const mat = new T.MeshBasicNodeMaterial({
      vertexColors: true,
      transparent: true,
      blending: T.AdditiveBlending,
      fog: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      depthWrite: false,
    })
    mat.colorNode = materialColor.mul(light.heat.mul(0.6).add(1))
    this.mesh = new T.Mesh(this.geom, mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 8
    this.mesh.layers.set(0)
  }
  write(p: V, tint: T.Color, opacity: number) {
    this.pos.setXYZ(this.index, p.x, p.y, p.z)
    this.rgba.setXYZW(this.index, tint.r, tint.g, tint.b, opacity)
    this.index++
  }
  ribbon(a: V, b: V, c: V, d: V, col: T.Color, k: number, end = k) {
    if (this.index + 4 > this.pos.count) return
    this.write(a, col, k)
    this.write(b, col, end)
    this.write(c, col, end)
    this.write(d, col, k)
  }
  // The same strip with a strength for every corner, for light that fades out
  // along its length and towards one side.
  sheet(a: V, b: V, c: V, d: V, col: T.Color, ka: number, kb: number, kc: number, kd: number) {
    if (this.index + 4 > this.pos.count) return
    this.write(a, col, ka)
    this.write(b, col, kb)
    this.write(c, col, kc)
    this.write(d, col, kd)
  }
  finish() {
    this.geom.setDrawRange(0, this.index * 1.5)
    this.mesh.visible = this.index > 0
    this.pos.clearUpdateRanges()
    this.rgba.clearUpdateRanges()
    if (this.index > 0) {
      this.pos.addUpdateRange(0, this.index * 3)
      this.rgba.addUpdateRange(0, this.index * 4)
      this.pos.needsUpdate = true
      this.rgba.needsUpdate = true
    }
    this.index = 0
  }
}

type Chip = { d: V; color: T.Color; weight: number; duration: number }
type HitFx = {
  p: V
  age: number
  energy: number
  chips: Chip[]
  tint: T.Color
  accent: T.Color
  src: number
  block: boolean
}
// Power is how much of a blow the limb carried there: next to nothing while it
// winds up past her own face, all of it on the way to the target.
type Trace = { age: number; p: V; q: V; large: boolean; power: number }
// The six moments a bout turns on. Each is a shape of its own, so a player
// can tell a break from a surge in the corner of an eye.
const waves = {
  surge: 0.36,
  burst: 0.44,
  crumple: 0.58,
  rim: 0.72,
  armor: 0.4,
  trait: 0.3,
  slam: 0.62,
  dusk: 1.15,
  echo: 0.42,
}
export type Turn = keyof typeof waves
type Wave = { kind: Turn; p: V; dir: V; age: number; tint: T.Color; accent: T.Color }
export const isTurn = (event: string): event is Turn => event in waves
type Living = Pick<Combatant, 'action' | 'tick' | 'count' | 'flow' | 'surging'>
// Radius, width, where each arc starts, how far it runs and how fast it turns.
const trails = [
  [0.292, 0.011, 0.9, 4.9, 0.05],
  [0.262, 0.007, 2.6, 2.1, 0.09],
  [0.24, 0.006, 5.4, 2.7, 0.07],
  [0.214, 0.005, 1.1, 1.7, 0.12],
  [0.335, 0.006, 3.4, 1.5, 0.06],
  [0.352, 0.005, 0.2, 2.2, 0.04],
] as const
// Just outside the painted edge of every deck.
const rope = LIMIT
// Whose light a signature throws. The evening star borrows them all.
const owner: Partial<Record<Strike, Identity>> = {
  smash: 'kaia',
  wheel: 'elara',
  heartbeat: 'rumi',
  sunwheel: 'zuri',
  mirror: 'veyra',
  sunder: 'tara',
  nightfall: star,
}
// How far towards the camera light has to sit to fall behind her face. A blow
// drawn back past her cheek would otherwise hide it behind its own glow.
const face = new T.Vector3()
let dim = 1
function behind(actor: Actor, from: V, eye: V, reach: number, usual: number) {
  actor.bones.Head.getWorldPosition(face).sub(from)
  const depth = face.dot(eye)
  // Sliding it through her head would wash over her cheek on the way. It goes out
  // as the limb leaves her face, and lights up again on the other side.
  const k = clip(3.5 - (2.6 * face.addScaledVector(eye, -depth).length()) / reach)
  const back = depth - 0.19
  if (back >= usual) {
    dim = 1
    return usual
  }
  dim = Math.abs(2 * k - 1)
  return k > 0.5 ? back : usual
}
// How long the light behind a strike hangs in the air, and its four stations
// around each pair of samples. The blow moves half a metre between two frames,
// so the arc is rounded through its neighbours rather than drawn corner to corner.
const LINGER = [0.129, 0.213]
const curve = (out: V, a: V, b: V, c: V, d: V, t: number) => {
  const q = t * t,
    k = q * t
  return out
    .copy(a)
    .multiplyScalar(-0.5 * k + q - 0.5 * t)
    .addScaledVector(b, 1.5 * k - 2.5 * q + 1)
    .addScaledVector(c, -1.5 * k + 2 * q + 0.5 * t)
    .addScaledVector(d, 0.5 * k - 0.5 * q)
}
export class Flares {
  sparks = new Sparks()
  tracers: Trace[][] = [[], []]
  impacts: HitFx[] = []
  contacts: {
    x: number
    z: number
    age: number
    strength: number
    accent: T.Color
    dx: number
    dz: number
  }[] = []
  waves: Wave[] = []
  clock = 0
  intensity = 0
  last = [-1, -1]
  constructor(scene: T.Scene) {
    scene.add(this.sparks.mesh)
  }
  reset() {
    this.impacts.length = 0
    this.contacts.length = 0
    this.waves.length = 0
    this.tracers[0].length = this.tracers[1].length = 0
    this.last = [-1, -1]
    this.intensity = 0
    this.sparks.finish()
  }
  contact(actor: Actor, p: Combatant, type: 'jump' | 'land' | 'dash' | 'fall') {
    // World-space heel spray remains behind when the fighter accelerates.
    const landing = type === 'land' || type === 'fall'
    const hard = type === 'fall' || (landing && p.landingDelay === 10)
    const side = type === 'dash' ? p.dashZ * p.facing : p.airSide * 0.27 * p.facing
    const drive = type === 'dash' ? p.dashX : p.airForward * 0.3
    const dx = sin(p.yaw) * drive + cos(p.yaw) * side,
      dz = cos(p.yaw) * drive - sin(p.yaw) * side
    const joint = type === 'fall' ? 'Hips' : landing ? 'LFoot' : 'RFoot'
    const { x, z } = actor.bones[joint].getWorldPosition(v())
    if (type === 'fall') this.slam(actor, v(x, 0.01, z))
    this.contacts.unshift({
      x,
      z,
      age: 0,
      strength: hard ? 1.32 : landing ? 1.03 : type === 'jump' ? 0.82 : 0.69,
      accent: palette[actor.id].hot,
      dx: landing ? 0 : dx,
      dz: landing ? 0 : dz,
    })
    if (this.contacts.length > 4) this.contacts.pop()
  }
  // A whole body meets the boards.
  private slam(actor: Actor, p: V) {
    const { glow, hot } = palette[actor.id]
    this.waves.unshift({ kind: 'slam', p, dir: v(), age: 0, tint: glow, accent: hot })
    if (this.waves.length > 5) this.waves.pop()
    this.intensity = max(this.intensity, 1.75)
  }
  turn(kind: Turn, actor: Actor, yaw: number, reduced: boolean) {
    const { edge, hot, glow } = palette[kind === 'echo' ? star : actor.id]
    const spot =
      kind === 'crumple' ? 'UpperChest' : kind === 'trait' ? emblemJoint[actor.id] : ('Chest' as const)
    const p = actor.bones[spot].getWorldPosition(v())
    if (kind === 'rim') p.set(actor.figure.position.x, 0, actor.figure.position.z)
    // The same spot is struck twice, and never in quite the same place.
    if (kind === 'echo') p.add(v(pick(-0.07, 0.07), pick(-0.09, 0.09), pick(-0.07, 0.07)))
    this.waves.unshift({
      kind,
      p,
      dir: v(sin(yaw), 0, cos(yaw)),
      age: 0,
      tint: kind === 'armor' ? gold : edge,
      accent: kind === 'burst' || kind === 'rim' ? glow : hot,
    })
    if (this.waves.length > 5) this.waves.pop()
    if (!reduced && kind !== 'trait' && kind !== 'surge')
      this.intensity = max(this.intensity, kind === 'armor' || kind === 'echo' ? 0.7 : 1.34)
  }
  hit(cue: Cue, actors: Actor[], reduced: boolean, weight = 0.6) {
    const id = cue.side,
      attacker = actors[id],
      victim = actors[1 - id]
    // The shock of a Break can be guarded too, and it has no limb behind it.
    const block = cue.event === 'clash',
      move = cue.move,
      special = !!move && !!moves[move].special,
      level = move ? moves[move].level : 'mid'
    const { edge, glow, hot } = palette[attacker.id]
    const weapon = move ? tip(attacker, move) : attacker.bones.Chest.getWorldPosition(v())
    const joint = victim.bones[level === 'high' ? 'Head' : level === 'low' ? 'LLowerLeg' : 'UpperChest']
    const target = block && level !== 'low' ? victim.bones.LLowerArm : joint
    const p = weapon.clone().lerp(target.getWorldPosition(v()), block ? 0.49 : 0.245)
    // A high kick can connect with the hips or the knee on a launched fighter.
    // Anchor the burst to the actual striking point, not the airborne head.
    if (victim.figure.position.y > 0.07) p.lerp(weapon, 0.82)
    const strength =
      (block ? 0.56 : special ? 1.84 : 0.72 + 0.53 * weight + (cue.counter ? 0.2 : 0)) *
      (reduced ? 0.68 : 1)
    // Light leaves the body the way the blow went in.
    const drive = victim.figure.position.clone().sub(attacker.figure.position).setY(0).normalize()
    const chips: Chip[] = []
    const n = reduced ? 12 : special ? 84 : block ? 25 : 42
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996323 + pick(-0.146, 0.146)
      const speed = pick(0.49, 2.09) * (i % 4 === 0 ? 3.18 : 1.76) * strength
      const d = v(Math.cos(a), Math.sin(a), pick(-0.74, 0.74)).multiplyScalar(speed)
      if (!block && i % 2) d.addScaledVector(drive, pick(0.8, 2.9) * strength)
      const c = block ? ice : i % 6 === 0 ? white : i % 3 ? glow : edge
      chips.push({ d, color: c, weight: pick(0.002, 0.0105), duration: pick(0.17, 0.43) })
    }
    this.impacts.unshift({
      p,
      age: 0,
      energy: strength,
      chips,
      tint: block ? ice : edge,
      accent: block ? ice : hot,
      src: id,
      block,
    })
    this.impacts.length = min(3, this.impacts.length)
    this.intensity = max(this.intensity, reduced ? 0 : strength)
  }
  // A trait that is ready to pay out stays visible on the body: embers on
  // Kaia's fists, petals around Veyra. Small marks, well inside the outline.
  aura(actor: Actor, count: number, right: V, up: V, eye: V) {
    const { glow, hot, edge } = palette[actor.id]
    const batch = this.sparks,
      time = this.clock
    const a = v(),
      b = v(),
      c = v(),
      d = v()
    const leaf = (p: V, angle: number, size: number, col: T.Color, k: number, slim = 0.36) => {
      const x = cos(angle),
        y = sin(angle)
      const at = (out: V, along: number, across: number) =>
        out
          .copy(p)
          .addScaledVector(eye, 0.17)
          .addScaledVector(right, (x * along - y * across) * size)
          .addScaledVector(up, (y * along + x * across) * size)
      at(a, -0.5, 0)
      at(b, 0.1, slim)
      at(c, 1, 0)
      at(d, 0.1, -slim)
      batch.ribbon(a, b, c, d, col, k, k * 0.55)
    }
    if (actor.id === 'kaia') {
      for (const name of ['LHand', 'RHand']) {
        const p = actor.bones[name].getWorldPosition(v())
        for (let i = 0; i < count * 2; i++) {
          const t = (time * 1.9 + i * 0.383) % 1
          const q = p.clone().addScaledVector(up, t * 0.21 - 0.02)
          q.addScaledVector(right, 0.035 * sin(i * 4.1 + time * 9))
          leaf(q, PI / 2, 0.066 * (1 - t) + 0.016, i % 2 ? hot : edge, (1 - t) * 0.86)
        }
      }
    } else if (actor.id === 'veyra') {
      const p = actor.bones.Chest.getWorldPosition(v())
      for (let i = 0; i < count; i++) {
        const t = time * 2.3 + (i * 2 * PI) / count
        const q = p
          .clone()
          .addScaledVector(right, 0.37 * cos(t))
          .addScaledVector(up, 0.06 + 0.09 * sin(t))
          .addScaledVector(eye, 0.22 * sin(t))
        leaf(q, t + 1.2, 0.108, glow, 0.8)
        leaf(q, t + 1.2, 0.06, hot, 0.95)
      }
    } else if (actor.id === 'vesper') {
      // With the sky out, its stars come to her. They circle low and wide.
      const p = actor.bones.Hips.getWorldPosition(v())
      for (let i = 0; i < 9; i++) {
        const t = time * (0.9 + 0.1 * (i % 3)) + i * 2.39996,
          r = 0.42 + 0.12 * (i % 3)
        const q = v(p.x + r * cos(t), p.y - 0.62 + 0.19 * i + 0.05 * sin(time * 2 + i), p.z + r * sin(t))
        const k = 0.55 + 0.45 * sin(time * 4.3 + i * 1.9)
        for (let j = 0; j < 4; j++)
          leaf(q, (j * PI) / 2, j % 2 ? 0.062 : 0.036, j % 2 ? white : glow, k, 0.11)
      }
    } else {
      // A ready edge catches the light on the parts that will carry it.
      const places = {
        elara: ['LFoot', 'RFoot'],
        rumi: ['LHand', 'RHand'],
        zuri: ['LFoot', 'RFoot'],
        tara: ['LUpperArm', 'RUpperArm'],
      }[actor.id]
      const quiet = actor.id === 'tara' || actor.id === 'elara'
      for (const name of places) {
        const p = actor.bones[name].getWorldPosition(v())
        const beat = 0.5 + 0.5 * sin(time * (quiet ? 3.1 : 15))
        const k = quiet ? 0.34 + 0.3 * beat : 0.66 + 0.34 * beat
        const size = quiet ? 0.085 : 0.13
        // A four-point glint. Two long arms, two short, breathing slowly.
        for (let i = 0; i < 4; i++)
          leaf(
            p,
            (i * PI) / 2 + (quiet ? 0 : time * 3),
            i % 2 ? size : size * 0.58,
            i % 2 ? hot : glow,
            k,
            0.1,
          )
      }
    }
  }
  // Long exposures turn stars into arcs about the one that holds still. Hers
  // hang behind her head, and the evening star itself sits on the widest.
  halo(actor: Actor, right: V, up: V, eye: V, power: number, detail: boolean) {
    const { glow, hot, edge } = palette[actor.id]
    const batch = this.sparks,
      time = this.clock
    const head = actor.bones.Head
    const turn = head.getWorldQuaternion(new T.Quaternion())
    const back = v(0, 0, -1).applyQuaternion(turn)
    const o = head.localToWorld(v(0, 0.15, -0.13))
    // It stands upright behind her and turns a little way toward the camera, so
    // that it never closes to a line.
    const face = back
      .negate()
      .setY(0)
      .normalize()
      .multiplyScalar(0.55)
      .addScaledVector(eye, 0.75)
      .normalize()
    const x = v(0, 1, 0).cross(face).normalize(),
      y = v().crossVectors(face, x)
    const a = v(),
      b = v(),
      c = v(),
      d = v()
    const at = (out: V, angle: number, r: number) =>
      out
        .copy(o)
        .addScaledVector(x, cos(angle) * r)
        .addScaledVector(y, sin(angle) * r)
    const step = detail ? 0.16 : 0.27
    for (const [i, [r, width, from, span, speed]] of trails.entries()) {
      const start = from + time * speed
      const n = Math.ceil(span / step)
      for (let j = 0; j < n; j++) {
        const t = j / n,
          e = (j + 1) / n
        at(a, start + t * span, r)
        at(b, start + t * span, r - width * t)
        at(c, start + e * span, r - width * e)
        at(d, start + e * span, r)
        const col = i % 3 === 2 ? edge : i % 2 ? hot : glow
        // Each arc is brightest at its leading end.
        batch.ribbon(a, b, c, d, col, power * (0.1 + 0.9 * t) * 0.9, power * (0.1 + 0.9 * e) * 0.9)
      }
    }
    // The star of her name.
    const spot = at(v(), 1.02 + 0.06 * sin(time * 0.5), 0.292)
    const shine = 0.86 + 0.14 * sin(time * 2.3)
    for (let i = 0; i < 8; i++) {
      const angle = (i * PI) / 4,
        long = (i % 2 ? 0.045 : i % 4 ? 0.105 : 0.165) * shine
      const arm = (out: V, bend: number, r: number) =>
        out
          .copy(spot)
          .addScaledVector(right, cos(angle + bend + PI / 2) * r)
          .addScaledVector(up, sin(angle + bend + PI / 2) * r)
      batch.ribbon(spot, arm(b, 0.6, 0.017), arm(c, 0, long), arm(d, -0.6, 0.017), hot, power, power * 0.9)
    }
  }
  shape(
    wave: Wave,
    right: V,
    up: V,
    eye: V,
    lamp: (p: V, col: T.Color, size: number, opacity: number, ratio?: number) => void,
    detail: boolean,
    reduced: boolean,
  ) {
    const { kind, p, dir, age, tint, accent } = wave
    const batch = this.sparks
    const t = clip(age / waves[kind]),
      fade = 1 - t,
      open = 1 - pow(fade, 3)
    const flash = clip(1 - age / 0.075)
    const a = v(),
      b = v(),
      c = v(),
      d = v(),
      high = v(0, 1, 0)
    // A hoop on any two axes, tapered on its inner edge.
    const hoop = (o: V, x: V, y: V, r: number, width: number, col: T.Color, k: number, n = 40) => {
      const at = (out: V, angle: number, s: number) =>
        out
          .copy(o)
          .addScaledVector(x, cos(angle) * s)
          .addScaledVector(y, sin(angle) * s)
      for (let i = 0; i < n; i++) {
        const m = (i * 2 * PI) / n,
          e = ((i + 1) * 2 * PI) / n
        at(a, m, r)
        at(b, m, r - width)
        at(c, e, r - width)
        at(d, e, r)
        // The bright rim falls away toward the center.
        batch.ribbon(a, b, c, d, col, k, k * 0.06)
      }
    }
    const streak = (from: V, to: V, width: number, col: T.Color, k: number, end = 0) => {
      const w = v().crossVectors(v().subVectors(to, from), eye).normalize().multiplyScalar(width)
      a.copy(from).add(w)
      b.copy(to).addScaledVector(w, 0.2)
      c.copy(to).addScaledVector(w, -0.2)
      d.copy(from).sub(w)
      batch.ribbon(a, b, c, d, col, k, end)
    }
    const many = detail && !reduced
    if (kind === 'surge') {
      // She leaves through a hoop of her own light.
      const x = eye.clone().multiplyScalar(-0.44).addScaledVector(dir, 0.3)
      const gate = p.clone().addScaledVector(dir, -0.17 - 0.2 * open)
      hoop(
        gate,
        x.normalize().multiplyScalar(0.47),
        high,
        0.34 + 0.53 * open,
        0.17 * fade + 0.02,
        tint,
        fade,
      )
      hoop(gate, x, high, 0.3 + 0.41 * open, 0.05 * fade + 0.008, accent, fade * 0.95)
      if (!reduced)
        for (let i = 0; i < (many ? 22 : 12); i++) {
          const turn = i * 2.39996,
            r = 0.09 + 0.43 * Math.sqrt((i + 0.5) / 22)
          const q = p
            .clone()
            .addScaledVector(high, r * 1.45 * sin(turn))
            .addScaledVector(eye, r * 0.5 * cos(turn))
            .addScaledVector(dir, 0.5 * open - 0.34 - 0.25 * ((i * 0.37) % 1))
          const tail = q.clone().addScaledVector(dir, -(0.2 + 0.52 * ((i * 0.617) % 1)) * (0.4 + open))
          streak(q, tail, 0.0085, i % 3 ? accent : white, fade * 0.92)
        }
      lamp(p, accent, 0.95, flash * 0.72)
    } else if (kind === 'burst') {
      // The ground ring runs out to the real reach of the shock.
      const ground = v(p.x, 0.012, p.z)
      const x = v(1, 0, 0),
        z = v(0, 0, 1)
      hoop(ground, x, z, 0.2 + 1.55 * open, 0.5 * fade + 0.05, tint, fade, 52)
      hoop(ground, x, z, 0.2 + 1.55 * open, 0.06, white, fade * 0.9, 52)
      hoop(p, right, up, 0.16 + 1.06 * open, 0.29 * fade + 0.02, accent, fade * 0.66, 44)
      if (!reduced)
        for (let i = 0; i < (many ? 30 : 16); i++) {
          const angle = i * 2.39996,
            r = (0.3 + 1.36 * open) * (0.74 + 0.26 * ((i * 0.617) % 1))
          const q = v(p.x + r * cos(angle), 0.02 + 0.5 * open * ((i * 0.37) % 1), p.z + r * sin(angle))
          streak(
            q,
            q.clone().addScaledVector(high, (0.18 + 0.64 * ((i * 0.77) % 1)) * fade),
            0.011,
            accent,
            fade,
          )
        }
      lamp(p, tint, 2.4, flash * 0.8)
      lamp(p, white, 0.9, flash * 0.7)
    } else if (kind === 'crumple') {
      // Three bent blades drive through the body one behind the other, and
      // she folds around them. `dir` is the way she faces, into the blow.
      for (let i = 0; i < 3; i++) {
        const u = clip((age - i * 0.045) / 0.3)
        if (!u || u >= 1) continue
        const k = pow(1 - u, 1.4),
          near = 0.5 - 1.05 * (1 - pow(1 - u, 2.4)) + 0.13 * i,
          tall = (0.3 + 0.5 * u) * (1 - 0.2 * i),
          bend = 0.34 + 0.3 * u
        const nose = p
          .clone()
          .addScaledVector(eye, 0.12)
          .addScaledVector(dir, near - bend)
        for (const way of [1, -1]) {
          const wing = nose
            .clone()
            .addScaledVector(dir, bend)
            .addScaledVector(up, way * tall)
          streak(nose, wing, 0.1 * k + 0.008, i ? accent : white, k, k * 0.1)
          streak(nose, wing, 0.19 * k, tint, k * 0.5, 0)
        }
      }
      lamp(p, white, 0.8, flash * 0.8)
      // Spent light hangs, then drops with her.
      if (!reduced)
        for (let i = 0; i < (many ? 26 : 13); i++) {
          const angle = i * 2.39996,
            r = 0.14 + 0.5 * open * ((i * 0.617) % 1)
          const q = p
            .clone()
            .addScaledVector(right, cos(angle) * r)
            .addScaledVector(up, sin(angle) * r * 0.9 - 0.86 * age * age * (1 + (i % 3)))
          streak(
            q,
            q.clone().addScaledVector(high, 0.035 + 0.09 * fade),
            0.007,
            i % 4 ? accent : white,
            fade,
          )
        }
      lamp(p, tint, 1.7, clip(1 - age / 0.2) * 0.66)
    } else if (kind === 'slam') {
      const flat = v(1, 0, 0),
        deep = v(0, 0, 1)
      hoop(p, flat, deep, 0.2 + 1.5 * open, 0.3 * fade + 0.01, tint, fade * fade * 0.6)
      hoop(p, flat, deep, 0.12 + 0.95 * open, 0.05 * fade + 0.006, white, fade * fade * 0.85)
      // Dust rolls out along the boards and thins as it climbs.
      const n = many ? 11 : 6
      for (let i = 0; i < n; i++) {
        const angle = i * 2.39996,
          far = (0.25 + 1.05 * open) * (0.7 + 0.3 * sin(i * 5.3))
        const q = p
          .clone()
          .addScaledVector(flat, cos(angle) * far)
          .addScaledVector(deep, sin(angle) * far * 0.8)
        q.y = 0.05 + 0.2 * open * (0.6 + 0.4 * sin(i * 3.1))
        lamp(q, tint, 0.3 + 0.55 * open, 0.15 * fade, 1.5)
        // Chips skip away low, along the line they were thrown.
        const chip = q.clone().setY(0.03 + (0.34 + 0.3 * sin(i * 7.7)) * 4 * t * (1 - t))
        const tail = chip
          .clone()
          .addScaledVector(flat, -cos(angle) * 0.24 * fade)
          .addScaledVector(deep, -sin(angle) * 0.2 * fade)
        tail.y -= 0.09 * (1 - 2 * t)
        streak(chip, tail, 0.008, i % 3 ? accent : white, fade * 0.85)
      }
      lamp(p, white, 1.3, flash * 0.75, 1.7)
    } else if (kind === 'rim') {
      // The ring itself answers: a curtain of light where the body met it.
      const center = Math.atan2(p.x, p.z),
        n = many ? 34 : 20,
        reach = 0.47
      const at = (out: V, angle: number, y: number) =>
        out.set(rope * sin(center + angle), y, rope * cos(center + angle))
      for (let i = 0; i < n; i++) {
        const l = -reach + (2 * reach * i) / n,
          r = l + (2 * reach) / n
        const tall = (w: number) => {
          const near = pow(cos((w / reach) * PI * 0.5), 1.5)
          return (0.12 + 1.9 * near) * open * (0.86 + 0.14 * sin(w * 61 + age * 23))
        }
        const k = fade * pow(cos(((l + r) / 2 / reach) * PI * 0.5), 0.8)
        at(a, l, 0.01)
        at(b, l, tall(l))
        at(c, r, tall(r))
        at(d, r, 0.01)
        batch.ribbon(a, b, c, d, i % 2 ? tint : accent, k * 0.78, 0)
        at(b, l, 0.06 + 0.5 * tall(l))
        at(c, r, 0.06 + 0.5 * tall(r))
        batch.ribbon(a, b, c, d, white, k * flash, 0)
      }
      // The camera usually looks along the edge, so face a second veil to it.
      const back = v(sin(center), 0, cos(center))
      const foot = v(rope * back.x, 0, rope * back.z)
      const beams = many ? 21 : 13
      for (let i = 0; i < beams; i++) {
        const w = (2 * i) / (beams - 1) - 1
        const near = pow(cos(w * PI * 0.5), 1.3)
        const tall = (0.2 + 1.86 * near * (0.72 + 0.28 * sin(i * 5.1))) * (0.35 + 0.65 * open)
        const q = foot.clone().addScaledVector(right, w * (0.22 + 0.5 * open))
        const wide = 0.018 + 0.05 * near * fade
        a.copy(q).addScaledVector(right, -wide)
        b.copy(q)
          .addScaledVector(right, -wide * 0.5)
          .addScaledVector(high, tall)
        c.copy(q)
          .addScaledVector(right, wide * 0.5)
          .addScaledVector(high, tall)
        d.copy(q).addScaledVector(right, wide)
        batch.ribbon(a, b, c, d, i % 3 ? accent : tint, fade * (0.34 + 0.6 * near), 0)
      }
      const hub = foot.clone().addScaledVector(high, 0.93).addScaledVector(eye, 0.05)
      const x = right.clone().multiplyScalar(0.42)
      hoop(hub, x, high, 0.25 + 0.93 * open, 0.3 * fade + 0.02, accent, fade * 0.9)
      hoop(hub, x, high, 0.12 + 0.52 * open, 0.05, white, fade * fade)
      for (let i = 0; i < 9; i++) {
        const angle = i * 2.39996
        const r = 0.2 + 0.7 * open
        const q = hub
          .clone()
          .addScaledVector(x, cos(angle) * r)
          .addScaledVector(high, sin(angle) * r)
        streak(hub, q, 0.018 * fade, white, flash, 0.3 * flash)
      }
      lamp(hub, tint, 1.9, flash * 0.8)
    } else if (kind === 'armor') {
      // Bastion. A lotus plate takes the blow and splits along its petals.
      const o = p.clone().addScaledVector(dir, 0.27)
      const x = eye.clone().multiplyScalar(0.62).addScaledVector(dir, -0.42)
      x.y = 0
      x.normalize().multiplyScalar(0.72)
      const spot = (out: V, angle: number, r: number) =>
        out
          .copy(o)
          .addScaledVector(x, cos(angle) * r)
          .addScaledVector(high, sin(angle) * r)
      for (let i = 0; i < 8; i++) {
        const angle = (i * PI) / 4,
          r = 0.45 + 0.2 * open
        spot(a, angle, 0.06 + 0.17 * open)
        spot(b, angle + 0.27, r * 0.67)
        spot(c, angle, r)
        spot(d, angle - 0.27, r * 0.67)
        batch.ribbon(a, b, c, d, i % 2 ? tint : accent, fade * 0.5, fade)
        streak(c.clone(), spot(v(), angle, r + 0.12 + 0.34 * open), 0.01, white, fade * 0.85)
      }
      hoop(o, x, high, 0.49 + 0.25 * open, 0.035, white, fade * 0.8, 32)
      lamp(o, tint, 1.3, flash * 0.77)
    } else if (kind === 'dusk') {
      // The sky goes out. The last of the sunset runs over the whole deck and
      // off its edge, and above her the stars begin to wheel.
      const ground = v(p.x, 0.012, p.z)
      const x = v(1, 0, 0),
        z = v(0, 0, 1)
      const far = 0.3 + 5.4 * (1 - pow(1 - t, 2.2))
      const hush = clip(1.5 * fade)
      hoop(ground, x, z, far, min(far - 0.05, 1.5), tint, hush * 0.5, 64)
      hoop(ground, x, z, far, 0.1, accent, hush, 64)
      hoop(ground, x, z, far * 0.62, 0.045, white, hush * 0.5, 64)
      const pole = p.clone().addScaledVector(high, 0.5).addScaledVector(eye, -0.5)
      const rings = many ? 11 : 6
      for (let i = 0; i < rings; i++) {
        const r = (0.5 + 0.23 * i + 0.05 * sin(i * 7.1)) * (0.55 + 0.45 * open)
        const from = i * 2.39996 + age * (2.6 - 0.12 * i),
          run = (0.9 + 0.7 * ((i * 0.617) % 1)) * (0.3 + 0.7 * open)
        const n = many ? 14 : 8
        for (let j = 0; j < n; j++) {
          const l = j / n,
            k = pow(sin(PI * t), 0.7) * (0.1 + 0.9 * l)
          const at = (out: V, w: number, s: number) =>
            out
              .copy(pole)
              .addScaledVector(right, cos(from + w * run) * s)
              .addScaledVector(up, sin(from + w * run) * s)
          const thick = 0.011 + 0.007 * (i % 3)
          at(a, l, r)
          at(b, l, r - thick)
          at(c, l + 1 / n, r - thick)
          at(d, l + 1 / n, r)
          batch.ribbon(a, b, c, d, i % 3 ? accent : i % 2 ? tint : white, k, k)
        }
      }
      if (!reduced)
        for (let i = 0; i < (many ? 30 : 14); i++) {
          // Motes of the day lift off the boards as the light leaves them.
          const angle = i * 2.39996,
            r = far * (0.35 + 0.6 * ((i * 0.617) % 1))
          const q = v(p.x + r * cos(angle), 0.04 + 1.3 * t * ((i * 0.37) % 1), p.z + r * sin(angle))
          streak(q, q.clone().addScaledVector(high, 0.05 + 0.2 * fade), 0.009, i % 3 ? accent : white, fade)
        }
      lamp(p, tint, 3.2, flash * 0.85)
      lamp(p, white, 1.1, flash * 0.8)
    } else if (kind === 'echo') {
      // A blow remembered. A star opens where it landed, with its own trail.
      const o = p.clone().addScaledVector(eye, 0.2)
      for (let i = 0; i < 8; i++) {
        const angle = (i * PI) / 4 + 0.2,
          long = (i % 2 ? 0.17 : i % 4 ? 0.34 : 0.54) * (0.5 + 0.5 * open)
        const q = o
          .clone()
          .addScaledVector(right, cos(angle) * long)
          .addScaledVector(up, sin(angle) * long)
        streak(o, q, 0.026 * fade, i % 2 ? tint : accent, fade)
        streak(o, o.clone().lerp(q, 0.66), 0.012 * fade, white, fade)
      }
      hoop(o, right, up, 0.13 + 0.4 * open, 0.028, accent, fade * 0.85, 30)
      for (let i = 0; i < 3; i++) {
        const from = i * 2.1 + age * 7,
          r = 0.24 + 0.1 * i + 0.16 * open
        for (let j = 0; j < 7; j++) {
          const l = from + j * 0.16
          const at = (out: V, w: number, s: number) =>
            out
              .copy(o)
              .addScaledVector(right, cos(w) * s)
              .addScaledVector(up, sin(w) * s)
          at(a, l, r)
          at(b, l, r - 0.013)
          at(c, l + 0.16, r - 0.013)
          at(d, l + 0.16, r)
          batch.ribbon(a, b, c, d, i % 2 ? accent : tint, (fade * (j + 1)) / 7)
        }
      }
      lamp(o, tint, 0.9, fade * 0.6)
      lamp(o, white, 0.36, flash * 0.7)
    } else {
      for (let i = 0; i < 4; i++) {
        const angle = (i * PI) / 2,
          r = (i % 2 ? 0.31 : 0.18) * (0.55 + 0.45 * open)
        const o = p.clone().addScaledVector(eye, 0.1)
        const q = o
          .clone()
          .addScaledVector(right, cos(angle) * r)
          .addScaledVector(up, sin(angle) * r)
        streak(o, q, 0.019 * fade, accent, fade)
      }
      lamp(p, accent, 0.34, fade * 0.7)
    }
  }
  // Redline coils around the striking arm. Moonfall draws two arcs in the
  // vertical plane of the jump, leaving the fighter's silhouette clear.
  art(
    actor: Actor,
    clock: number,
    start: number,
    eye: V,
    tip: V,
    strength: number,
    detail: boolean,
    role: Identity = actor.id,
  ) {
    const batch = this.sparks
    const { glow, edge } = palette[role]
    const up = v(0, 1, 0),
      forward = v(0, 0, 1).applyQuaternion(actor.figure.quaternion)
    const side = v().crossVectors(forward, up)
    const origin = actor.figure.position
    const u = clock / start,
      energy = strength * clip((clock - 2) / 11) * clip(1.58 - u)
    if (energy <= 0.02) return
    const a = v(),
      b = v(),
      c = v(),
      d = v(),
      core = v(),
      p = v()
    if (role === 'kaia') {
      const coils = detail ? 3 : 2,
        n = detail ? 22 : 14
      const strike = clip((u - 0.36) * 1.67)
      const near = behind(actor, tip, eye, 0.46, 0)
      const power = energy * dim
      for (let line = 0; line < coils; line++) {
        const at = (out: V, t: number, spread: number) => {
          const x = (t * 1.46 + 0.063 * clock + line / coils) * PI * 2
          const distance = (1 - t) * (0.179 + 0.5 * strike)
          const radius = (0.084 + (1 - t) * 0.132) * (0.91 + 0.09 * sin(32 * t + line)) + spread
          return out
            .copy(tip)
            .addScaledVector(forward, -distance)
            .addScaledVector(up, sin(x) * radius)
            .addScaledVector(side, cos(x) * radius)
            .addScaledVector(eye, near)
        }
        for (let j = 0; j < n; j++) {
          const t = j / n,
            r = (j + 1) / n,
            size = (0.026 + 0.021 * line) * sin(t * PI)
          at(a, t, 0)
          at(b, r, 0)
          at(c, r, size)
          at(d, t, size)
          batch.ribbon(a, b, c, d, edge, power * 0.75)
          at(c, r, size * 0.24)
          at(d, t, size * 0.24)
          batch.ribbon(a, b, c, d, glow, power * 0.95)
        }
      }
    } else if (role === 'elara') {
      // Use the combat root while the rig turns inside it.
      const radius = 0.86 + clip(u) * 0.225
      const n = detail ? 46 : 26
      const head = Math.PI * (0.32 + clip((u - 0.28) * 1.16) * 1.91)
      core.copy(origin).addScaledVector(up, 0.93).addScaledVector(eye, -0.034)
      forward.copy(eye).cross(up).normalize()
      for (let line = 0; line < 2; line++) {
        const at = (out: V, t: number, extra: number) => {
          const angle = head - (1 - t) * PI * (line ? 0.72 : 1.14) + PI * line * 0.83
          const r = radius + extra - 0.12 * line
          return out
            .copy(core)
            .addScaledVector(forward, r * cos(angle))
            .addScaledVector(up, r * 0.81 * sin(angle))
            .addScaledVector(eye, 0.375 * cos(angle + 0.75))
        }
        for (let j = 0; j < n; j++) {
          const t = j / n,
            r = (j + 1) / n,
            weight = energy * sin(PI * t)
          at(a, t, 0)
          at(b, r, 0)
          at(c, r, 0.059)
          at(d, t, 0.059)
          batch.ribbon(a, b, c, d, edge, weight * 0.55)
          at(c, r, 0.008)
          at(d, t, 0.008)
          batch.ribbon(a, b, c, d, glow, weight * 1.25)
        }
      }
    } else {
      // Draw through the same transparent batch as the trails. Keep the
      // marks just in front of the limb so a turn cannot hide the gesture.
      const right = v().crossVectors(up, eye).normalize()
      const charge = clip((u - 0.17) * 1.39)
      // A crest of solid petals opens behind her head, a thin outline in front.
      const crest = role === 'tara' || role === 'veyra'
      const near = crest ? behind(actor, tip, eye, 0.62, 0.148) : 0.148
      const power = Math.min(1, energy * 1.56) * (crest ? dim : 1)
      core.copy(tip).addScaledVector(eye, near)
      const mark = (out: V, x: number, y: number) =>
        out.copy(core).addScaledVector(right, x).addScaledVector(up, y)
      const spoke = (out: V, angle: number, r: number) => mark(out, r * cos(angle), r * sin(angle))
      const jewel = (angle: number, inner: number, r: number, span: number, bend: number) => {
        spoke(a, angle, inner)
        spoke(b, angle + bend - span, r * 0.79)
        spoke(c, angle + bend * 1.4, r)
        spoke(d, angle + bend + span, r * 0.79)
        batch.ribbon(a, b, c, d, edge, power * 0.24, power * 0.86)
        spoke(d, angle + bend, r * 0.75)
        batch.ribbon(a, b, c, d, glow, power * 0.71, power * 0.96)
      }
      if (role === 'rumi') {
        // A pair of heart-shaped shockwaves expand from the punching glove.
        const n = detail ? 50 : 30
        const heart = (point: V, t: number, k: number) => {
          const angle = 2 * PI * t
          return mark(
            point,
            k * sin(angle) ** 3,
            (k * (13 * cos(angle) - 5 * cos(angle * 2) - 2 * cos(angle * 3) - cos(angle * 4) + 2)) / 16,
          )
        }
        for (let line = 0; line < 2; line++) {
          const r = (0.061 + 0.315 * charge) * (line ? 0.73 : 1)
          heart(a, 0, r)
          heart(d, 0, r - 0.012)
          for (let i = 1; i <= n; i++) {
            const t = i / n
            heart(b, t, r)
            heart(c, t, r - (line ? 0.008 : 0.013 + 0.023 * sin(PI * t) ** 2))
            batch.ribbon(a, b, c, d, line ? glow : edge, power * (line ? 0.89 : 1.24))
            a.copy(b)
            d.copy(c)
          }
        }
        for (let k = 0; k < 6; k++)
          jewel(
            (k * PI) / 3 - 0.38 + charge * 0.51,
            0.41 * charge,
            (0.51 + 0.047 * (k % 2)) * charge,
            0.044,
            0,
          )
      } else if (role === 'zuri') {
        // Sunwheel follows the moving foot as the fighter turns upside down.
        // A pinwheel of hooked blades opens behind the handstand.
        core.copy(origin).addScaledVector(up, 0.89).addScaledVector(eye, -0.29)
        const radius = 0.34 + 0.56 * charge
        const start = 0.29 - clock * 0.139
        const blades = detail ? 12 : 8
        for (let i = 0; i < blades; i++) {
          const angle = start + (2 * PI * i) / blades
          jewel(angle, radius * 0.57, radius * (i % 2 ? 1.13 : 0.96), 0.103, 0.26)
          for (let j = 0; j < 4; j++) {
            const x = angle + (2 * PI * j) / (blades * 4)
            const y = x + (2 * PI) / (blades * 4)
            spoke(a, x, radius * 0.75)
            spoke(b, y, radius * 0.75)
            spoke(c, y, radius * 0.767)
            spoke(d, x, radius * 0.767)
            batch.ribbon(a, b, c, d, glow, power * 0.69)
          }
        }
      } else if (role === 'veyra') {
        // A folded pair of mirrored wings splits into floating glass shards.
        const r = 0.119 + 0.34 * charge
        const spread = 0.28 + 0.72 * Math.abs(cos(0.207 * clock))
        for (const side of [-1, 1]) {
          for (let j = 0; j < 6; j++) {
            const angle = 1.18 - j * 0.39
            const length = r * [0.72, 1.17, 1.04, 0.59, 0.84, 1.13][j]
            const x = side * spread
            mark(a, 0, 0)
            mark(b, x * length * cos(angle - 0.25) * 0.72, length * sin(angle - 0.25) * 0.72)
            mark(c, x * length * cos(angle), length * sin(angle))
            mark(d, x * length * cos(angle + 0.24) * 0.66, length * sin(angle + 0.24) * 0.66)
            batch.ribbon(a, b, c, d, edge, 0.095 * power, power * 0.83)
            a.lerp(c, 0.39)
            b.lerp(c, 0.77)
            d.lerp(c, 0.81)
            batch.ribbon(a, b, c, d, glow, power * 0.49, power * 0.96)
          }
          for (let j = 0; j < 3; j++)
            jewel((side * PI) / 2 + j * 0.56 - 0.52, r * 0.92, r * 1.39, 0.035, 0.09)
        }
      } else if (role === star) {
        // The sky turns about the star she is calling down. Its trails wind in
        // until they are one light, and that light falls around her.
        const { hot } = palette[star]
        const gather = clip(u * 1.04)
        const fall = clip((u - 0.94) * 9)
        core
          .copy(origin)
          .addScaledVector(up, 2.24 - 1.5 * fall)
          .addScaledVector(eye, 0.1)
        const turns = detail ? 9 : 5
        for (let i = 0; i < turns; i++) {
          const near = clip(gather * 1.5 - i * 0.06)
          const r = (0.13 + 0.075 * i) * (1.9 - 1.1 * gather * gather)
          const from = i * 2.39996 - clock * (0.09 + 0.011 * (turns - i))
          const run = 0.8 + 1.5 * ((i * 0.617) % 1)
          const n = detail ? 16 : 9
          for (let j = 0; j < n; j++) {
            const l = j / n,
              m = (j + 1) / n
            const k = power * near * (0.08 + 0.92 * l) * (1 - fall)
            const thick = 0.008 + 0.005 * (i % 3)
            spoke(a, from + run * l, r)
            spoke(b, from + run * l, r - thick)
            spoke(c, from + run * m, r - thick)
            spoke(d, from + run * m, r)
            batch.ribbon(a, b, c, d, i % 3 === 2 ? edge : i % 2 ? hot : glow, k, k)
          }
        }
        const shine = (0.14 + 0.5 * gather * gather) * (0.92 + 0.08 * sin(clock * 1.7)) * (1 - 0.7 * fall)
        for (let i = 0; i < 8; i++) {
          const angle = (i * PI) / 4 + PI / 2
          const long = shine * (i % 2 ? 0.34 : i % 4 ? 0.66 : 1)
          mark(a, 0, 0)
          spoke(b, angle + 0.5, shine * 0.13)
          spoke(c, angle, long)
          spoke(d, angle - 0.5, shine * 0.13)
          batch.ribbon(a, b, c, d, i % 2 ? glow : hot, power, power * 0.9)
        }
        if (fall > 0) {
          // All around her, as far as the blow carries and no farther.
          const open = 1 - (1 - clip((u - 0.94) * 2.4)) ** 2.4
          const reach = 0.25 + 1.4 * open,
            left = clip((1.56 - u) * 3) * strength
          const turn = clock * 0.05
          const floor = (out: V, angle: number, r: number) =>
            out.set(origin.x + cos(angle) * r, 0.014, origin.z + sin(angle) * r)
          const n = detail ? 54 : 32
          for (let i = 0; i < n; i++) {
            const l = (i * 2 * PI) / n,
              m = ((i + 1) * 2 * PI) / n
            floor(a, l, reach)
            floor(b, l, reach * 0.45)
            floor(c, m, reach * 0.45)
            floor(d, m, reach)
            batch.ribbon(a, b, c, d, edge, left * 0.62, 0)
            floor(b, l, reach - 0.055)
            floor(c, m, reach - 0.055)
            batch.ribbon(a, b, c, d, hot, left, left * 0.5)
          }
          for (let i = 0; i < (detail ? 10 : 6); i++) {
            const r = reach * (0.25 + 0.066 * i)
            for (let j = 0; j < 8; j++) {
              const l = turn * (2 + i * 0.3) + i * 2.39996 + j * 0.13
              floor(a, l, r)
              floor(b, l, r - 0.016)
              floor(c, l + 0.13, r - 0.016)
              floor(d, l + 0.13, r)
              batch.ribbon(a, b, c, d, i % 2 ? hot : glow, (left * (j + 1)) / 8)
            }
          }
          // The rest of the sky comes down with it.
          for (let i = 0; i < (detail ? 34 : 16); i++) {
            const angle = i * 2.39996,
              r = reach * (0.3 + 0.72 * ((i * 0.617) % 1))
            const drop = ((i * 0.37) % 1) * 1.1 + 2.2 * (1 - clip((u - 0.94) * 4))
            p.set(origin.x + r * cos(angle), 0.02 + drop * left, origin.z + r * sin(angle))
            const long = 0.16 + 0.5 * ((i * 0.77) % 1)
            a.copy(p).addScaledVector(right, 0.009)
            d.copy(p).addScaledVector(right, -0.009)
            b.copy(p).addScaledVector(up, long).addScaledVector(right, 0.002)
            c.copy(p).addScaledVector(up, long).addScaledVector(right, -0.002)
            batch.ribbon(a, b, c, d, i % 3 ? hot : glow, left, 0)
          }
        }
      } else {
        // Two interlocking rows of pointed lotus petals close on the elbow.
        const r = 0.16 + 0.34 * charge
        const spin = 0.61 - 0.053 * clock
        for (let j = 0; j < 8; j++) {
          const a = (j * PI) / 4
          jewel(a + spin, r * 0.45, r, 0.136, 0)
          jewel(a - spin + PI / 8, r * 0.17, r * 0.67, 0.24, 0)
        }
      }
    }
    // Sparks lift off the roof during the wind-up.
    const rise = clip(u * 1.51)
    for (let i = 0; i < (detail ? 25 : 11); i++) {
      const t = (i * 0.617 + clock * 0.037) % 1,
        theta = i * 3.26 + t * 1.3
      const r = 0.17 + 0.6 * (1 - t)
      const height = 0.04 + t * rise * (0.28 + 0.88 * (0.5 + 0.5 * sin(i * 7.426)))
      p.copy(origin).addScaledVector(up, height)
      p.x += r * cos(theta)
      p.z += r * sin(theta)
      const w = 0.006 * (1 + 0.5 * cos(theta))
      a.copy(p).addScaledVector(side, w)
      b.copy(p).addScaledVector(up, -0.009)
      c.copy(p).addScaledVector(side, -w)
      d.copy(p).addScaledVector(up, 0.075)
      batch.ribbon(a, b, c, d, glow, energy * sin(PI * t))
    }
  }
  /** Nothing but the bodies, for a frame that's drawn in ink. */
  hide(actors: Actor[], drawn: boolean) {
    this.sparks.mesh.visible = false
    light.flashColor.value.setScalar(0)
    // Ink is ink, whatever she wears. Only the light along her edges is left to
    // the paper, or a white coat would come apart into scraps.
    for (const actor of actors) actor.material.color.setScalar(drawn ? 0.52 : 1)
  }
  update(
    actors: Actor[],
    cam: T.PerspectiveCamera,
    dt: number,
    detail: boolean,
    players: ReadonlyArray<Living> | null,
    reduced: boolean,
  ) {
    const batch = this.sparks
    this.intensity *= Math.exp(-12 * dt)
    this.clock += dt
    for (const actor of actors) actor.material.color.setScalar(1)
    light.flashColor.value.setScalar(0)
    if (
      !this.contacts.length &&
      !this.impacts.length &&
      !this.waves.length &&
      !this.tracers[0].length &&
      !this.tracers[1].length &&
      !players?.some((p) => isAttack(p.action) || p.flow || p.surging) &&
      !actors.some((actor) => actor.id === star && actor.figure.visible)
    ) {
      if (batch.mesh.visible) batch.finish()
      return
    }
    const right = v(1, 0, 0).applyQuaternion(cam.quaternion),
      up = v(0, 1, 0).applyQuaternion(cam.quaternion),
      eye = v(0, 0, 1).applyQuaternion(cam.quaternion)
    const a = v(),
      b = v(),
      c = v(),
      d = v(),
      v0 = v(),
      v1 = v(),
      w = v()
    // Only draw contact effects during a dash, takeoff or landing.
    if (reduced) this.contacts.length = 0
    for (const splash of this.contacts) {
      const { x, z, strength: e, dx, dz, accent } = splash
      const t = splash.age + 0.013
      const life = clip(1 - t / 0.43),
        shine = accent
      const radius = (0.092 + 0.49 * (1 - life * life)) * e
      const sweep = (dst: V, ang: number, r: number) => dst.set(x + cos(ang) * r, 0.008, z + sin(ang) * r)
      const segments = detail ? 26 : 14
      for (let i = 0; i < segments; i++) {
        const alpha = (i * 2 * PI) / segments,
          beta = alpha + ((2 * PI) / segments) * (0.93 + 0.08 * sin(i * 1.17))
        const width = (0.016 + 0.016 * life) * e
        sweep(a, alpha, radius)
        sweep(b, beta, radius)
        sweep(c, beta, radius + width)
        sweep(d, alpha, radius + width)
        batch.ribbon(
          a,
          b,
          c,
          d,
          shine,
          life * life * (0.31 + 0.15 * sin(alpha * 5)),
          life * life * (0.31 + 0.15 * sin(beta * 5)),
        )
        // Vary the angle of approach and fall speed to keep the splash low.
        const ang = i * 2.399963
        const speed = (0.99 + 0.53 * sin(i * 3.771)) * e
        const vx = speed * cos(ang) - dx * 1.27,
          vz = speed * sin(ang) - dz * 1.27
        const vy = (1.34 + 0.69 * cos(i * 6.051 + 2.43)) * Math.sqrt(e)
        const h = t * (vy - 5.96 * t)
        if (h <= 0) continue
        v0.set(x + vx * t, 0.017 + h, z + vz * t)
        v1.set(x + vx * (t - 0.017), 0.015 + h - 0.017 * (vy - 11.92 * t), z + vz * (t - 0.017))
        w.copy(right).multiplyScalar(0.0023 + 0.0023 * (1 + cos(i)))
        a.copy(v0).add(w)
        b.copy(v1).addScaledVector(w, 0.25)
        c.copy(v1).addScaledVector(w, -0.25)
        d.copy(v0).sub(w)
        batch.ribbon(a, b, c, d, i % 5 === 0 ? white : shine, life * 0.9, life * 0.18)
      }
      splash.age += dt
    }
    while (this.contacts.length && this.contacts[this.contacts.length - 1].age > 0.43) this.contacts.pop()
    const halo = v()
    let brightest = 0.05
    // `near` is how far in front of its spot a glow hangs. Below zero it shines
    // from behind the bodies, and they stand out against it.
    const lamp = (p: V, col: T.Color, size: number, opacity: number, ratio = 1, near = 0.073) => {
      if (opacity < 0.012) return
      // The strongest glow on screen also falls on the bodies and the floor.
      const power = size * opacity
      if (power > brightest) {
        brightest = power
        light.flash.value.copy(p)
        light.flashColor.value
          .copy(col)
          .multiplyScalar(min(2.6, 2.4 * pow(power, 1.7)) * (reduced ? 0.3 : 1))
      }
      halo.copy(p).addScaledVector(eye, near)
      const point = (out: V, axis: number[], radius: number) =>
        out
          .copy(halo)
          .addScaledVector(right, axis[0] * size * radius * 0.5 * ratio)
          .addScaledVector(up, axis[1] * size * radius * 0.5)
      // Fill the core first, so a full effects buffer only loses the dim halo.
      for (let j = 1; j < stops.length; j++) {
        const [inner, bright] = stops[j - 1],
          [outer, dim] = stops[j]
        point(a, rays[0], inner)
        point(b, rays[0], outer)
        for (let i = 1; i <= rays.length; i++) {
          const axis = rays[i % rays.length]
          point(c, axis, outer)
          point(d, axis, inner)
          batch.ribbon(a, b, c, d, col, bright * opacity, dim * opacity)
          a.copy(d)
          b.copy(c)
        }
      }
    }
    for (let id = 0; id < 2; id++) {
      const actor = actors[id],
        hero = players?.[id]
      const trail = this.tracers[id]
      const { hot, edge: base } = palette[actor.id]
      const move = hero?.action
      for (let i = trail.length - 1; i >= 0; i--) {
        trail[i].age += dt
        if (trail[i].age > LINGER[+trail[i].large]) trail.splice(i, 1)
      }
      if (actor.id === star && actor.figure.visible)
        this.halo(actor, right, up, eye, hero?.flow ? 1 : 0.78, detail)
      if (hero?.surging) actor.material.color.setScalar(1.17)
      if (hero?.flow && !reduced) this.aura(actor, hero.flow, right, up, eye)
      if (hero && move && isAttack(move)) {
        const m = moves[move]
        const rel = hero.tick - m.start
        const fp = tip(actor, move)
        if (m.special) {
          const energy = clip((hero.tick - 1) / 12) * clip((m.end - hero.tick - 4) / 18)
          // Once it lands, the light has done its work. Clear the struck face.
          const landed = this.impacts.some((hit) => hit.src === id && !hit.block && hit.age < 0.4)
          const open = landed ? 0.24 : 1
          actor.material.color.setScalar(1 + energy * 0.105)
          if (!reduced) this.art(actor, hero.tick, m.start, eye, fp, energy * open, detail, owner[move])
          // The glow burns behind her fist, so the fist and the one it's meant for stay in view.
          const wide = behind(actor, fp, eye, 0.46, -0.16)
          lamp(fp, base, 0.72, energy * 0.66 * open * dim, 1, wide)
          const core = behind(actor, fp, eye, 0.36, -0.05)
          lamp(fp, hot, 0.24, energy * 0.74 * open * dim, 1, core)
        }
        if ((inFlight(move) || launches(move)) && rel >= -7 && rel <= 5 && !reduced) {
          const energy = Math.sin((Math.PI * (rel + 7)) / 12)
          lamp(fp, base, 0.4, 0.36 * energy, 1, -0.12)
          lamp(fp, hot, 0.15, 0.54 * energy, 1, -0.04)
          actor.material.color.setScalar(1 + energy * 0.058)
        }
        if (rel >= -(m.special ? 18 : 6) && rel <= 3 && !reduced) {
          if (this.last[id] !== hero.count) trail.length = 0
          this.last[id] = hero.count
          if (!trail.length || fp.distanceToSquared(trail.at(-1)!.p) > 0.00064) {
            const j = hand[move].replace('Hand', 'LowerArm').replace('Foot', 'LowerLeg')
            const anchor = actor.bones[j].getWorldPosition(v())
            if (move === 'knee' || move === 'meteor')
              anchor.copy(actor.bones.RUpperLeg.getWorldPosition(v()))
            const other = fp.clone().lerp(anchor, m.special ? 0.68 : 0.36)
            trail.push({
              age: 0,
              p: fp,
              q: other,
              large: m.special,
              power: clip((rel + (m.special ? 11 : 7)) / (m.special ? 7 : 3)),
            })
          }
        }
      }
      const steps = detail ? 5 : 3
      for (let i = 1; i < trail.length; i++) {
        const l = trail[i - 1],
          r = trail[i]
        if (l.p.distanceToSquared(r.p) > 0.42) continue
        const before = trail[i - 2] ?? l,
          after = trail[i + 1] ?? r
        const age = (t: number) => clip((l.age + (r.age - l.age) * t) / LINGER[+l.large])
        // It thins to a point as it gets older and has no hard edge inside.
        const station = (outer: V, inner: V, t: number) => {
          curve(outer, before.p, l.p, r.p, after.p, t)
          curve(inner, before.q, l.q, r.q, after.q, t)
          inner.lerp(outer, 0.72 * age(t))
        }
        station(a, d, 0)
        let here = l.power * pow(1 - age(0), 1.43)
        for (let j = 1; j <= steps; j++) {
          const t = j / steps,
            next = (l.power + (r.power - l.power) * t) * pow(1 - age(t), 1.43)
          station(b, c, t)
          const wide = l.large ? 0.74 : 0.5
          batch.sheet(a, b, c, d, base, here * wide, next * wide, 0, 0)
          v0.copy(a).lerp(d, 0.3)
          v1.copy(b).lerp(c, 0.3)
          batch.sheet(a, b, v1, v0, hot, here * 0.74, next * 0.74, 0, 0)
          v0.copy(a).lerp(d, 0.05)
          v1.copy(b).lerp(c, 0.05)
          batch.sheet(a, b, v1, v0, white, here * 0.7, next * 0.7, next * 0.2, here * 0.2)
          a.copy(b)
          d.copy(c)
          here = next
        }
      }
    }
    for (const effect of this.impacts) {
      const { age: t, energy: e, tint: col, p, accent, src, block } = effect
      const shock = clip(1 - t / 0.17),
        live = clip(1 - t / 0.09)
      const struck = actors[1 - src].material.color
      struck.setScalar(max(struck.r, 1 + live * (block || reduced ? 0.064 : 0.153)))
      if (shock > 0) {
        // The blast opens behind the two bodies, so the blow and the face that
        // takes it stay in clear view. Only a small glint marks the contact.
        const big = !block && e > 1,
          front = v0.copy(p).addScaledVector(eye, 0.085)
        const center = big ? v1.copy(p).addScaledVector(eye, -0.46) : front
        // Full for two frames, then it gets out of the way of the picture.
        const blaze = t < 0.034 ? 1 : 0.5 * shock
        lamp(p, col, (0.62 + t * 3.2) * e, blaze * 0.8, 1, big ? -0.46 : 0.158)
        lamp(p, accent, (0.2 + t * 1.3) * e * (big ? 1.4 : 1), blaze * 0.84, 1, big ? -0.44 : 0.158)
        if (big) lamp(p, accent, 0.16, live * 0.55, 1, 0.158)
        lamp(p, white, big ? 0.08 : 0.09 * e, live * 0.9, 5.1, 0.158)
        const point = (v: V, h: number, r: number, from = center) =>
          v
            .copy(from)
            .addScaledVector(up, sin(h) * r)
            .addScaledVector(right, cos(h) * r)
        const radius = (0.055 + 0.42 * (1 - pow(shock, 3))) * e
        const n = 36
        for (let i = 0; i < n; i++) {
          const z = (i * 2 * PI) / n,
            end = z + 0.175
          point(a, z, radius)
          point(b, end, radius)
          point(c, end, radius + 0.024 * shock)
          point(d, z, radius + 0.024 * shock)
          batch.ribbon(a, b, c, d, block ? ice : accent, (0.23 + 0.66 * live) * shock)
          if (big && !reduced && shock > 0) {
            // Uneven blades of light stand out from behind her, with the wide
            // end at the body. They are there on the very frame of the impact
            // and draw back along their own length.
            const hole = (0.15 + 0.46 * (1 - shock)) * (1 + 0.3 * sin(i * 12.9)) * e,
              long = i % 3 === 0 ? 1 : i % 3 === 1 ? 0.52 : 0.68
            const tip = hole + (0.16 + 0.34 * (0.5 + 0.5 * sin(i * 7.89))) * e * long * shock
            const az = z + 0.19 * sin(i * 2.09),
              half = (0.016 + 0.03 * (0.5 + 0.5 * sin(i * 3.31))) * shock
            point(a, az - half, hole)
            point(b, az - half * 0.3, (hole + tip) * 0.52)
            point(c, az, tip)
            point(d, az + half, hole)
            batch.ribbon(a, b, c, d, i % 3 ? accent : white, pow(shock, 1.4), 0.5 * pow(shock, 1.4))
          }
          if (i % 4 === 1) {
            const size = big ? 0.55 : e
            point(a, z - 0.14, 0.046 * size, front)
            point(b, z, 0.046 * size, front)
            point(c, z + 0.12, 0.046 * size, front)
            point(d, z, 0.31 * live * (1 + 0.47 * sin(i * 4)) * size, front)
            batch.ribbon(a, b, c, d, white, live * 0.91)
          }
        }
      }
      for (const speck of effect.chips) {
        const life = clip(1 - t / speck.duration)
        if (life <= 0) continue
        const dir = speck.d
        // They break out of a shell rather than a point.
        v0.copy(p).addScaledVector(dir, t + (e > 1 ? 0.03 : 0.009))
        v0.y -= 2.81 * t * t
        v1.copy(v0).addScaledVector(dir, -(0.029 * life + 0.003))
        v1.y += t * 0.136
        w.crossVectors(dir, eye)
          .normalize()
          .multiplyScalar(speck.weight * e * (0.4 + life * 0.6))
        a.copy(v0).add(w)
        b.copy(v1)
        c.copy(v0).sub(w)
        d.copy(v0).addScaledVector(dir, 0.003)
        batch.ribbon(a, b, c, d, speck.color, life, life * 0.61)
      }
      effect.age += dt
    }
    while (this.impacts.length && this.impacts[this.impacts.length - 1].age >= 0.46) this.impacts.pop()
    for (const wave of this.waves) {
      this.shape(wave, right, up, eye, lamp, detail, reduced)
      wave.age += dt
    }
    this.waves = this.waves.filter((wave) => wave.age < waves[wave.kind])
    batch.finish()
  }
}
