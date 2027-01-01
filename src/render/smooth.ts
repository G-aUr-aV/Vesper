import * as T from 'three/webgpu'

// A close-up on a sharp screen shows the corners in a sleeve that was modelled
// for the distance of a fight. Where the cloth really is round, add the points
// the modeller left out. They follow from the ones that are there, so a rounder
// fighter costs nothing to download.

// Two faces that meet at more than this are an edge someone meant.
const crease = Math.cos((52 * Math.PI) / 180)
type Numbers = Uint8Array | Int8Array | Uint16Array | Int16Array | Uint32Array | Float32Array

/**
 * Splits every edge of `index` that is further than `limit` metres from the
 * curve it stands for, and adds the new points to `geo`. Returns the new index
 * and, for each new point, the old one it takes after.
 */
export function smooth(geo: T.BufferGeometry, index: T.BufferAttribute, limit = 0.0009) {
  const { position, relief, skinIndex, skinWeight } = geo.attributes
  const corners = index.array,
    points = position.count,
    at = position.array as Float32Array
  // The paint is cut into pieces, and the points along a cut stand there twice.
  const same = new Uint32Array(points)
  const bits = new Uint32Array(at.buffer, at.byteOffset, points * 3)
  const table = new Uint32Array(1 << 17)
  for (let v = 0; v < points; v++) {
    const [x, y, z] = [bits[v * 3], bits[v * 3 + 1], bits[v * 3 + 2]]
    let slot = Math.imul(Math.imul(Math.imul(x, 73856093) ^ y, 19349663) ^ z, 83492791) >>> 15
    for (; table[slot]; slot = (slot + 1) & 131071) {
      const first = table[slot] - 1
      if (bits[first * 3] === x && bits[first * 3 + 1] === y && bits[first * 3 + 2] === z) break
    }
    if (!table[slot]) table[slot] = v + 1
    same[v] = table[slot] - 1
  }
  const faces = corners.length / 3
  const across = new Float32Array(faces * 3),
    area = new Float32Array(faces)
  const fans = new Uint32Array(points + 1)
  for (let f = 0; f < faces; f++) {
    const a = corners[f * 3] * 3,
      b = corners[f * 3 + 1] * 3,
      c = corners[f * 3 + 2] * 3
    const ux = at[b] - at[a],
      uy = at[b + 1] - at[a + 1],
      uz = at[b + 2] - at[a + 2],
      vx = at[c] - at[a],
      vy = at[c + 1] - at[a + 1],
      vz = at[c + 2] - at[a + 2]
    const x = uy * vz - uz * vy,
      y = uz * vx - ux * vz,
      z = ux * vy - uy * vx
    const size = Math.hypot(x, y, z)
    area[f] = size
    if (size > 0) across.set([x / size, y / size, z / size], f * 3)
    for (let k = 0; k < 3; k++) fans[same[corners[f * 3 + k]] + 1]++
  }
  for (let v = 0; v < points; v++) fans[v + 1] += fans[v]
  const fan = new Uint32Array(corners.length),
    filled = fans.slice()
  for (let i = 0; i < corners.length; i++) fan[filled[same[corners[i]]]++] = (i / 3) | 0
  // Which way the surface faces at one corner of one face, going by the faces
  // around that point that turn smoothly into it.
  const facing = (f: number, v: number, out: number[]) => {
    const x = across[f * 3],
      y = across[f * 3 + 1],
      z = across[f * 3 + 2]
    out[0] = out[1] = out[2] = 0
    for (let i = fans[v]; i < fans[v + 1]; i++) {
      const o = fan[i] * 3
      if (x * across[o] + y * across[o + 1] + z * across[o + 2] < crease) continue
      const share = area[fan[i]]
      out[0] += across[o] * share
      out[1] += across[o + 1] * share
      out[2] += across[o + 2] * share
    }
    const size = Math.hypot(out[0], out[1], out[2]) || 1
    out[0] /= size
    out[1] /= size
    out[2] /= size
  }
  // How far the middle of each edge should stand off the straight line. Both
  // sides of a cut look it up by the same two places, so nothing tears open.
  const lifts = new Map<number, number[]>()
  const n = [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ]
  const edge = (a: number, b: number) => (a < b ? a * points + b : b * points + a)
  for (let f = 0; f < faces; f++) {
    const v = [0, 1, 2].map((k) => corners[f * 3 + k])
    // The head was drawn finely to begin with, and her eyes must not move.
    if (!area[f] || v.some((i) => relief.getW(i) > 0.5)) continue
    for (let k = 0; k < 3; k++) facing(f, same[v[k]], n[k])
    for (let k = 0; k < 3; k++) {
      const a = v[k],
        b = v[(k + 1) % 3],
        m = n[k],
        o = n[(k + 1) % 3]
      const x = at[b * 3] - at[a * 3],
        y = at[b * 3 + 1] - at[a * 3 + 1],
        z = at[b * 3 + 2] - at[a * 3 + 2]
      const from = (x * m[0] + y * m[1] + z * m[2]) / 8,
        to = -(x * o[0] + y * o[1] + z * o[2]) / 8
      const lift = [0, 1, 2].map((i) => -(from * m[i] + to * o[i]))
      const high = Math.hypot(lift[0], lift[1], lift[2])
      // A sheet that folds back on itself has no one curve to follow.
      if (high < limit || high > Math.hypot(x, y, z) * 0.16) continue
      const key = edge(same[a], same[b]),
        other = lifts.get(key)
      if (!other || Math.hypot(other[0], other[1], other[2]) < high) lifts.set(key, lift)
    }
  }
  const added: number[] = [] // pairs of points
  const middles = new Map<number, number>()
  const middle = (a: number, b: number) => {
    if (!lifts.has(edge(same[a], same[b]))) return -1
    const key = edge(a, b)
    let v = middles.get(key)
    if (v === undefined) {
      middles.set(key, (v = points + added.length / 2))
      added.push(Math.min(a, b), Math.max(a, b))
    }
    return v
  }
  const list: number[] = []
  for (let f = 0; f < faces; f++) {
    const [a, b, c] = [0, 1, 2].map((k) => corners[f * 3 + k])
    const cut = [middle(a, b), middle(b, c), middle(c, a)]
    const count = cut.filter((v) => v >= 0).length
    if (count === 0) list.push(a, b, c)
    else if (count === 3) {
      const [d, e, g] = cut
      list.push(a, d, g, d, b, e, g, e, c, d, e, g)
    } else {
      // Turn the face until the whole edge, or the cut one, comes first.
      const turn = count === 1 ? cut.findIndex((v) => v >= 0) : (cut.findIndex((v) => v < 0) + 1) % 3
      const p = [a, b, c]
      const [x, y, z] = [p[turn], p[(turn + 1) % 3], p[(turn + 2) % 3]]
      const d = cut[turn],
        e = cut[(turn + 1) % 3]
      if (count === 1) list.push(x, d, z, d, y, z)
      else list.push(d, y, e, x, d, e, x, e, z)
    }
  }
  const more = added.length / 2
  const grow = (
    attribute: T.BufferAttribute,
    fill: (out: Numbers, v: number, a: number, b: number) => void,
  ) => {
    const from = attribute.array as Numbers
    const array = new (from.constructor as new (n: number) => Numbers)((points + more) * attribute.itemSize)
    array.set(from)
    for (let i = 0; i < more; i++) fill(array, points + i, added[i * 2], added[i * 2 + 1])
    const grown = new T.BufferAttribute(array, attribute.itemSize, attribute.normalized)
    grown.gpuType = attribute.gpuType
    return grown
  }
  const joints = skinIndex.array,
    weights = skinWeight.array
  // The four bones that matter most halfway between two points.
  const bound = Array.from({ length: more }, (_, i) => {
    const sum = new Map<number, number>()
    for (const v of [added[i * 2], added[i * 2 + 1]])
      for (let j = v * 4; j < v * 4 + 4; j++)
        if (weights[j]) sum.set(joints[j], (sum.get(joints[j]) ?? 0) + weights[j])
    const most = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4)
    const all = most.reduce((total, [, share]) => total + share, 0)
    return most.map(([bone, share]) => [bone, share / all])
  })
  const full = (() => {
    let total = 0
    for (let j = 0; j < 4; j++) total += weights[j]
    return total
  })()
  for (const [name, old] of Object.entries(geo.attributes)) {
    const attribute = old as T.BufferAttribute
    const size = attribute.itemSize
    geo.setAttribute(
      name,
      grow(attribute, (out, v, a, b) => {
        if (name === 'skinIndex' || name === 'skinWeight') {
          let left = full
          bound[v - points].forEach(([bone, share], j) => {
            const weight =
              out instanceof Float32Array || full <= 1 ? share * full : Math.round(share * full)
            out[v * 4 + j] = name === 'skinIndex' ? bone : Math.min(weight, left)
            left -= weight
          })
          return
        }
        const lift = name === 'position' ? lifts.get(edge(same[a], same[b]))! : null
        for (let j = 0; j < size; j++) {
          const mean = (out[a * size + j] + out[b * size + j]) / 2
          out[v * size + j] = lift ? mean + lift[j] : out instanceof Float32Array ? mean : Math.round(mean)
        }
      }),
    )
  }
  return {
    index: new T.BufferAttribute(points + more > 65535 ? new Uint32Array(list) : new Uint16Array(list), 1),
    // What each new point was made from, for anything that goes by its number.
    after: Uint16Array.from({ length: more }, (_, i) => added[i * 2]),
  }
}
