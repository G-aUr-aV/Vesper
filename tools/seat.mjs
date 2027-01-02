// Seat each fighter's trim on what it is sewn to.
//
// The sculptor lays piping, cords, straps and bands a little off the body, and
// at title-screen size the gap shows: a sleeve's edge that floats in the air, a
// necklace that stops halfway across the skin. This moves those points, and no
// others, until they touch. It adds nothing, so the detail levels still hold,
// and running it twice gives the same model as running it once.
//
//   node tools/seat.mjs && node tools/relief.mjs kaia tara zuri
import fs from 'node:fs'
import assert from 'node:assert/strict'

const { max, min, hypot, floor } = Math
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k)
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a) => {
  const l = hypot(...a) || 1
  return a.map((v) => v / l)
}
const middle = (list) => [0, 1, 2].map((k) => list.reduce((s, p) => s + p[k], 0) / list.length)

// The closest point of a triangle, as shares of its three corners.
function closest(p, a, b, c) {
  const ab = add(b, a, -1),
    ac = add(c, a, -1),
    ap = add(p, a, -1),
    bp = add(p, b, -1),
    cp = add(p, c, -1)
  const d1 = dot(ab, ap),
    d2 = dot(ac, ap),
    d3 = dot(ab, bp),
    d4 = dot(ac, bp),
    d5 = dot(ab, cp),
    d6 = dot(ac, cp)
  if (d1 <= 0 && d2 <= 0) return [1, 0, 0]
  if (d3 >= 0 && d4 <= d3) return [0, 1, 0]
  const vc = d1 * d4 - d3 * d2
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return [1 - d1 / (d1 - d3), d1 / (d1 - d3), 0]
  if (d6 >= 0 && d5 <= d6) return [0, 0, 1]
  const vb = d5 * d2 - d1 * d6
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return [1 - d2 / (d2 - d6), 0, d2 / (d2 - d6)]
  const va = d3 * d6 - d5 * d4
  if (va <= 0 && d4 >= d3 && d5 >= d6) {
    const w = (d4 - d3) / (d4 - d3 + d5 - d6)
    return [0, 1 - w, w]
  }
  const all = va + vb + vc
  return [va / all, vb / all, vc / all]
}

// A look-up of the surface close to a point: where it is, which way it faces
// and which corners hold it.
function surface(body, triangles) {
  const size = 0.03,
    cells = new Map()
  const cell = (p) => p.map((v) => floor(v / size))
  for (const t of triangles) {
    const at = t.map((v) => body[v])
    const low = cell([0, 1, 2].map((k) => min(...at.map((p) => p[k])) - size)),
      high = cell([0, 1, 2].map((k) => max(...at.map((p) => p[k])) + size))
    for (let x = low[0]; x <= high[0]; x++)
      for (let y = low[1]; y <= high[1]; y++)
        for (let z = low[2]; z <= high[2]; z++) {
          const key = `${x},${y},${z}`
          if (!cells.has(key)) cells.set(key, [])
          cells.get(key).push(t)
        }
  }
  const near = (p) => {
    let best
    for (const t of cells.get(cell(p).join()) ?? []) {
      const [a, b, c] = t.map((v) => body[v])
      const share = closest(p, a, b, c)
      const q = [0, 1, 2].map((k) => a[k] * share[0] + b[k] * share[1] + c[k] * share[2])
      const gap = hypot(...add(p, q, -1))
      if (best && gap >= best.gap) continue
      best = { gap, q, t, share, normal: unit(cross(add(b, a, -1), add(c, a, -1))) }
    }
    if (best) best.height = dot(add(p, best.q, -1), best.normal)
    return best
  }
  // How far out of the body a point has to go along a line. Her neck goes on
  // inside her shoulders, so the closest surface is not always the one that shows.
  const rise = (p, way, on) => {
    let out = -Infinity
    for (const t of new Set(
      [0, 0.015, 0.03].flatMap((k) => cells.get(cell(add(p, way, k)).join()) ?? []),
    )) {
      if (!on(t[0])) continue
      const [a, b, c] = t.map((v) => body[v])
      const ab = add(b, a, -1),
        ac = add(c, a, -1),
        h = cross(way, ac),
        det = dot(ab, h)
      if (Math.abs(det) < 1e-12) continue
      const s = add(p, a, -1),
        u = dot(s, h) / det,
        q = cross(s, ab),
        v = dot(way, q) / det
      if (u < 0 || v < 0 || u + v > 1) continue
      const far = dot(ac, q) / det
      if (far < 0.032) out = max(out, far)
    }
    return out
  }
  return { near, rise }
}

