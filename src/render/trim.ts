import * as T from 'three/webgpu'
import {
  attribute,
  cameraProjectionMatrix,
  cameraViewMatrix,
  cos,
  float,
  floor,
  Fn,
  fract,
  If,
  int,
  mix,
  mod,
  sin,
  smoothstep,
  texture,
  uniform,
  uniformArray,
  uv,
  varying,
  vec3,
  vec4,
} from 'three/tsl'
import { nightfall } from './evening'
import { light } from './light'
import { art } from '../assets'
import { sectors, trimmings } from './trimmings'
import type { Arena } from '../arenas'

// How the pieces of one arena take the wind and a blow.
type Manner = {
  /** How a pivot gives way when the air goes by: along, up and outward. */
  give: [number, number, number]
  /** How far it wanders by itself, the same way, and how fast. */
  roam: [number, number, number]
  pace: number
  /** Floating pieces climb this far in a second, inside a band this high. */
  rise?: [speed: number, from: number, high: number]
  /** Cloth ripples this fast, and this many radians to the metre. */
  ripple: [speed: number, along: number, up: number]
  /** What a soft light around a piece looks like. */
  halo: number
  /** How much the flames flicker. */
  flicker: number
  /** How stiff the springs are: turns a second, and how soon they settle. */
  spring: [beat: number, rest: number]
}
const manners: Record<Arena, Manner> = {
  panorama: {
    give: [0.06, 0.24, 0.3],
    roam: [0.01, 0.018, 0.03],
    pace: 1,
    ripple: [0, 0, 0],
    halo: 0xff9a50,
    flicker: 0.05,
    spring: [0.8, 1.5],
  },
  shrine: {
    give: [0.9, 0.4, 1.3],
    roam: [0.35, 0.08, 0.3],
    pace: 0.32,
    rise: [0.2, -2.6, 12.5],
    ripple: [0, 0, 0],
    halo: 0xff8a3c,
    flicker: 0.16,
    spring: [0.34, 1.1],
  },
  neon: {
    give: [0, 0, 0],
    roam: [0, 0, 0],
    pace: 1,
    ripple: [5.2, 3.1, 0],
    halo: 0x4fd8ff,
    flicker: 0,
    spring: [0.9, 1.7],
  },
  summit: {
    give: [0.05, 0.3, 0.26],
    roam: [0.012, 0.045, 0.03],
    pace: 1.9,
    ripple: [7.6, 2.4, 6],
    halo: 0xffffff,
    flicker: 0,
    spring: [1, 1.8],
  },
  tide: {
    give: [2.2, 1.1, 1.6],
    roam: [4.6, 0.5, 2],
    pace: 0.16,
    ripple: [8.4, 0, -7],
    halo: 0xff7a30,
    flicker: 0.14,
    spring: [0.7, 2.1],
  },
  evenfall: {
    give: [0.8, 0.5, 1.9],
    roam: [0.1, 0.22, 0.1],
    pace: 0.42,
    ripple: [0, 0, 0],
    halo: 0xff8ae0,
    flicker: 0.05,
    spring: [0.3, 0.9],
  },
}
// How fast a blow travels outward through the air, in metres a second.
const speed = 24

