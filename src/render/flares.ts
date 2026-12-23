import * as T from 'three/webgpu'
import type { Actor } from './model'
import type { Cue, Combatant } from '../sim/fight'
import { isAttack, moves } from '../sim/moves'
import type { Strike } from '../sim/moves'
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
}
const tip = (a: Actor, move: Strike) => {
  const name = hand[move]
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
class Sparks {
  pos = new T.BufferAttribute(new Float32Array(1750 * 6 * 3), 3).setUsage(T.DynamicDrawUsage)
  rgba = new T.BufferAttribute(new Float32Array(1750 * 6 * 4), 4).setUsage(T.DynamicDrawUsage)
  geom = new T.BufferGeometry()
  index = 0
  mesh: T.Mesh
  constructor() {
    this.geom.setAttribute('position', this.pos)
    this.geom.setAttribute('color', this.rgba)
    const mat = new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      blending: T.AdditiveBlending,
      fog: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      depthWrite: false,
    })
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
    if (this.index + 6 > this.pos.count) return
    this.write(a, col, k)
    this.write(b, col, end)
    this.write(c, col, end)
    this.write(a, col, k)
    this.write(c, col, end)
    this.write(d, col, k)
  }
  finish() {
    this.geom.setDrawRange(0, this.index)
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
  cold: boolean
  src: number
  block: boolean
}
type Trace = { age: number; p: V; q: V; large: boolean }
export class Flares {
  sparks = new Sparks()
  tracers: Trace[][] = [[], []]
  impacts: HitFx[] = []
  contacts: {
    x: number
    z: number
    age: number
    strength: number
    cold: boolean
    dx: number
    dz: number
  }[] = []
  intensity = 0
  last = [-1, -1]
  constructor(scene: T.Scene) {
    scene.add(this.sparks.mesh)
  }
  reset() {
    this.impacts.length = 0
    this.contacts.length = 0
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
    this.contacts.unshift({
      x,
      z,
      age: 0,
      strength: hard ? 1.32 : landing ? 1.03 : type === 'jump' ? 0.82 : 0.69,
      cold: actor.id === 'elara',
      dx: landing ? 0 : dx,
      dz: landing ? 0 : dz,
    })
    if (this.contacts.length > 4) this.contacts.pop()
  }
  hit(cue: Cue, actors: Actor[], reduced: boolean) {
    const id = cue.side,
      attacker = actors[id],
      victim = actors[1 - id]
    const block = cue.event === 'clash',
      move = cue.move!,
      special = moves[move].special
    const cold = attacker.id === 'elara'
    const weapon = tip(attacker, move)
    const joint =
      victim.bones[
        moves[move].level === 'high' ? 'Head' : moves[move].level === 'low' ? 'LLowerLeg' : 'UpperChest'
      ]
    const target = block && moves[move].level !== 'low' ? victim.bones.LLowerArm : joint
    const p = weapon.clone().lerp(target.getWorldPosition(v()), block ? 0.49 : 0.245)
    // A high kick can connect with the hips or the knee on a launched fighter.
    // Anchor the burst to the actual striking point, not the airborne head.
    if (victim.figure.position.y > 0.07) p.lerp(weapon, 0.82)
    const strength =
      (block ? 0.56 : special ? 1.84 : moves[move].power > 95 ? 1.19 : 0.889) * (reduced ? 0.68 : 1)
    const chips: Chip[] = []
    const n = reduced ? 12 : special ? 84 : block ? 25 : 42
    for (let i = 0; i < n; i++) {
      const a = i * 2.39996323 + pick(-0.146, 0.146)
      const speed = pick(0.49, 2.09) * (i % 4 === 0 ? 3.18 : 1.76) * strength
      const d = v(Math.cos(a), Math.sin(a), pick(-0.74, 0.74)).multiplyScalar(speed)
      const c = block ? ice : i % 6 === 0 ? white : cold ? (i % 3 ? cyan : blue) : i % 3 ? gold : red
      chips.push({ d, color: c, weight: pick(0.002, 0.0105), duration: pick(0.17, 0.43) })
    }
    this.impacts.unshift({
      p,
      age: 0,
      energy: strength,
      chips,
      tint: block ? ice : cold ? blue : red,
      cold,
      src: id,
      block,
    })
    this.impacts.length = min(3, this.impacts.length)
    this.intensity = max(this.intensity, reduced ? 0 : strength)
  }
  // Redline coils around the striking arm. Moonfall draws two arcs in the
  // vertical plane of the jump, leaving the fighter's silhouette clear.
  art(actor: Actor, clock: number, start: number, eye: V, tip: V, strength: number, detail: boolean) {
    const cold = actor.id === 'elara',
      batch = this.sparks
    const glow = cold ? cyan : gold,
      edge = cold ? blue : red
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
    if (!cold) {
      const coils = detail ? 3 : 2,
        n = detail ? 22 : 14
      const strike = clip((u - 0.36) * 1.67)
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
        }
        for (let j = 0; j < n; j++) {
          const t = j / n,
            r = (j + 1) / n,
            size = (0.026 + 0.021 * line) * sin(t * PI)
          at(a, t, 0)
          at(b, r, 0)
          at(c, r, size)
          at(d, t, size)
          batch.ribbon(a, b, c, d, edge, energy * 0.75)
          at(c, r, size * 0.24)
          at(d, t, size * 0.24)
          batch.ribbon(a, b, c, d, glow, energy * 0.95)
        }
      }
    } else {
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
  update(
    actors: Actor[],
    cam: T.PerspectiveCamera,
    dt: number,
    detail: boolean,
    players: ReadonlyArray<Pick<Combatant, 'action' | 'tick' | 'count'>> | null,
    reduced: boolean,
  ) {
    const batch = this.sparks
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
    this.intensity *= Math.exp(-12 * dt)
    // Only draw contact effects during a dash, takeoff or landing.
    if (reduced) this.contacts.length = 0
    for (const splash of this.contacts) {
      const { x, z, strength: e, dx, dz, cold } = splash
      const t = splash.age + 0.013
      const life = clip(1 - t / 0.43),
        shine = cold ? ice : white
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
        batch.ribbon(a, b, c, d, i % 5 === 0 ? white : ice, life * 0.9, life * 0.18)
      }
      splash.age += dt
    }
    while (this.contacts.length && this.contacts[this.contacts.length - 1].age > 0.43) this.contacts.pop()
    for (const actor of actors) actor.material.color.setScalar(1)
    const halo = v()
    const lamp = (p: V, col: T.Color, size: number, opacity: number, ratio = 1) => {
      if (opacity < 0.012) return
      halo.copy(p).addScaledVector(eye, 0.073)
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
      const cool = actor.id === 'elara'
      const hot = cool ? ice : gold,
        base = cool ? blue : red
      const move = hero?.action
      for (let i = trail.length - 1; i >= 0; i--) {
        trail[i].age += dt
        if (trail[i].age > (trail[i].large ? 0.213 : 0.129)) trail.splice(i, 1)
      }
      if (hero && move && isAttack(move)) {
        const m = moves[move]
        const rel = hero.tick - m.start
        const fp = tip(actor, move)
        if (m.special) {
          const energy = clip((hero.tick - 1) / 12) * clip((m.end - hero.tick - 4) / 18)
          actor.material.color.setScalar(1 + energy * 0.105)
          if (!reduced) this.art(actor, hero.tick, m.start, eye, fp, energy, detail)
          lamp(fp, base, 0.82, energy * 0.82)
          lamp(fp, hot, 0.33, energy * 0.88)
        }
        if (
          (move === 'meteor' || move === 'scissor' || move === 'lift' || move === 'upper') &&
          rel >= -7 &&
          rel <= 5 &&
          !reduced
        ) {
          const energy = Math.sin((Math.PI * (rel + 7)) / 12)
          lamp(fp, base, 0.46, 0.49 * energy)
          lamp(fp, hot, 0.193, 0.71 * energy)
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
            trail.push({ age: 0, p: fp, q: other, large: m.special })
          }
        }
      }
      for (let i = 1; i < trail.length; i++) {
        const l = trail[i - 1],
          r = trail[i]
        if (l.p.distanceToSquared(r.p) > 0.42) continue
        const strength = pow(clip(1 - l.age / (l.large ? 0.213 : 0.129)), 1.43)
        const head = c.copy(r.p).lerp(r.q, 0.22)
        const tail = d.copy(l.p).lerp(l.q, 0.22)
        batch.ribbon(l.p, r.p, r.q, l.q, base, strength * (l.large ? 0.53 : 0.32))
        batch.ribbon(l.p, r.p, head, tail, hot, strength * 0.59)
        batch.ribbon(
          l.p,
          r.p,
          a.copy(r.p).lerp(r.q, 0.038),
          b.copy(l.p).lerp(l.q, 0.038),
          white,
          strength * 0.64,
        )
      }
    }
    for (const effect of this.impacts) {
      const { age: t, energy: e, tint: col, p, cold, src, block } = effect
      const shock = clip(1 - t / 0.17),
        live = clip(1 - t / 0.09)
      const accent = cold ? ice : gold
      const struck = actors[1 - src].material.color
      struck.setScalar(max(struck.r, 1 + live * (block || reduced ? 0.064 : 0.153)))
      if (shock > 0) {
        const center = v0.copy(p).addScaledVector(eye, 0.085)
        lamp(center, col, (0.96 + t * 3.62) * e, shock * 0.85)
        lamp(center, accent, (0.31 + t * 1.9) * e, shock * 0.88)
        lamp(center, white, 0.112 * e, live * 0.92, 5.1)
        const point = (v: V, h: number, r: number) =>
          v
            .copy(center)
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
          if (!block && !reduced && e > 1 && i % 3 === 0 && live > 0) {
            // Tapered, uneven leading sparks are visible on the impact frame
            // even if several frames elapse before the next presentation.
            const base = 0.068 * e,
              tip = (0.25 + 0.21 * (0.5 + 0.5 * sin(i * 7.89)) + 0.09 * shock) * e
            const az = z + 0.18 * sin(i * 2.09)
            point(a, az - 0.064, base)
            point(b, az + 0.043, tip * 0.57)
            point(c, az + 0.045, tip)
            point(d, az + 0.068, base)
            batch.ribbon(a, b, c, d, accent, live * 0.76, live * 0.43)
          }
          if (i % 4 === 1) {
            point(a, z - 0.14, 0.046 * e)
            point(b, z, 0.046 * e)
            point(c, z + 0.12, 0.046 * e)
            point(d, z, 0.31 * live * (1 + 0.47 * sin(i * 4)) * e)
            batch.ribbon(a, b, c, d, white, live * 0.91)
          }
        }
      }
      for (const speck of effect.chips) {
        const life = clip(1 - t / speck.duration)
        if (life <= 0) continue
        const dir = speck.d
        v0.copy(p).addScaledVector(dir, t + 0.009)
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
    if (this.impacts.length) this.impacts = this.impacts.filter((e) => e.age < 0.46)
    batch.finish()
  }
}
