// Bake what the arena lights need to know about each fighter's surface.
//
// The meshes carry painted shading and no normals. Work them out here, once,
// so a phone never has to. Each vertex gets
//   _RELIEF   its normal as three signed bytes, and how much of it is face
//   COLOR_0.a how open it is to the sky, from short rays cast over the body
// Run this last, after tools/detail.mjs. Running it again replaces the result.
import fs from 'node:fs'
import assert from 'node:assert/strict'
import { identities } from '../src/sim/moves.ts'

const u32 = (n) => {
  const b = Buffer.alloc(4)
  b.writeUInt32LE(n)
  return b
}
const chunk = (type, src, fill = 0) => {
  const pad = Buffer.alloc(-src.length & 3, fill)
  return Buffer.concat([u32(src.length + pad.length), Buffer.from(type), src, pad])
}

function normals(position, triangles) {
  const count = position.length / 3
  const own = new Float32Array(count * 3)
  for (let j = 0; j < triangles.length; j += 3) {
    const [a, b, c] = [triangles[j] * 3, triangles[j + 1] * 3, triangles[j + 2] * 3]
    const [ux, uy, uz, wx, wy, wz] = [b, c].flatMap((k) =>
      [0, 1, 2].map((i) => position[k + i] - position[a + i]),
    )
    // The cross product is already weighted by the area of the triangle.
    for (const k of [a, b, c]) {
      own[k] += uy * wz - uz * wy
      own[k + 1] += uz * wx - ux * wz
      own[k + 2] += ux * wy - uy * wx
    }
  }
  // Colour and texture seams split one point into several vertices. Gather
  // them again, or every seam would show as a crease in the light.
  const seams = new Map()
  for (let i = 0; i < count; i++) {
    const key = [0, 1, 2].map((c) => Math.round(position[i * 3 + c] * 8000)).join()
    if (seams.has(key)) seams.get(key).push(i)
    else seams.set(key, [i])
  }
  const out = new Float32Array(count * 3)
  for (const group of seams.values())
    for (const i of group) {
      const k = i * 3
      const sum = [own[k], own[k + 1], own[k + 2]]
      const length = Math.hypot(...sum)
      for (const o of group) {
        if (o === i) continue
        const n = own.subarray(o * 3, o * 3 + 3)
        const dot = n[0] * own[k] + n[1] * own[k + 1] + n[2] * own[k + 2]
        // The two faces of one sheet of cloth meet here too. Keep them apart.
        if (length && dot < 0.2 * length * Math.hypot(...n)) continue
        for (let c = 0; c < 3; c++) sum[c] += n[c]
      }
      const size = Math.hypot(...sum) || 1
      for (let c = 0; c < 3; c++) out[k + c] = sum[c] / size
    }
  return { out, seams }
}