/** Everything that hangs and floats around the ring, in one draw. */
export function trim() {
  const load = new T.TextureLoader()
  const paint = texture(new T.Texture())
  // What each part of the ring is doing: swing, push, flash, and its own gust.
  const states = Array.from({ length: sectors }, () => new T.Vector4())
  const speeds = states.map(() => new T.Vector2())
  // How bright each part's lamps have been asked to burn. They swell up to it.
  const stoked = states.map(() => 0)
  const state = uniformArray<'vec4'>(states)
  const give = uniform(new T.Vector3()),
    roam = uniform(new T.Vector3()),
    pace = uniform(1),
    rise = uniform(new T.Vector3()),
    ripple = uniform(new T.Vector3()),
    halo = uniform(new T.Color()),
    flicker = uniform(0),
    gust = uniform(0),
    // Nearer than this it would stand between the camera and the fighters.
    clear = uniform(0),
    // Where the camera looks from, and which way each of two faces is. A post
    // that stands right behind one seems to grow out of her head.
    eye = uniform(new T.Vector2()),
    faces = uniform(new T.Vector4()),
    shy = uniform(0)
  // Its own clock, so that it can be stopped.
  const clock = uniform(0)
  const reach = attribute<'vec4'>('reach', 'vec4'),
    mood = attribute<'vec4'>('mood', 'vec4')
  const seen = varying(float(1)),
    burn = varying(float(0)),
    soft = varying(float(0))
  const material = new T.MeshBasicNodeMaterial({ depthWrite: false, side: T.DoubleSide, toneMapped: false })
  material.vertexNode = Fn(() => {
    const pivot = attribute<'vec3'>('position', 'vec3').toVar()
    const out = vec3(pivot.x, 0, pivot.z).normalize().toVar()
    const along = vec3(out.z.negate(), 0, out.x)
    const own = fract(mood.x).mul(97).toVar()
    const now = (state.element(int(floor(mood.x))) as unknown as T.Node<'vec4'>).toVar()
    const show = float(1).toVar()
    If(rise.z.greaterThan(0), () => {
      const climb = fract(
        pivot.y.add(clock.mul(rise.x).mul(fract(own).mul(0.6).add(0.7)).div(rise.z)),
      ).toVar()
      pivot.y.assign(rise.y.add(climb.mul(rise.z)))
      show.assign(smoothstep(0, 0.08, climb).mul(smoothstep(1, 0.86, climb)))
    })
    const t = clock.mul(pace).toVar()
    const drift = vec3(
      sin(t.mul(0.73).add(own)),
      sin(t.add(own.mul(1.7))),
      sin(t.mul(0.61).add(own.mul(2.3))),
    )
      .mul(roam)
      .add(vec3(now.x, now.y, now.y).mul(give))
      .mul(reach.w)
    // Lighter pieces swing a little quicker than the rest of their part.
    const angle = now.x
      .mul(fract(own.mul(3.1)).mul(0.5).add(0.75))
      .add(
        sin(clock.mul(fract(own).mul(0.7).add(1.3)).add(own))
          .mul(0.055)
          .mul(gust.mul(2).add(1)),
      )
      .mul(mood.y)
      .toVar()
    // What is lifted keeps its top and its bottom together, or a wing crumples.
    const crease = reach.x.mul(ripple.y).add(mood.z.greaterThan(0).select(float(0), reach.y.mul(ripple.z)))
    const ply = sin(crease.add(own).sub(clock.mul(ripple.x))).add(
      sin(crease.mul(1.9).add(own).sub(clock.mul(ripple.x).mul(1.43))).mul(0.4),
    )
    const wave = mood.z
      .mul(ply)
      .mul(now.w.mul(1.3).add(gust.mul(0.8)).add(1))
      .toVar()
    const [s, c] = [sin(angle), cos(angle)]
    const x = reach.x
      .mul(c)
      .sub(reach.y.mul(s))
      .add(mood.z.lessThan(0).select(wave, float(0)))
    const y = reach.x
      .mul(s)
      .add(reach.y.mul(c))
      .add(mood.z.greaterThan(0).select(wave, float(0)))
    const place = pivot
      .add(along.mul(x.add(drift.x)))
      .add(vec3(0, 1, 0).mul(y.add(drift.y)))
      .add(out.mul(drift.z))
    const view = cameraViewMatrix.mul(vec4(place, 1)).toVar()
    const far = cameraViewMatrix.mul(vec4(pivot, 1)).z.negate()
    const from = pivot.xz.sub(eye).toVar()
    const beside = (way: T.Node<'vec2'>) =>
      from
        .dot(way)
        .lessThan(1)
        .select(float(1), from.x.mul(way.y).sub(from.y.mul(way.x)).abs().div(from.dot(way).max(1)))
    const open = smoothstep(0.065, 0.115, beside(faces.xy).min(beside(faces.zw)))
    // Only what stands. Whatever hangs or floats there is scenery.
    const standing = shy.mul(float(1).sub(reach.w.mul(30).min(1)))
    seen.assign(show.mul(smoothstep(clear, clear.add(1.6), far)).mul(mix(1, open, standing)))
    const fire = sin(clock.mul(7.3).add(own))
      .mul(sin(clock.mul(4.7).add(own.mul(1.9))))
      .mul(flicker)
      .add(1)
    soft.assign(mood.w.greaterThan(1.5).select(float(1), float(0)))
    burn.assign(
      mod(mood.w, 2)
        .mul(fire)
        .mul(now.z.mul(soft.mul(0.7).add(0.3)).add(1)),
    )
    return cameraProjectionMatrix.mul(view)
  })()
  material.fragmentNode = Fn(() => {
    const at = uv().toVar()
    const ink = paint.sample(at).toVar()
    const color = ink.rgb.toVar()
    If(light.night.greaterThan(0), () => {
      // What burns keeps its colour when night is called down.
      color.assign(mix(color, nightfall(color), light.night.mul(0.85).mul(burn.min(1).oneMinus())))
    })
    // The flame in a lantern is brighter than its paper.
    const flame = smoothstep(0.7, 0.98, color.r.min(color.g)).mul(burn).mul(light.heat)
    const lit = color.mul(burn.sub(1).max(0).mul(0.9).add(1)).mul(flame.mul(0.9).add(1)).mul(ink.a)
    const fade = smoothstep(1, 0, at.length()).toVar()
    const glow = halo.mul(fade.mul(fade)).mul(burn).mul(light.heat.mul(-0.25).add(1))
    return mix(vec4(lit, ink.a), vec4(glow, 0), soft)
      .mul(seen)
      .mul(vec4(vec3(mix(light.dim, 1, burn.mul(0.4).min(0.4))), 1))
  })()
  material.transparent = true
  // Nothing here overlaps itself, so the backs need no draw of their own.
  material.forceSinglePass = true
  material.blending = T.CustomBlending
  material.blendSrc = T.OneFactor
  material.blendDst = T.OneMinusSrcAlphaFactor
  const mesh = new T.Mesh(new T.BufferGeometry(), material)
  mesh.frustumCulled = false
  mesh.renderOrder = 7
  mesh.visible = false

  let manner = manners.panorama
  type Blow = { x: number; z: number; power: number; age: number }
  let blows: Blow[] = []
  // Where each part of the ring is, for a blow to find it.
  const spots = states.map((_, i) => {
    const a = ((i + 0.5) / sectors) * Math.PI * 2
    return [Math.sin(a) * 7.8, -Math.cos(a) * 7.8]
  })
  function still() {
    for (let i = 0; i < sectors; i++) {
      states[i].set(0, 0, 0, 0)
      speeds[i].set(0, 0)
      stoked[i] = 0
    }
    blows = []
  }
  return {
    mesh,
    load: (venue: Arena) => load.loadAsync(art(venue + '-trim.webp')),
    choose(venue: Arena, sheet: T.Texture) {
      sheet.colorSpace = T.NoColorSpace
      paint.value.dispose()
      paint.value = sheet
      const { pivot, reach, uv, mood, index } = trimmings(venue)
      const geometry = new T.BufferGeometry()
      geometry.setAttribute('position', new T.Float32BufferAttribute(pivot, 3))
      geometry.setAttribute('reach', new T.Float32BufferAttribute(reach, 4))
      geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
      geometry.setAttribute('mood', new T.Float32BufferAttribute(mood, 4))
      geometry.setIndex(index)
      mesh.geometry.dispose()
      mesh.geometry = geometry
      manner = manners[venue]
      give.value.set(...manner.give)
      roam.value.set(...manner.roam)
      pace.value = manner.pace
      rise.value.set(...(manner.rise ?? [0, 0, 0]))
      ripple.value.set(...manner.ripple)
      halo.value.set(manner.halo).convertLinearToSRGB()
      flicker.value = manner.flicker
      still()
      mesh.visible = true
    },
    /** A blow landed here. */
    stir(x: number, z: number, power: number) {
      blows.push({ x, z, power, age: 0 })
      if (blows.length > 8) blows.shift()
    },
    /** Without `awake` it all hangs where it is. */
    update(dt: number, awake: boolean, shown: boolean, wind = 0) {
      mesh.visible = shown && mesh.geometry.index !== null
      if (!awake) return still()
      clock.value = (clock.value + dt) % 3600
      gust.value = wind
      const [beat, rest] = manner.spring,
        k = (beat * 2 * Math.PI) ** 2
      for (const blow of blows) {
        const was = blow.age * speed
        blow.age += dt
        for (let i = 0; i < sectors; i++) {
          const dx = spots[i][0] - blow.x,
            dz = spots[i][1] - blow.z
          const far = Math.hypot(dx, dz)
          if (far < was || far >= blow.age * speed) continue
          const near = Math.min(1.25, 8 / (far + 1))
          // Along the ring it swings away from the blow, and outward it lifts.
          const [ox, oz] = [spots[i][0] / 7.8, spots[i][1] / 7.8]
          const side = (-oz * dx + ox * dz) / far
          const kick = blow.power * near * beat * 2 * Math.PI
          speeds[i].x += kick * (0.34 * side + 0.26 * (i % 2 ? 1 : -1))
          speeds[i].y += kick * 0.62
          stoked[i] = Math.max(stoked[i], Math.min(1.4, blow.power * near))
          states[i].w = Math.max(states[i].w, Math.min(1.6, blow.power * near * 1.2))
        }
      }
      blows = blows.filter((blow) => blow.age * speed < 16)
      // Short steps keep a stiff spring steady when a frame runs long.
      const steps = Math.max(1, Math.ceil(dt * 90)),
        h = dt / steps
      for (let i = 0; i < sectors; i++) {
        const now = states[i],
          v = speeds[i]
        for (let j = 0; j < steps; j++) {
          v.x += (-k * now.x - 2 * rest * v.x) * h
          v.y += (-k * now.y - 2 * rest * v.y) * h
          now.x += v.x * h
          now.y += v.y * h
        }
        now.x = Math.max(-1.1, Math.min(1.1, now.x))
        now.y = Math.max(-1, Math.min(1, now.y))
        now.z += (stoked[i] - now.z) * (1 - Math.exp(-(stoked[i] > now.z ? 15 : 8) * dt))
        stoked[i] *= Math.exp(-3.4 * dt)
        now.w *= Math.exp(-1.5 * dt)
      }
    },
    /** Something big goes by behind this part of the ring. */
    draught(from: number, to: number, power: number) {
      for (let i = from; i <= to; i++) {
        const now = states[((i % sectors) + sectors) % sectors]
        now.w = Math.max(now.w, power)
      }
    },
    view(camera: T.Camera) {
      clear.value = Math.hypot(camera.position.x, camera.position.z) + 2.6
      eye.value.set(camera.position.x, camera.position.z)
    },
    /** Keep the space behind these faces clear of posts, from 0 to 1. */
    frame(camera: T.Camera, amount: number, one: T.Matrix4, two = one) {
      shy.value = amount
      const to = [one, two].flatMap(({ elements: e }) => {
        const x = e[12] - camera.position.x,
          z = e[14] - camera.position.z,
          far = Math.hypot(x, z) || 1
        return [x / far, z / far]
      })
      faces.value.fromArray(to)
    },
  }
}
