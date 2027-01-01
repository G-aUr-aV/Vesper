import * as T from 'three/webgpu'
import {
  abs,
  attribute,
  cameraProjectionMatrix,
  cameraViewMatrix,
  cos,
  float,
  Fn,
  fract,
  mix,
  select,
  sin,
  smoothstep,
  uniform,
  varying,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import type { Arena } from '../arenas'

// Something always moves in the air of an arena. The graphics card works out
// every flake from the clock and a seed, so nothing is streamed per frame.
type Sky = {
  // Metres a second: across, down, and into the picture.
  wind: [number, number, number]
  // Size in metres, how far each one wanders, and how fast it tumbles.
  size: number
  sway: number
  spin: number
  // 0 a round mote, 1 a petal, 2 a streak of rain.
  shape: 0 | 1 | 2
  colors: [number, number]
  // 1 covers what is behind it, 0 only adds light.
  solid: number
  opacity: number
}
const skies: Record<Arena, Sky> = {
  panorama: {
    wind: [0.16, -0.07, 0.03],
    size: 0.019,
    sway: 0.24,
    spin: 1.1,
    shape: 0,
    colors: [0xffd27a, 0xff8fb0],
    solid: 0,
    opacity: 0.72,
  },
  shrine: {
    wind: [-0.46, 0.36, 0.1],
    size: 0.041,
    sway: 0.27,
    spin: 2.3,
    shape: 1,
    colors: [0xffc4e6, 0xee8fd0],
    solid: 1,
    opacity: 0.95,
  },
  neon: {
    wind: [-0.5, 6.4, 0.2],
    size: 0.0062,
    sway: 0,
    spin: 0,
    shape: 2,
    colors: [0x8deaff, 0xff9bd0],
    solid: 0,
    opacity: 0.5,
  },
  summit: {
    wind: [-0.74, 0.5, 0.12],
    size: 0.019,
    sway: 0.19,
    spin: 1,
    shape: 0,
    colors: [0xffffff, 0xe4f3ff],
    solid: 1,
    opacity: 0.9,
  },
  tide: {
    wind: [0.24, -0.05, 0.05],
    size: 0.017,
    sway: 0.3,
    spin: 0.9,
    shape: 0,
    colors: [0xffe39a, 0xfff6d8],
    solid: 0,
    opacity: 0.62,
  },
  // Embers of starlight, going up.
  evenfall: {
    wind: [0.1, -0.24, 0.04],
    size: 0.015,
    sway: 0.2,
    spin: 1.4,
    shape: 0,
    colors: [0xffe2a8, 0xc9b6ff],
    solid: 0,
    opacity: 0.8,
  },
}
// How hard the same air pulls at hair and cloth.
export function breeze(arena: Arena, out: T.Vector3) {
  const [x, , z] = skies[arena].wind
  return out.set(x, 0, z).multiplyScalar(6)
}
const most = 240
export function weather() {
  const wind = uniform(new T.Vector3()),
    form = uniform(new T.Vector4()),
    first = uniform(new T.Color()),
    second = uniform(new T.Color()),
    solid = uniform(1),
    opacity = uniform(1),
    clock = uniform(0)
  const geometry = new T.BufferGeometry()
  const corner = new Float32Array(most * 8),
    seed = new Float32Array(most * 16)
  const index: number[] = []
  // A fixed low-discrepancy scatter. No two visits and no two screens differ.
  for (let i = 0; i < most; i++) {
    const s = [0.754877, 0.569841, 0.819173, 0.438579].map((k) => (0.5 + k * (i + 1)) % 1)
    for (let j = 0; j < 4; j++) {
      corner.set([j % 2 ? 1 : -1, j > 1 ? 1 : -1], (i * 4 + j) * 2)
      seed.set(s, (i * 4 + j) * 4)
    }
    index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3)
  }
  geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(most * 12), 3))
  geometry.setAttribute('corner', new T.BufferAttribute(corner, 2))
  geometry.setAttribute('seed', new T.BufferAttribute(seed, 4))
  geometry.setIndex(index)
  const material = new T.MeshBasicNodeMaterial({ side: T.DoubleSide, toneMapped: false })
  const at = attribute('corner', 'vec2'),
    chance = attribute('seed', 'vec4')
  const [size, sway, spin, shape] = [form.x, form.y, form.z, form.w]
  const edge = varying(at),
    hue = varying(chance.w)
  const near = varying(float(1), 'vNear')
  material.vertexNode = Fn(() => {
    // Each flake crosses a box around the ring and comes in on the far side.
    const pace = chance.w.mul(0.5).add(0.75)
    const flow = fract(
      chance.xyz.add(
        wind
          .mul(vec3(1, -1, 1))
          .mul(clock)
          .mul(pace)
          .div(vec3(12, 4.4, 9)),
      ),
    )
    const turn = clock.mul(spin).add(chance.x.mul(40))
    const p = flow
      .sub(vec3(0.5, 0, 0.5))
      .mul(vec3(12, 4.4, 9))
      .add(vec3(sin(turn.mul(0.61)), sin(turn.mul(0.43)).mul(0.5), cos(turn.mul(0.53))).mul(sway))
    const seen = cameraViewMatrix.mul(vec4(p, 1)).toVar()
    // Fade at the floor, at the top of the box and right before the lens.
    near.assign(
      smoothstep(0, 0.07, flow.y)
        .mul(smoothstep(1, 0.9, flow.y))
        .mul(smoothstep(-1.1, -2.7, seen.z)),
    )
    const angle = select(shape.greaterThan(1.5), wind.x.mul(0.02), turn)
    const c = cos(angle),
      s = sin(angle)
    const wide = select(
      shape.greaterThan(1.5),
      vec2(0.5, 30),
      vec2(cos(turn.mul(1.7)).mul(0.65).add(0.35), 1),
    )
    const q = at
      .mul(select(shape.lessThan(0.5), vec2(1, 1), wide))
      .mul(size.mul(chance.z.mul(0.9).add(0.55)))
    seen.addAssign(vec4(q.x.mul(c).sub(q.y.mul(s)), q.x.mul(s).add(q.y.mul(c)), 0, 0))
    return cameraProjectionMatrix.mul(seen)
  })()
  material.colorNode = Fn(() => {
    const r = edge.length()
    const mote = smoothstep(1, 0.1, r)
    // Two arcs meeting in a point at one end and a notch at the other.
    const petal = smoothstep(
      1,
      0.82,
      r.add(smoothstep(0.1, 1, edge.y).mul(abs(edge.x).oneMinus()).mul(0.34)),
    )
    const streak = smoothstep(1, 0, abs(edge.x)).mul(smoothstep(1, 0.1, abs(edge.y)))
    const mask = select(shape.lessThan(0.5), mote, select(shape.lessThan(1.5), petal, streak))
    const a = mask.mul(opacity).mul(near)
    const tint = mix(first, second, hue).mul(mix(float(1), edge.y.mul(0.14).add(0.92), solid))
    return vec4(tint.mul(a), a.mul(solid))
  })()
  material.blending = T.CustomBlending
  material.blendSrc = T.OneFactor
  material.blendDst = T.OneMinusSrcAlphaFactor
  material.transparent = true
  material.depthWrite = false
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 7
  return {
    mesh,
    choose(arena: Arena) {
      const sky = skies[arena]
      wind.value.set(...sky.wind)
      form.value.set(sky.size, sky.sway, sky.spin, sky.shape)
      first.value.setHex(sky.colors[0], T.NoColorSpace)
      second.value.setHex(sky.colors[1], T.NoColorSpace)
      solid.value = sky.solid
      opacity.value = sky.opacity
    },
    // `dt` already carries a knockout's slow motion, so the air slows too.
    update(dt: number, tier: number, still: boolean) {
      clock.value += dt
      mesh.visible = tier > 0 && !still
      geometry.setDrawRange(0, 6 * (tier > 2 ? most : 110))
    },
  }
}