const work = {
  kaia({ cord, collar }) {
    // The two lines of piping along the sleeve of her jacket.
    cord(21225, 21359, 5, { sink: true })
    cord(21360, 21494, 5, { sink: true })
    // The silk that ties her hair was cut for a thicker ponytail.
    const knot = [0, 1.6834, -0.1226],
      along = [0, 0.566, -0.824]
    for (const [from, to, rim] of [
      [10691, 10738, 0],
      [10739, 10786, 0.0022],
      [10787, 10834, 0.0022],
    ])
      collar(from, to, knot, along, (t) => 0.0405 + 0.1 * (t + 0.018) + rim)
  },
  tara({ cord, band, cuff }) {
    for (const from of [12582, 12726, 12870])
      cord(from, from + 143, 6, { around: [0, -0.012], on: (v) => v < 11932 })
    // The cloth under the wraps ends at her wrist and has to stay under them.
    cuff(15787, 15804, 'RLowerArm', 0.84)
    cuff(20021, 20038, 'LLowerArm', 0.84)
    for (const from of [15805, 20039])
      for (let k = 0; k < 8; k++) band(from + k * 60, from + k * 60 + 59, 0.002, 0.645)
  },
  zuri({ cord, tuck }) {
    cord(14003, 14164, 6, { around: [0, -0.008], on: (v) => v < 13525 })
    for (const from of [13525, 13661]) tuck(from, 17, 8)
  },
}

