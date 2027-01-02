// Wind Zuri's hair into curls.
//
// The sculptor builds her puff from plain balls, and up close that is what they
// look like. This replaces them, in the finished model, with coils that wind
// outward like real curls, and paints the strands they are wound from into the
// empty corner of her texture. It uses the same number of points, so nothing
// else in the file has to move, and running it again gives the same hair.
//
//   node tools/curls.mjs && node tools/detail.mjs zuri && node tools/relief.mjs zuri
import assert from 'node:assert/strict'
import sharp from 'sharp'
import { open } from './glb.mjs'

const { PI, sin, cos, hypot, max, min, sqrt, abs } = Math
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k)
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a) => {
  const l = hypot(...a) || 1
  return a.map((v) => v / l)
}
let seed = 11
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647

// The balls and the loose arcs between them, and the corner of the texture that
// has nothing on it. Every plain surface samples the white a little to its right.
const from = 7072,
  to = 11347
const tile = { left: 0, top: 1540, width: 400, height: 508 }
const rings = 15,
  sides = 6
// The cap under her swept-back hair stands a little proud of it at the temples,
// and shows as two pale slits above the band. Pull it in, and her skull with it.
const skull = [0, 4843],
  cap = 4436
const centre = [0, 1.695, -0.146]

async function strands() {
  const line = (i) => {
    const x = 14 + random() * 372,
      sway = 6 + random() * 16,
      wide = 1.5 + random() * 5
    // Strands catch the light where the coil turns toward you.
    const lit = max(0, 1 - abs(x - 380) / 290) * (0.4 + 0.6 * random())
    const color = ['#b9685a', '#8a4a58', '#dc9560', '#6b3d55'][i % 4]
    const y = -40 + random() * 300,
      long = 180 + random() * 380
    return `<path d="M${x} ${y}Q${x + sway} ${y + long * 0.3} ${x - 3} ${y + long * 0.55}T${x + 4} ${y + long}" stroke="${color}" stroke-width="${wide}" opacity="${lit.toFixed(3)}"/>`
  }
  const groove = () => {
    const x = 20 + random() * 360,
      sway = random() * 14 - 7
    return `<path d="M${x} -10Q${x + sway} 170 ${x - 4} 290T${x + 3} 520" stroke="#08060f" stroke-width="${2 + random() * 5}" opacity="${0.35 + 0.5 * random()}"/>`
  }
  return sharp(
    Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="508">
    <defs><linearGradient id="a"><stop stop-color="#0b0912"/><stop offset=".42" stop-color="#1b1220"/>
    <stop offset=".8" stop-color="#3c2534"/><stop offset="1" stop-color="#573239"/></linearGradient></defs>
    <rect width="400" height="508" fill="url(#a)"/>
    <g fill="none" stroke-linecap="round">${Array.from({ length: 22 }, groove).join('')}${Array.from({ length: 64 }, (_, i) => line(i)).join('')}</g></svg>`),
  )
    .png()
    .toBuffer()
}

const zuri = open('zuri')
const { model, normal } = zuri
const [position, color, place, joints, weights] = [
  'POSITION',
  'COLOR_0',
  'TEXCOORD_0',
  'JOINTS_0',
  'WEIGHTS_0',
].map(zuri.points)
const tail = model.skins[0].joints.findIndex((n) => model.nodes[n].name === 'Tail0')
assert.ok(tail >= 0)

const faces = []
let v = from
const many = Math.floor((to - from) / (rings * sides))
for (let n = 0; n < many; n++) {
  // Spread them evenly over the puff, and turn every one its own way.
  const y = 1 - (2 * (n + 0.5)) / many,
    flat = sqrt(1 - y * y),
    a = n * PI * (3 - sqrt(5))
  const way = [flat * cos(a), y, flat * sin(a)]
  const size = 0.86 + 0.34 * random()
  const out = unit(add(way, [random() - 0.5, random() - 0.5, random() - 0.5], 0.7))
  const side = unit(cross(out, abs(out[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0])),
    up = cross(out, side)
  const seat = add(centre, [way[0] * 0.108, way[1] * 0.092, way[2] * 0.094])
  const start = random() * 2 * PI,
    hand = n % 2 ? 1 : -1,
    turns = 1.55 + 0.35 * random()
  const at = (s) => {
    const angle = start + hand * turns * 2 * PI * s,
      wide = 0.0385 * size * (1 - 0.86 * s ** 0.85)
    return add(
      add(add(seat, side, cos(angle) * wide), up, sin(angle) * wide),
      out,
      (0.027 * s ** 0.9 + 0.011) * size,
    )
  }
  const tint = 0.86 + 0.14 * random()
  for (let i = 0; i < rings; i++) {
    const s = i / (rings - 1)
    const p = at(s),
      along = unit(add(at(min(1, s + 0.02)), at(max(0, s - 0.02)), -1))
    const front = unit(add(out, along, -dot(out, along))),
      wide = cross(along, front)
    const thick = 0.0162 * size * min(1, 0.35 + 3.2 * s) * (1 - 0.24 * s)
    for (let j = 0; j < sides; j++, v++) {
      const b = (j / sides) * 2 * PI,
        face = add(
          wide.map((c) => c * sin(b)),
          front,
          cos(b),
        )
      const point = add(p, face, thick)
      point.forEach((c, k) => position.writeFloatLE(c, v * 12 + k * 4))
      face.forEach((c, k) => normal.writeInt8(Math.round(c * 127), v * 4 + k))
      // Painted light from above, as on the rest of her.
      const lit = dot(face, [0.16, 0.8, 0.58])
      const shade = tint * (0.72 + 0.28 * max(0, lit) - 0.14 * max(0, -lit))
      for (let k = 0; k < 3; k++) color.writeUInt16LE(Math.round(65535 * shade ** 2.2), v * 8 + k * 2)
      const round = 1 - abs((j / sides) * 2 - 1),
        u = tile.left + 12 + (1 - round) * 376,
        w = tile.top + 12 + s * 484
      place.writeUInt16LE(Math.round(((tile.left + 400 - (u - tile.left)) / 2048) * 65535), v * 4)
      place.writeUInt16LE(Math.round((w / 2048) * 65535), v * 4 + 2)
      joints.set([tail, 0, 0, 0], v * 4)
      ;[65535, 0, 0, 0].forEach((c, k) => weights.writeUInt16LE(c, v * 8 + k * 2))
    }
    const r = v - sides
    for (let j = 0; i && j < sides; j++) {
      const a = r - sides + j,
        b = r - sides + ((j + 1) % sides)
      // A mirrored coil is wound the other way round.
      faces.push([a, b, a + sides], [b, b + sides, a + sides])
    }
  }
  const first = v - rings * sides,
    end = v - sides
  for (let j = 1; j < sides - 1; j++)
    faces.push([first, first + j + 1, first + j], [end, end + j, end + j + 1])
}
// Whatever is left over goes inside, where nobody sees it.
for (; v < to; v++) centre.forEach((c, k) => position.writeFloatLE(c, v * 12 + k * 4))

const old = zuri.triangles,
  round = old.findIndex(([a]) => a >= from && a < to),
  kept = old.filter(([a]) => a < from || a >= to)
kept.splice(round, 0, ...faces)
zuri.triangles = kept
console.log(many, 'curls,', faces.length, 'triangles in place of', old.length - kept.length + faces.length)

// The first time, paint her strands and pull the cap in.
const picture = sharp(zuri.picture)
const blank = await picture.clone().extract({ left: 180, top: 1780, width: 1, height: 1 }).raw().toBuffer()
if (min(...blank) > 250) {
  zuri.picture = await picture
    .composite([{ left: tile.left, top: tile.top, input: await strands() }])
    .jpeg({ quality: 94, chromaSubsampling: '4:4:4' })
    .toBuffer()
  for (let c = skull[0]; c <= skull[1]; c++) {
    const p = [0, 4, 8].map((o) => position.readFloatLE(c * 12 + o))
    const aside = min(1, max(0, (abs(p[0]) - 0.025) / 0.03)),
      under = min(1, max(0, (p[1] - 1.6) / 0.02))
    const pull = aside * (c < cap ? 0.09 * under : 0.07)
    ;[0, 1.58, -0.016].forEach((o, k) => position.writeFloatLE(p[k] + (o - p[k]) * pull, c * 12 + k * 4))
  }
}

zuri.save()
