import * as T from 'three/webgpu'
import { attribute, float, Fn, If, mix, smoothstep, texture, uv, vec3, vec4, varying } from 'three/tsl'
import { evening, nightfall } from './evening'
import { light } from './light'
import { calm } from './living'
import { art } from '../assets'

// The Koi Express. tools/skyrail.py lifted it off the painting and straightened
// its side, and here it runs again: out along the far viaduct, round the bend
// and back past the ring until it goes behind the koi sign. Everything is laid
// out in pixels of the painting.
const wide = 2128,
  high = 724
// Where the wheels meet the wall that hides them, how tall the train stands
// there, and how much longer a carriage looks seen square on.
type Stop = [x: number, y: number, tall: number, square: number]
const track: Stop[] = [
  [802, 410, 10.6, 1.42],
  [1000, 409, 11.2, 1.42],
  [1240, 408.6, 12.2, 1.42],
  [1340, 410, 13.1, 1.42],
  [1410, 412.4, 14.2, 1.4],
  [1470, 415.8, 15.6, 1.34],
  [1520, 420, 17, 1.26],
  [1560, 425, 18.6, 1.16],
  [1584, 431, 20.4, 1.08],
  [1594, 438, 22.6, 1],
  [1587, 446, 25.2, 1],
  [1562, 454, 28.6, 1],
  [1527, 462, 33, 1],
  [1477, 473, 39.4, 1],
  [1380, 491.5, 52.4, 1],
  [1327, 499.5, 59.6, 1],
  [1250, 507.5, 70, 1],
  [1193, 515, 77.7, 1],
  [1080, 531.5, 93, 1],
  [1015, 541, 102, 1],
  [965, 549, 108.7, 1],
  [890, 562, 119, 1],
  [835, 571, 126.3, 1],
  [750, 582, 138, 1],
  [700, 593, 144.7, 1],
  [640, 606, 153, 1],
]
// The same line in even steps of its own length, counted in train heights.
const path = (() => {
  const points: Stop[] = []
  for (let i = 1; i < track.length; i++)
    for (let j = 0; j < 8; j++) {
      const p = [
        track[Math.max(0, i - 2)],
        track[i - 1],
        track[i],
        track[Math.min(track.length - 1, i + 1)],
      ]
      const t = j / 8
      points.push(
        [0, 1, 2, 3].map(
          (k) =>
            0.5 *
            (2 * p[1][k] +
              (p[2][k] - p[0][k]) * t +
              (2 * p[0][k] - 5 * p[1][k] + 4 * p[2][k] - p[3][k]) * t * t +
              (3 * p[1][k] - p[0][k] - 3 * p[2][k] + p[3][k]) * t ** 3),
        ) as Stop,
      )
    }
  points.push(track[track.length - 1])
  const run = [0]
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]]
    run.push(run[i - 1] + (2 * Math.hypot(b[0] - a[0], b[1] - a[1])) / (a[2] * a[3] + b[2] * b[3]))
  }
  return { points, run, length: run[run.length - 1] }
})()
/** The line at this distance from its far end. */
export function along(run: number, out: Stop = [0, 0, 0, 0]): Stop {
  const { points, run: runs } = path
  let low = 0,
    top = runs.length - 1
  while (top - low > 1) {
    const mid = (low + top) >> 1
    if (runs[mid] > run) top = mid
    else low = mid
  }
  const t = Math.max(0, Math.min(1, (run - runs[low]) / (runs[top] - runs[low])))
  for (let k = 0; k < 4; k++) out[k] = points[low][k] + (points[top][k] - points[low][k]) * t
  return out
}
// The nose of the train in the painting, and where that is on the line.
const nose = 948,
  noseTall = 111
const painted = (() => {
  let run = path.length
  while (along(run)[0] < nose) run -= 0.01
  return run
})()
const sheet = { wide: 512, high: 288 }
// One carriage is as long as the painted one. The ones behind have no cab in
// front, and the last is the first turned round.
const carriage = 3.54,
  cab = 0.092,
  gap = 0.07