const chosen = process.argv.slice(2)
for (const id of chosen.length ? chosen : Object.keys(work)) {
  const file = `public/art/${id}.glb`
  const src = fs.readFileSync(file)
  const length = src.readUInt32LE(12)
  const model = JSON.parse(src.subarray(20, 20 + length))
  const start = 28 + length
  const mesh = model.meshes[0],
    { attributes, indices } = mesh.primitives[0]
  const offset = (ix) => {
    const a = model.accessors[ix]
    return start + (model.bufferViews[a.bufferView].byteOffset ?? 0) + (a.byteOffset ?? 0)
  }
  const at = offset(attributes.POSITION),
    joints = offset(attributes.JOINTS_0),
    weights = offset(attributes.WEIGHTS_0)
  const points = Array.from({ length: model.accessors[attributes.POSITION].count }, (_, v) =>
    [0, 4, 8].map((o) => src.readFloatLE(at + v * 12 + o)),
  )
  const before = points.map((p) => [...p])
  const names = model.skins[0].joints.map((k) => model.nodes[k].name)
  const held = (v) =>
    [0, 1, 2, 3].map((k) => [src[joints + v * 4 + k], src.readUInt16LE(weights + v * 8 + k * 2) / 65535])
  const hair = (v) => held(v).some(([j, w]) => w > 0.3 && /Tail|Hair|Lock|Bun/.test(names[j]))

  // Her base body without the trim is what the trim has to sit on.
  const trim = new Set()
  const note = (from, to) => {
    for (let v = from; v <= to; v++) trim.add(v)
  }
  const list = new Proxy({}, { get: () => note })
  work[id]({
    ...Object.fromEntries(['cord', 'band', 'collar'].map((k) => [k, list[k]])),
    cuff: () => {},
    tuck: (from, rings, sides) => note(from, from + rings * sides - 1),
  })
  const order = Array.from({ length: model.accessors[indices].count }, (_, i) =>
    src.readUInt16LE(offset(indices) + i * 2),
  )
  const triangles = []
  for (let i = 0; i < order.length; i += 3) {
    const t = order.slice(i, i + 3)
    if (t.every((v) => v < mesh.extras.outfit.base && !trim.has(v) && !hair(v))) triangles.push(t)
  }
  const { near, rise } = surface(points, triangles)
  // Follow the cloth underneath when she moves, not only when she stands.
  const follow = (v, on) => {
    const sum = new Map()
    on.t.forEach((corner, i) => {
      for (const [j, w] of held(corner)) sum.set(j, (sum.get(j) ?? 0) + w * on.share[i])
    })
    const top = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4)
    while (top.length < 4) top.push([0, 0])
    const all = top.reduce((s, [, w]) => s + w, 0)
    let left = 65535
    top.forEach(([j, w], k) => {
      const share = k === 3 ? left : min(left, Math.round((w / all) * 65535))
      left -= share
      src[joints + v * 4 + k] = j
      src.writeUInt16LE(share, weights + v * 8 + k * 2)
    })
  }

  work[id]({
    // A cord is a row of rings. Raise each one that has sunk in, and with
    // `sink` bring down each one that hangs in the air, then ease the line.
    // One that hangs `around` her neck is lifted straight out from there.
    cord(from, to, sides, { sink = false, around, on: bare }) {
      const count = (to - from + 1) / sides
      assert(Number.isInteger(count))
      const rings = Array.from({ length: count }, (_, r) =>
        middle(points.slice(from + r * sides, from + (r + 1) * sides)),
      )
      const thick = hypot(...add(points[from + sides], rings[1], -1)),
        rest = thick * 0.45
      const goal = rings.map((c) => [...c])
      const seat = () =>
        goal.forEach((c, r) => {
          if (around) {
            // Up over the slope of her shoulders, forward over her chest.
            const side = c[0] - around[0]
            const way = unit([side, 2.5 * Math.abs(side), c[2] - around[1]])
            const lift = rest + rise(c, way, bare)
            if (lift > 0 && lift < 0.03) goal[r] = add(c, way, lift)
            return
          }
          const on = near(c)
          if (!on || on.gap > 0.02) return
          const lift = rest - on.height
          if (lift > 0 || sink) goal[r] = add(c, on.normal, lift)
        })
      for (let pass = 0; pass < 3; pass++) {
        seat()
        const old = goal.map((c) => [...c])
        for (let r = 1; r < count - 1; r++)
          goal[r] = old[r].map((v, k) => 0.5 * v + 0.25 * (old[r - 1][k] + old[r + 1][k]))
      }
      if (around) seat()
      // What the easing pulled under comes up again.
      goal.forEach((c, r) => {
        const on = near(c)
        if (!around && on && on.gap < 0.02 && on.height < rest * 0.4)
          goal[r] = add(c, on.normal, rest * 0.4 - on.height)
      })
      for (let r = 0; r < count; r++) {
        const on = near(goal[r])
        for (let v = from + r * sides; v < from + (r + 1) * sides; v++) {
          points[v] = add(points[v], add(goal[r], rings[r], -1))
          if (on && (sink || on.height < thick)) follow(v, on)
        }
      }
    },
    // The last ring of a sleeve, drawn in and held by one bone.
    cuff(from, to, bone, share) {
      const mid = middle(points.slice(from, to + 1)),
        j = names.indexOf(bone)
      for (let v = from; v <= to; v++) {
        points[v] = points[v].map((x, k) => (k ? mid[k] + (x - mid[k]) * share : x))
        for (let k = 0; k < 4; k++) {
          src[joints + v * 4 + k] = k ? 0 : j
          src.writeUInt16LE(k ? 0 : 65535, weights + v * 8 + k * 2)
        }
      }
    },
    // A band goes round an arm. No part of it may be under the cloth, in any
    // pose, so as far as the cloth goes it bends where the cloth bends.
    band(from, to, lift, end) {
      for (let v = from; v <= to; v++) {
        const on = near(points[v])
        if (!on) continue
        if (on.height < lift) points[v] = add(points[v], on.normal, lift - on.height)
        if (Math.abs(points[v][0]) < end) follow(v, on)
      }
    },
    // A ring pulled in around a line until it is as wide as it should be.
    collar(from, to, knot, along, radius) {
      const line = unit(along)
      const wide = []
      for (let v = from; v <= to; v++) {
        const d = add(points[v], knot, -1)
        wide.push(hypot(...add(d, line, -dot(d, line))))
      }
      const mean = wide.reduce((a, b) => a + b) / wide.length
      for (let v = from; v <= to; v++) {
        const d = add(points[v], knot, -1),
          t = dot(d, line),
          out = add(d, line, -t)
        const r = radius(t) * (1 + (wide[v - from] - mean) / mean)
        points[v] = add(add(knot, line, t), unit(out), r)
      }
    },
    // Both ends of a strap go under the edge that they are sewn to.
    tuck(from, rings, sides) {
      for (const [r, deep] of [
        [0, 0.012],
        [1, 0.004],
        [rings - 1, 0.012],
        [rings - 2, 0.004],
      ])
        for (let v = from + r * sides; v < from + (r + 1) * sides; v++) {
          const on = near(points[v])
          if (on && on.gap < 0.03 && on.height > -deep)
            points[v] = add(points[v], on.normal, -deep - on.height)
        }
    },
  })

  let far = 0,
    moved = 0
  points.forEach((p, v) => {
    const d = hypot(...add(p, before[v], -1))
    if (d > 1e-6) moved++
    far = max(far, d)
    p.forEach((x, k) => src.writeFloatLE(x, at + v * 12 + k * 4))
  })
  const accessor = model.accessors[attributes.POSITION]
  for (const [key, pick] of [
    ['min', min],
    ['max', max],
  ])
    points.forEach((p, v) => {
      if (!v) assert(accessor[key].length === 3)
      p.forEach((x, k) => assert(pick(Math.fround(x), accessor[key][k]) === accessor[key][k], `${id} grew`))
    })
  fs.writeFileSync(file, src)
  console.log(`${id}: ${moved} points moved, the farthest by ${(far * 1000).toFixed(1)} mm`)
}