// A small bounding volume tree. Good for a few million short rays a second.
function tree(position, triangles) {
  const n = triangles.length / 3
  const order = Uint32Array.from({ length: n }, (_, i) => i)
  const mid = new Float32Array(n * 3)
  for (let i = 0; i < n; i++)
    for (let c = 0; c < 3; c++)
      mid[i * 3 + c] =
        (position[triangles[i * 3] * 3 + c] +
          position[triangles[i * 3 + 1] * 3 + c] +
          position[triangles[i * 3 + 2] * 3 + c]) /
        3
  const nodes = []
  const grow = (from, to) => {
    const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
    for (let i = from; i < to; i++)
      for (let v = 0; v < 3; v++)
        for (let c = 0; c < 3; c++) {
          const p = position[triangles[order[i] * 3 + v] * 3 + c]
          box[c] = Math.min(box[c], p)
          box[c + 3] = Math.max(box[c + 3], p)
        }
    const node = { box, from, to, left: null, right: null }
    nodes.push(node)
    if (to - from > 6) {
      const axis = [0, 1, 2].sort((a, b) => box[b + 3] - box[b] - (box[a + 3] - box[a]))[0]
      order.subarray(from, to).sort((a, b) => mid[a * 3 + axis] - mid[b * 3 + axis])
      const half = (from + to) >> 1
      node.left = grow(from, half)
      node.right = grow(half, to)
    }
    return node
  }
  const root = grow(0, n)
  const stack = []
  // Distance to the first surface along a ray, or `far` when it runs free.
  return (ox, oy, oz, dx, dy, dz, far) => {
    let best = far
    stack.length = 0
    stack.push(root)
    while (stack.length) {
      const { box, left, right, from, to } = stack.pop()
      let near = 0,
        exit = best
      const o = [ox, oy, oz],
        d = [dx, dy, dz]
      for (let c = 0; c < 3; c++) {
        const inv = 1 / (d[c] || 1e-9)
        const a = (box[c] - o[c]) * inv,
          b = (box[c + 3] - o[c]) * inv
        near = Math.max(near, Math.min(a, b))
        exit = Math.min(exit, Math.max(a, b))
      }
      if (near > exit) continue
      if (left) {
        stack.push(left, right)
        continue
      }
      for (let i = from; i < to; i++) {
        const t = order[i] * 3
        const a = triangles[t] * 3,
          b = triangles[t + 1] * 3,
          c = triangles[t + 2] * 3
        const e1x = position[b] - position[a],
          e1y = position[b + 1] - position[a + 1],
          e1z = position[b + 2] - position[a + 2]
        const e2x = position[c] - position[a],
          e2y = position[c + 1] - position[a + 1],
          e2z = position[c + 2] - position[a + 2]
        const px = dy * e2z - dz * e2y,
          py = dz * e2x - dx * e2z,
          pz = dx * e2y - dy * e2x
        const det = e1x * px + e1y * py + e1z * pz
        if (Math.abs(det) < 1e-12) continue
        const tx = ox - position[a],
          ty = oy - position[a + 1],
          tz = oz - position[a + 2]
        const u = (tx * px + ty * py + tz * pz) / det
        if (u < 0 || u > 1) continue
        const qx = ty * e1z - tz * e1y,
          qy = tz * e1x - tx * e1z,
          qz = tx * e1y - ty * e1x
        const v = (dx * qx + dy * qy + dz * qz) / det
        if (v < 0 || u + v > 1) continue
        const hit = (e2x * qx + e2y * qy + e2z * qz) / det
        if (hit > 0.0008 && hit < best) best = hit
      }
    }
    return best
  }
}
const rays = 72,
  reach = 0.19
function openness(position, triangles, normal, seams, base) {
  // What she can take off must not leave a shadow on what is under it.
  const own = triangles.filter((_, i) => {
    const t = i - (i % 3)
    return Math.max(triangles[t], triangles[t + 1], triangles[t + 2]) < base
  })
  const worn = tree(position, triangles),
    bare = tree(position, own)
  const count = position.length / 3
  const open = new Float32Array(count)
  for (const group of seams.values()) {
    for (const i of group) {
      const k = i * 3
      const cast = i < base ? bare : worn
      const [nx, ny, nz] = normal.subarray(k, k + 3)
      const flip = Math.abs(ny) > 0.9
      let tx = flip ? 0 : nz,
        ty = flip ? -nz : 0,
        tz = flip ? ny : -nx
      const l = Math.hypot(tx, ty, tz) || 1
      tx /= l
      ty /= l
      tz /= l
      const bx = ny * tz - nz * ty,
        by = nz * tx - nx * tz,
        bz = nx * ty - ny * tx
      let sum = 0
      for (let r = 0; r < rays; r++) {
        // Cosine weighted, on a golden spiral. The same for every vertex, so
        // neighbours agree and the result needs little smoothing.
        const u = (r + 0.5) / rays,
          a = r * 2.399963
        const s = Math.sqrt(u),
          up = Math.sqrt(1 - u),
          x = s * Math.cos(a),
          y = s * Math.sin(a)
        const dx = tx * x + bx * y + nx * up,
          dy = ty * x + by * y + ny * up,
          dz = tz * x + bz * y + nz * up
        // Start above braid, seams and badges, which lie on the cloth itself.
        const far = cast(
          position[k] + nx * 0.008,
          position[k + 1] + ny * 0.008,
          position[k + 2] + nz * 0.008,
          dx,
          dy,
          dz,
          reach,
        )
        sum += Math.min(1, far / reach) ** 0.6
      }
      open[i] = sum / rays
    }
    const mean = group.reduce((a, i) => a + open[i], 0) / group.length
    for (const i of group) open[i] = mean
  }
  // Two rounds over the mesh edges take out the last speckle.
  for (let pass = 0; pass < 2; pass++) {
    const sum = Float32Array.from(open),
      weight = new Float32Array(count).fill(1)
    for (let j = 0; j < triangles.length; j += 3)
      for (let e = 0; e < 3; e++) {
        const a = triangles[j + e],
          b = triangles[j + ((e + 1) % 3)]
        sum[a] += open[b] * 0.5
        sum[b] += open[a] * 0.5
        weight[a] += 0.5
        weight[b] += 0.5
      }
    for (let i = 0; i < count; i++) open[i] = sum[i] / weight[i]
  }
  return open
}

