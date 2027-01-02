// Shade Elara's collar towards its open edge, and her shoulder pads as well.
//
// The collar and the pads are the same pale cloth. Where one stands in front
// of the other nothing told them apart, and the collar looked cut from paper.
// This works on the finished file, in place. Run it once, on a fresh model:
// a second run would shade the same edges again.
//
//   node tools/hem.mjs
import fs from 'node:fs'

const file = 'public/art/elara.glb'
// A point on each piece, how wide the shade is in metres, how deep, and the
// tint that the whole piece takes.
const pieces = [
  [15296, 0.012, 0.8, [0.86, 0.86, 0.95]],
  [16748, 0.01, 0.7, [1, 1, 1]],
  [17106, 0.01, 0.7, [1, 1, 1]],
]
const ink = [0.1, 0.09, 0.24]

const src = fs.readFileSync(file)
const length = src.readUInt32LE(12)
const doc = JSON.parse(src.subarray(20, 20 + length))
const { attributes, indices } = doc.meshes[0].primitives[0]
const span = (accessor) => {
  const { byteOffset = 0, byteLength } = doc.bufferViews[doc.accessors[accessor].bufferView]
  return src.subarray(28 + length + byteOffset, 28 + length + byteOffset + byteLength)
}
const position = new Float32Array(Uint8Array.from(span(attributes.POSITION)).buffer),
  triangles = new Uint16Array(Uint8Array.from(span(indices)).buffer),
  color = span(attributes.COLOR_0)
const point = (i) => position.subarray(i * 3, i * 3 + 3)

// A seam splits one point into several vertices. Count them as one again.
const first = new Map()
const weld = Int32Array.from({ length: position.length / 3 }, (_, i) => {
  const key = Array.from(point(i), (v) => Math.round(v * 20000)).join()
  if (!first.has(key)) first.set(key, i)
  return first.get(key)
})
const parent = Int32Array.from(weld, (_, i) => i)
const root = (i) => {
  while (parent[i] !== i) i = parent[i] = parent[parent[i]]
  return i
}
for (let t = 0; t < triangles.length; t += 3)
  for (const e of [1, 2]) parent[root(weld[triangles[t]])] = root(weld[triangles[t + e]])

function away(v, [a, b]) {
  const from = point(a)
  const p = Array.from(point(v), (x, c) => x - from[c]),
    q = Array.from(point(b), (x, c) => x - from[c])
  const size = Math.hypot(...q) ** 2
  const u = Math.max(0, Math.min(1, p.reduce((sum, x, c) => sum + x * q[c], 0) / size))
  return Math.hypot(...p.map((x, c) => x - q[c] * u))
}
for (const [piece, width, depth, tint] of pieces) {
  const sides = new Map(),
    own = new Set()
  for (let t = 0; t < triangles.length; t += 3) {
    if (root(weld[triangles[t]]) !== root(weld[piece])) continue
    for (let e = 0; e < 3; e++) {
      const [a, b] = [e, (e + 1) % 3].map((k) => weld[triangles[t + k]])
      const key = [Math.min(a, b), Math.max(a, b)].join()
      sides.set(key, (sides.get(key) ?? 0) + 1)
      own.add(triangles[t + e])
    }
  }
  // A side that only one triangle has is where the cloth ends.
  const rim = [...sides].filter(([, n]) => n === 1).map(([key]) => key.split(',').map(Number))
  for (const v of own) {
    const shade = Math.max(0, 1 - Math.min(...rim.map((side) => away(v, side))) / width) * depth
    for (let c = 0; c < 3; c++) {
      const at = v * 8 + c * 2
      const shown = (color.readUInt16LE(at) / 65535) ** (1 / 2.2) * tint[c]
      color.writeUInt16LE(Math.round(65535 * (shown + (ink[c] - shown) * shade) ** 2.2), at)
    }
  }
  console.log(piece, own.size, 'points,', rim.length, 'open sides')
}
fs.writeFileSync(file, src)