const cars = [
  { from: 0, to: 1, at: 0 },
  { from: cab, to: 1, at: carriage + gap },
  { from: 1, to: 0, at: carriage * (2 - cab) + gap * 2 },
].map((car) => ({ ...car, long: carriage * Math.abs(car.to - car.from) }))
const last = cars[cars.length - 1]
export const length = last.at + last.long
const pace = 3.1
// A short wait before the next one comes.
const lap = path.length + length + 9
/** How far along the line its nose is at this time. */
export const noseAt = (time: number) => (time * pace + path.length * 0.62) % lap

const slices = 12
// Pieces of the painting that stand in front of the line: [x, y, x, y] there,
// and their corner on the sheet.
const posts: [number, number, number, number, number, number][] = [
  [1078, 380, 1096, 542, 96, 120],
  [1370, 380, 1385, 498, 128, 120],
  [931, 388, 950, 416, 208, 120],
  [1228, 388, 1245, 416, 240, 120],
  [638, 424, 672, 604, 160, 112],
]
// The end of the line, and the edge of the building that the far end is behind.
const end = track[track.length - 1][0]
type Pane = T.UniformNode<'vec4', T.Vector4>

/** The whole train is one draw, carried by the plane of the sky. */
export function skyrail(pane: Pane, near: T.UniformNode<'float', number>) {
  const load = new T.TextureLoader()
  const blank = new T.Texture()
  const paint = texture(blank)
  const strips = cars.length * (slices + 1) * 2
  const quads = 1 + 3 + posts.length
  const total = strips + quads * 4
  const place = new T.BufferAttribute(new Float32Array(total * 3), 3).setUsage(T.DynamicDrawUsage)
  const spot = new T.BufferAttribute(new Float32Array(total * 2), 2).setUsage(T.DynamicDrawUsage)
  const glow = new T.BufferAttribute(new Float32Array(total), 1)
  const index: number[] = []
  cars.forEach((_, c) => {
    for (let i = 0; i < slices; i++) {
      const p = (c * (slices + 1) + i) * 2
      index.push(p, p + 1, p + 2, p + 2, p + 1, p + 3)
    }
  })
  for (let q = 0; q < quads; q++) {
    const p = strips + q * 4
    index.push(p, p + 1, p + 2, p + 2, p + 1, p + 3)
    if (q > 0 && q < 4) for (let i = 0; i < 4; i++) glow.setX(p + i, q === 3 ? 0.34 : 1)
    // The last of the posts is a corner of the sign.
    if (q === quads - 1) for (let i = 0; i < 4; i++) glow.setX(p + i, -1)
  }
  type Box = [x0: number, y0: number, x1: number, y1: number]
  /** One upright rectangle of the picture, filled from one of the sheet. */
  function quad(q: number, on: Box, from: Box, cut = -Infinity) {
    const p = strips + q * 4
    for (let i = 0; i < 4; i++) {
      const x = on[i & 1 ? 2 : 0],
        kept = Math.max(cut, x)
      const t = on[2] === on[0] ? 0 : (kept - on[0]) / (on[2] - on[0])
      place.setXYZ(p + i, kept, on[i > 1 ? 3 : 1], 0)
      spot.setXY(p + i, from[0] + (from[2] - from[0]) * t, from[i > 1 ? 3 : 1])
    }
  }
  const patch = (x: number, y: number, w: number, h: number): Box => [
    x / sheet.wide,
    1 - y / sheet.high,
    (x + w) / sheet.wide,
    1 - (y + h) / sheet.high,
  ]
  posts.forEach(([a, b, c, d, u, v], i) => quad(4 + i, [a, b, c, d], patch(u, v, c - a, d - b)))
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position', place)
  geometry.setAttribute('uv', spot)
  geometry.setAttribute('glow', glow)
  geometry.setIndex(index)
  const material = new T.MeshBasicNodeMaterial({ depthWrite: false, toneMapped: false, side: T.DoubleSide })
  const px = attribute('position', 'vec3'),
    lamp = varying(attribute('glow', 'float'))
  material.positionNode = Fn(() => {
    const u = px.x.div(wide).sub(pane.x)
    // Whichever turn of the panorama shows the line.
    const turn = pane.z
      .mul(0.5)
      .sub(u.sub(px.x.div(wide)).add(0.53))
      .round()
    return vec3(
      u.add(turn).div(pane.z).sub(0.5),
      px.y.div(-high).add(1).sub(pane.y).div(pane.w).sub(0.5),
      0.05,
    )
  })()
  material.colorNode = Fn(() => {
    const at = uv().toVar()
    const ink = paint.sample(at).toVar()
    If(light.night.greaterThan(0), () => {
      ink.assign(vec4(mix(ink.rgb, nightfall(ink.rgb), light.night.mul(0.85)), ink.a))
    })
    If(lamp.lessThan(-0.5), () => {
      ink.assign(vec4(ink.rgb.mul(calm(ink.rgb, near)), ink.a))
    })
    const halo = smoothstep(1, 0, at.length())
    const beam = vec3(1, 0.74, 0.4).mul(halo.mul(halo)).mul(lamp)
    const solid = vec4(ink.rgb.mul(ink.a), ink.a)
    return mix(solid, vec4(beam, 0), lamp.greaterThan(0.01).select(float(1), float(0))).mul(
      vec4(vec3(light.dim), 1),
    )
  })()
  material.blending = T.CustomBlending
  material.blendSrc = T.OneFactor
  material.blendDst = T.OneMinusSrcAlphaFactor
  material.transparent = true
  material.forceSinglePass = true
  const mesh = new T.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 6
  mesh.visible = false
  const face = patch(0, 120, 84, 126)
  const a: Stop = [0, 0, 0, 0]
  let close = 0
  function lay(head: number) {
    cars.forEach((car, c) => {
      for (let i = 0; i <= slices; i++) {
        const want = head - car.at - (car.long * i) / slices
        const run = Math.max(0, Math.min(path.length, want))
        // Past either end a slice shrinks to nothing, and keeps its own paint.
        const t = (head - car.at - run) / car.long
        const u = car.from + (car.to - car.from) * Math.max(0, Math.min(1, t))
        const [x, y, tall] = along(run, a)
        const p = (c * (slices + 1) + i) * 2
        place.setXYZ(p, x, y - tall, 0)
        place.setXYZ(p + 1, x, y, 0)
        spot.setXY(p, (u * 448) / sheet.wide, 1)
        spot.setXY(p + 1, (u * 448) / sheet.wide, 1 - 112 / sheet.high)
      }
    })
    const [x, y, tall] = along(head, a)
    // Her face comes round with the bend.
    const bend = head > path.length * 0.5 ? Math.max(0, Math.min(1, (1592 - x) / 120)) : 0
    const on = head > 0 && head < path.length + 2 && bend > 0
    // Beyond the end the nose goes on at its last speed, behind the sign.
    const past = Math.max(0, head - path.length) * tall
    const k = on ? tall / noseTall : 0,
      w = k * bend,
      X = x - past
    quad(0, [X - 76 * w, y - 113.6 * k, X + 8 * w, y + 12.4 * k], face, end)
    const shine = (q: number, x0: number, y0: number, r: number, s: number) =>
      quad(
        q,
        [
          X + (x0 - nose - r) * w,
          y + (y0 - 551.6 - s) * k,
          X + (x0 - nose + r) * w,
          y + (y0 - 551.6 + s) * k,
        ],
        [-1, 1, 1, -1],
        end,
      )
    shine(1, 886, 520, 34, 30)
    shine(2, 932, 521, 38, 32)
    shine(3, 850, 545, 130, 36)
    place.needsUpdate = spot.needsUpdate = true
    // How much of it is passing the ring, for whatever that shakes.
    close =
      Math.max(0, Math.min(1, (head - path.length * 0.68) / 5)) *
      Math.max(0, Math.min(1, (path.length + length - head) / 5))
  }
  lay(painted)
  return {
    mesh,
    /** Load the sheet when the line comes into view, and let it go after. */
    async load() {
      return load.loadAsync(art('neon-train.webp'))
    },
    choose(map: T.Texture | null) {
      if (paint.value !== blank) paint.value.dispose()
      paint.value = map ?? blank
      mesh.visible = !!map
      close = 0
    },
    update(still: boolean) {
      if (mesh.visible) lay(still ? painted : noseAt(evening.clock.value))
    },
    get near() {
      return close
    },
  }
}