const chosen = process.argv.slice(2)
for (const id of chosen.length ? chosen : identities) {
  const file = 'public/art/' + id + '.glb'
  const src = fs.readFileSync(file)
  const length = src.readUInt32LE(12)
  const doc = JSON.parse(src.subarray(20, 20 + length))
  let bin = Buffer.from(src.subarray(28 + length, 28 + length + doc.buffers[0].byteLength))
  const primitive = doc.meshes[0].primitives[0]
  const read = (ix, size) => {
    const a = doc.accessors[ix]
    const { byteOffset, byteLength } = doc.bufferViews[a.bufferView]
    const Kind = { 5120: Int8Array, 5121: Uint8Array, 5123: Uint16Array, 5126: Float32Array }[
      a.componentType
    ]
    const bytes = Uint8Array.from(bin.subarray(byteOffset, byteOffset + byteLength))
    const data = new Kind(bytes.buffer)
    assert.equal(data.length, a.count * size)
    return data
  }
  const { attributes } = primitive
  const position = read(attributes.POSITION, 3),
    triangles = read(primitive.indices, 1),
    joint = read(attributes.JOINTS_0, 4),
    weight = read(attributes.WEIGHTS_0, 4)
  const count = position.length / 3
  const { out: normal, seams } = normals(position, triangles)
  const open = openness(position, triangles, normal, seams, doc.meshes[0].extras.outfit.base)

  const skin = doc.skins[0]
  const head = skin.joints.findIndex((n) => doc.nodes[n].name === 'Head')
  // The inverse bind matrices here only move, so the joint sits at minus that.
  const rest = read(skin.inverseBindMatrices, 16).subarray(head * 16, head * 16 + 16)
  assert.ok(Math.abs(rest[0] - 1) + Math.abs(rest[5] - 1) + Math.abs(rest[10] - 1) < 0.001)
  const skull = [-rest[12], -rest[13] + 0.1, -rest[14]]
  const relief = new Int8Array(count * 4)
  for (let i = 0; i < count; i++) {
    let share = 0
    for (let j = 0; j < 4; j++) if (joint[i * 4 + j] === head) share += weight[i * 4 + j] / 65535
    let n = [...normal.subarray(i * 3, i * 3 + 3)]
    if (share > 0.4) {
      // A drawn face lit by its real slopes looks carved. Round it off.
      const d = skull.map((c, k) => position[i * 3 + k] - c),
        r = Math.hypot(...d) || 1,
        soft = 0.8 * Math.min(1, (share - 0.4) * 3)
      n = n.map((v, k) => v + (d[k] / r - v) * soft)
      const size = Math.hypot(...n) || 1
      n = n.map((v) => v / size)
    }
    // Half the steps pack a fifth smaller, and a degree never shows.
    const even = (v) => 2 * Math.round(v * 63)
    relief.set([...n.map(even), even(Math.min(1, share))], i * 4)
  }

  const ink = doc.bufferViews[doc.accessors[attributes.COLOR_0].bufferView]
  for (let i = 0; i < count; i++)
    bin.writeUInt16LE((Math.round(255 * Math.min(1, open[i])) << 8) | 255, ink.byteOffset + i * 8 + 6)
  const bytes = Buffer.from(relief.buffer)
  if (attributes._RELIEF == null) {
    bin = Buffer.concat([bin, Buffer.alloc(-bin.length & 3)])
    const view = doc.bufferViews.push({
      buffer: 0,
      byteLength: bytes.length,
      byteOffset: bin.length,
      target: 34962,
    })
    attributes._RELIEF =
      doc.accessors.push({
        bufferView: view - 1,
        componentType: 5120,
        count,
        type: 'VEC4',
        normalized: true,
      }) - 1
    bin = Buffer.concat([bin, bytes])
    doc.buffers[0].byteLength = bin.length
  } else bytes.copy(bin, doc.bufferViews[doc.accessors[attributes._RELIEF].bufferView].byteOffset)
  const json = chunk('JSON', Buffer.from(JSON.stringify(doc)), 32),
    body = chunk('BIN\0', bin)
  fs.writeFileSync(
    file,
    Buffer.concat([src.subarray(0, 8), u32(12 + json.length + body.length), json, body]),
  )
  const sorted = Float32Array.from(open).sort()
  console.log(
    id,
    count,
    'vertices, open',
    [0.05, 0.25, 0.5, 0.75].map((q) => sorted[(q * count) | 0].toFixed(2)).join(' '),
  )
}
