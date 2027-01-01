// Give each fighter's ceremony outfit a crown and shoulders of her own.
//
// The sculptor in tools/regalia.py hands the same plumes and the same round
// pads to everybody it dresses. This replaces them in the finished models: a
// crescent for Elara, a hare's ears for Rumi, a gazelle's horns for Zuri, an
// iris and two long pins for Veyra, and a sunburst for Tara. Running it again
// starts over from the same place, so the result is always the same.
//
//   node tools/headdress.mjs && node tools/detail.mjs elara rumi zuri veyra tara
//   node tools/relief.mjs elara rumi zuri veyra tara
import fs from 'node:fs'
import assert from 'node:assert/strict'

const u32 = (n) => {
  const b = Buffer.alloc(4)
  b.writeUInt32LE(n)
  return b
}
const chunk = (type, src, fill = 0) => {
  const pad = Buffer.alloc(-src.length & 3, fill)
  return Buffer.concat([u32(src.length + pad.length), Buffer.from(type), src, pad])
}
const { PI, sin, cos, abs, hypot, max, min } = Math
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k)
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a) => {
  const l = hypot(...a) || 1
  return a.map((v) => v / l)
}
const hex = (c) => [0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) / 255)
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t)

// The points between are laid along a smooth curve through the ones given.
function curve(points, count) {
  const at = (i) => points[max(0, min(points.length - 1, i))]
  return Array.from({ length: count }, (_, n) => {
    const x = (n / (count - 1)) * (points.length - 1),
      i = min(points.length - 2, Math.floor(x)),
      t = x - i
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    return b.map(
      (_, k) =>
        0.5 *
        (2 * b[k] +
          (c[k] - a[k]) * t +
          (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t +
          (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t),
    )
  })
}
const along = (list, t) => {
  const x = t * (list.length - 1),
    i = min(list.length - 2, Math.floor(x))
  return list[i] + (list[i + 1] - list[i]) * (x - i)
}

class Jeweler {
  position = []
  color = []
  faces = []
  // Every piece is closed, so which way round it was wound can be worked out.
  push(points, faces, paint) {
    let volume = 0
    for (const [a, b, c] of faces) volume += dot(points[a], cross(points[b], points[c]))
    const from = this.position.length,
      turned = faces.map(([a, b, c]) => (volume < 0 ? [a, c, b] : [a, b, c]))
    const normal = points.map(() => [0, 0, 0])
    for (const f of turned) {
      const n = cross(add(points[f[1]], points[f[0]], -1), add(points[f[2]], points[f[0]], -1))
      for (const i of f) normal[i] = add(normal[i], n)
    }
    points.forEach((p, i) => {
      // Painted light, from above and a little in front, like the rest of her.
      const n = unit(normal[i]),
        lit = dot(n, [0.16, 0.8, 0.58])
      const c = paint(i, p)
      const shade = 0.66 + 0.38 * max(0, lit) - 0.16 * max(0, -lit)
      const shine = max(0, lit - 0.72) * 1.5
      this.position.push(p)
      this.color.push(c.map((v) => min(1, v * shade + shine * (0.35 + 0.65 * v))))
    })
    for (const f of turned) this.faces.push(f.map((i) => i + from))
  }
  /** A tapering rod. `flat` squeezes it into a blade that faces `up`. */
  rod(points, radii, paint, { sides = 8, flat = 1, up = [0, 0, 1], count = points.length } = {}) {
    const line = curve(points, count)
    const ring = [],
      faces = []
    line.forEach((p, i) => {
      const t = i / (count - 1),
        way = unit(add(line[min(count - 1, i + 1)], line[max(0, i - 1)], -1))
      const face = unit(add(up, way, -dot(up, way))),
        wide = cross(way, face),
        r = along(radii, t)
      for (let j = 0; j < sides; j++) {
        const a = (j / sides) * 2 * PI
        ring.push(add(add(p, wide, r * cos(a)), face, r * flat * sin(a)))
      }
      for (let j = 0; i && j < sides; j++) {
        const a = (i - 1) * sides + j,
          b = (i - 1) * sides + ((j + 1) % sides)
        faces.push([a, b, a + sides], [b, b + sides, a + sides])
      }
    })
    for (let j = 1; j < sides - 1; j++) {
      const end = (count - 1) * sides
      faces.push([0, j + 1, j], [end, end + j, end + j + 1])
    }
    this.push(ring, faces, (i) => paint(Math.floor(i / sides) / (count - 1), (i % sides) / sides))
  }
  orb([x, y, z], [rx, ry, rz], paint, sides = 9) {
    const rows = 6,
      points = [],
      faces = []
    for (let i = 0; i < rows; i++)
      for (let j = 0; j < sides; j++) {
        const t = -PI / 2 + (PI * i) / (rows - 1),
          a = (j / sides) * 2 * PI
        points.push([x + rx * cos(t) * sin(a), y + ry * sin(t), z + rz * cos(t) * cos(a)])
        if (!i) continue
        const p = (i - 1) * sides + j,
          q = (i - 1) * sides + ((j + 1) % sides)
        faces.push([p, q, p + sides], [q, q + sides, p + sides])
      }
    this.push(points, faces, () => paint)
  }
  /** A cut plate: an outline, raised to a ridge along the middle. */
  plate(outline, [origin, u, v, n], thick, paint) {
    const points = [],
      faces = [],
      count = outline.length
    const put = ([x, y], h) => points.push(add(add(add(origin, u, x), v, y), n, h))
    for (const h of [-thick, thick]) for (const p of outline) put(p, h * 0.35)
    const middle = [0, 1].map((k) => outline.reduce((s, p) => s + p[k], 0) / count)
    put(middle, -thick)
    put(middle, thick)
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count
      faces.push([i, j, i + count], [j, j + count, i + count])
      faces.push([j, i, 2 * count], [i + count, j + count, 2 * count + 1])
    }
    this.push(points, faces, (i) => paint(i >= 2 * count))
  }
}

const sides = [-1, 1]
const crowns = {
  // The moon she is named for stands behind her head.
  elara(j) {
    const pale = hex('d9f1ff'),
      ice = hex('7fd0ff'),
      deep = hex('2546ae')
    // It leans, so that it is never taken for a pair of horns.
    const lean = 0.62,
      at = [0.012, 1.706, -0.088]
    const moon = (r, reach, off, z) =>
      Array.from({ length: 11 }, (_, i) => {
        const a = (-1 + i / 5) * reach
        const [x, y] = [r * sin(a), off - r * cos(a)]
        return add(at, [x * cos(lean) - y * sin(lean), x * sin(lean) + y * cos(lean), z])
      })
    j.rod(
      moon(0.17, 2.5, 0, 0),
      [0.0008, 0.0085, 0.0185, 0.0285, 0.0355, 0.038, 0.0355, 0.0285, 0.0185, 0.0085, 0.0008],
      (t, a) => mix(ice, pale, a > 0.5 ? 0.25 : 0.45 + 0.55 * abs(2 * t - 1)),
      { count: 37, flat: 0.2 },
    )
    j.rod(moon(0.206, 1.7, 0, 0), [0.0008, 0.0035, 0.0045, 0.0045, 0.0045, 0.0035, 0.0008], () => deep, {
      count: 25,
      sides: 5,
    })
    for (const d of sides) {
      j.orb([d * 0.112, 1.607, 0.018], [0.01, 0.015, 0.015], deep)
      j.rod(
        [
          [d * 0.119, 1.594, 0.019],
          [d * 0.123, 1.558, 0.02],
          [d * 0.124, 1.502, 0.018],
        ],
        [0.002, 0.0105, 0.001],
        (t) => mix(pale, ice, t),
        { count: 7, sides: 6, flat: 0.7 },
      )
    }
  },
  // A hare's ears in champion's gold, one of them folded from an old fight.
  rumi(j) {
    const gold = hex('ffcd79'),
      rose = hex('ff5f92'),
      dark = hex('33142c'),
      cream = hex('fff2df')
    const ears = {
      '-1': [
        [-0.046, 1.7, -0.006],
        [-0.064, 1.782, -0.012],
        [-0.083, 1.868, -0.021],
        [-0.093, 1.958, -0.034],
      ],
      1: [
        [0.046, 1.7, -0.006],
        [0.066, 1.786, -0.01],
        [0.094, 1.866, -0.012],
        [0.143, 1.882, 0.006],
        [0.187, 1.823, 0.026],
      ],
    }
    for (const d of sides) {
      const line = ears[d]
      j.rod(line, [0.013, 0.03, 0.035, 0.027, 0.002], () => gold, { count: 15, sides: 10, flat: 0.34 })
      const inner = line.map((p) => add(p, [0, 0.006, 0.0085]))
      j.rod(inner, [0.004, 0.018, 0.022, 0.015, 0.001], (t) => mix(rose, cream, 0.25 * t), {
        count: 13,
        sides: 6,
        flat: 0.3,
      })
      j.orb([d * 0.046, 1.699, -0.004], [0.02, 0.013, 0.02], dark)
    }
    // The band they grow from sits in front of both buns.
    j.rod(
      [
        [-0.101, 1.612, 0.026],
        [-0.079, 1.673, 0.026],
        [0, 1.711, 0.024],
        [0.079, 1.673, 0.026],
        [0.101, 1.612, 0.026],
      ],
      [0.006, 0.0095, 0.011, 0.0095, 0.006],
      (t, a) => (a < 0.5 ? rose : dark),
      { count: 17, sides: 6, flat: 0.7 },
    )
  },
  // Horns like a gazelle's: out, back, and in again at the tips.
  zuri(j) {
    const horn = hex('3a2413'),
      ring = hex('ffbe34'),
      leaf = hex('0f9a7c'),
      lime = hex('d5fc29')
    for (const d of sides) {
      const line = [
        [d * 0.071, 1.655, 0.052],
        [d * 0.124, 1.724, 0.036],
        [d * 0.166, 1.81, 0.002],
        [d * 0.168, 1.9, -0.034],
        [d * 0.139, 1.985, -0.042],
      ]
      j.rod(
        line,
        [0.0175, 0.0165, 0.0135, 0.0085, 0.0012],
        (t) => (t > 0.72 ? mix(ring, lime, (t - 0.72) * 2) : mix(horn, hex('8a5527'), t)),
        { count: 21, sides: 8 },
      )
      const smooth = curve(line, 41)
      for (const [n, r] of [
        [3, 0.0206],
        [8, 0.0198],
        [13, 0.0186],
        [18, 0.017],
        [23, 0.0151],
      ]) {
        const way = unit(add(smooth[n + 1], smooth[n - 1], -1))
        j.rod([add(smooth[n], way, -0.004), add(smooth[n], way, 0.004)], [r, r], () => ring, {
          up: [0, 0.2, 1],
        })
      }
      // Two leaves dress the root.
      for (const k of [0, 1])
        j.rod(
          [
            [d * 0.084, 1.645 - k * 0.014, 0.048],
            [d * (0.121 + k * 0.004), 1.645 - k * 0.036, 0.03 - k * 0.012],
            [d * (0.163 + k * 0.001), 1.668 - k * 0.07, -0.004 - k * 0.02],
          ],
          [0.004, 0.0155, 0.001],
          (t) => mix(leaf, lime, t * (k ? 0.3 : 0.8)),
          { count: 7, sides: 6, flat: 0.28, up: [d * 0.4, 0.6, 0.7] },
        )
    }
  },
  // A black iris over one ear and two long pins through the back of her hair.
  veyra(j) {
    const night = hex('3b1d78'),
      violet = hex('8a3fe0'),
      pale = hex('eac6ff'),
      gold = hex('ffcf9b')
    for (const d of sides) {
      const way = unit([d * 0.9, 0.48, 0])
      const back = [0, 1.648, -0.118 - 0.008 * d]
      j.rod(
        [-0.19, -0.05, 0.1, 0.215].map((k) => add(back, way, k)),
        [0.0015, 0.0045, 0.0052, 0.0052],
        (t) => mix(hex('b98bdc'), gold, t),
        { count: 9, sides: 6 },
      )
      const end = add(back, way, 0.222)
      j.plate(
        Array.from({ length: 8 }, (_, i) => {
          const a = (i * PI) / 4,
            r = i % 2 ? 0.0105 : 0.026
          return [r * sin(a), r * cos(a)]
        }),
        [end, [1, 0, 0], [0, 1, 0], [0, 0, 1]],
        0.007,
        (ridge) => (ridge ? pale : gold),
      )
      // A string of beads falls from each.
      for (const k of [1, 2, 3])
        j.orb(
          add(end, [d * 0.003 * k, -0.019 - 0.021 * k, 0]),
          [0.0056 + (k === 3) * 0.002, 0.0066 + (k === 3) * 0.007, 0.0056],
          k === 3 ? violet : gold,
          6,
        )
    }
    // Three petals stand and three fall. The bloom is on the side that shows.
    const at = [-0.122, 1.645, 0.02]
    const petal = (out, up, fore, wide, paint) =>
      j.rod(
        [
          at,
          add(at, [-out * 0.7, up * 0.5, fore * 0.5]),
          add(at, [-out * 1.06, up * 0.86, fore * 0.84]),
          add(at, [-out, up, fore]),
        ],
        [0.007, wide, wide * 0.86, 0.0015],
        paint,
        { count: 10, sides: 8, flat: 0.16, up: [-0.72, 0.1, 0.68] },
      )
    for (const [o, u, f] of [
      [0.02, 0.135, 0.004],
      [0.034, 0.108, 0.082],
      [0.03, 0.096, -0.072],
    ])
      petal(o, u, f, 0.033, (t) => mix(night, violet, t * t))
    for (const [o, u, f] of [
      [0.072, -0.066, 0.012],
      [0.06, -0.03, 0.086],
      [0.058, -0.02, -0.07],
    ])
      petal(o, u, f, 0.034, (t, a) => (a > 0.1 && a < 0.4 && t < 0.45 ? gold : mix(violet, night, t)))
    j.orb(add(at, [-0.011, 0.004, 0.004]), [0.011, 0.014, 0.014], gold)
  },
  // The sun rises behind a temple dancer.
  tara(j) {
    const gold = hex('ffbd49'),
      fire = hex('f0481c'),
      light = hex('fff3ad')
    const at = [0, 1.642, -0.108]
    const round = (r, a, z = 0) => add(at, [r * sin(a), r * cos(a), z])
    const circle = (r, n) => Array.from({ length: n + 1 }, (_, i) => round(r, (i / n) * 2 * PI))
    j.rod(circle(0.141, 24), Array(2).fill(0.0085), () => gold, { count: 33, sides: 6 })
    j.rod(circle(0.123, 24), Array(2).fill(0.0045), () => fire, { count: 29, sides: 5 })
    for (let i = -6; i <= 6; i++) {
      const a = i * 0.345,
        long = (i % 2 ? 0.047 : 0.078) * (1 - 0.035 * abs(i))
      j.rod(
        [round(0.146, a), round(0.146 + long * 0.42, a), round(0.146 + long, a)],
        [0.0075, i % 2 ? 0.0115 : 0.0155, 0.001],
        (t) => (i % 2 ? mix(fire, gold, t) : mix(gold, light, t)),
        { count: 7, sides: 6, flat: 0.36 },
      )
    }
    for (let i = -3; i <= 3; i++)
      j.orb(round(0.141, i * 0.69, 0.009), [0.0085, 0.0085, 0.006], i ? light : fire, 7)
  },
}

// Each pad is an ellipsoid of nine rows by sixteen. What it becomes is a matter
// of where those points go. `out` runs from her neck to the point of her arm.
const pads = {
  // Two long leaves, one over the other, that fan out with the arm.
  zuri(d, k, [out, up, fore]) {
    const t = (out + 1) / 2,
      wide = 0.098 * sin(PI * min(1, 0.16 + 0.84 * t) ** 1.25) + 0.004
    const turn = k ? -0.42 : 0.3,
      x = 0.086 + (0.235 - 0.022 * k) * t,
      z = fore * wide
    return [
      d * (0.1 + (x - 0.1) * cos(turn) - z * sin(turn)),
      1.406 - 0.012 * k + 0.017 * up + 0.026 * sin(PI * t) - 0.062 * t * t - 0.011 * abs(fore) * t,
      -0.006 + (x - 0.1) * sin(turn) + z * cos(turn),
    ]
  },
  // Black glass: two blades that sweep up to a point.
  veyra(d, k, [out, up, fore]) {
    const t = (out + 1) / 2,
      rise = (k ? 0.052 : 0.118) * t ** 2.3
    return [
      d * (0.096 + (k ? 0.2 : 0.178) * t),
      1.385 - 0.03 * k + rise + up * 0.036 * (1 - 0.85 * t ** 1.5),
      -0.006 + fore * (0.118 - 0.02 * k) * (1 - t ** 2.1) ** 0.8 * (0.72 + 0.28 * t),
    ]
  },
  // An open lotus on each shoulder. The petals of one row lie between the other's.
  tara(d, k, [out, up, fore]) {
    const a = Math.atan2(out, fore),
      r = hypot(out, fore),
      tip = (0.5 + 0.5 * cos(4 * (a + (k ? PI / 4 : 0)))) ** 1.4,
      size = (k ? 0.118 : 0.097) * r * (0.79 + 0.42 * tip)
    return [
      d * (0.187 + 0.012 * k + size * sin(a) * 0.94),
      1.392 - 0.024 * k + 0.034 * up + 0.021 * tip * r ** 3 - 0.3 * size * max(0, sin(a)),
      -0.007 + size * cos(a) * 1.16,
    ]
  },
}

const chosen = process.argv.slice(2)
for (const id of chosen.length ? chosen : Object.keys(crowns)) {
  const file = `public/art/${id}.glb`
  const src = fs.readFileSync(file)
  const length = src.readUInt32LE(12)
  const model = JSON.parse(src.subarray(20, 20 + length))
  const bin = src.subarray(28 + length)
  const mesh = model.meshes[0],
    { attributes, indices } = mesh.primitives[0],
    { outfit } = mesh.extras
  const keep = outfit.coat
  const view = (ix) => model.bufferViews[model.accessors[ix].bufferView]
  const read = (ix) => Buffer.from(bin.subarray(view(ix).byteOffset).subarray(0, view(ix).byteLength))
  const names = model.skins[0].joints.map((n) => model.nodes[n].name),
    head = names.indexOf('Head')

  const position = read(attributes.POSITION),
    color = read(attributes.COLOR_0)
  const move = (v, p) => p.forEach((n, i) => position.writeFloatLE(n, v * 12 + i * 4))
  if (pads[id]) {
    // Two sides of the coat, and in each the cape, then two pads, then the badge.
    const side = (keep - outfit.base) / 2
    assert.equal(side, 1466)
    for (const d of sides)
      for (const k of [0, 1]) {
        const from = outfit.base + (d > 0 ? side : 0) + 972 + k * 144
        for (let i = 0; i < 9; i++)
          for (let j = 0; j < 16; j++) {
            const t = -1.57 + (3.14 * i) / 8,
              a = (j / 16) * 2 * PI
            move(from + i * 16 + j, pads[id](d, k, [d * cos(t) * sin(a), sin(t), cos(t) * cos(a)]))
          }
      }
  }
  if (id === 'elara') {
    // Her capelet ends in icicles. Kaia's, cut from the same pattern, is plain.
    for (const d of sides)
      for (const k of [0, 1]) {
        const from = outfit.base + 452 + (d > 0 ? 828 : 0) + k * 195
        const place = (u, a) => {
          const beat = ((a + 1.34) / 3.24) * 3.5 + 0.5 * k,
            tip = (1 - abs(2 * (beat % 1) - 1)) ** 1.3
          const fall = u ** 2 * tip,
            radius = 0.139 + 0.108 * u + 0.009 * k + 0.034 * fall
          return [
            d * (radius * cos(a) + 0.019),
            1.413 + 0.019 * k - u * (0.114 - 0.029 * k) - 0.044 * sin(a) ** 2 - 0.066 * fall,
            (0.134 + 0.041 * u + 0.03 * fall) * sin(a) - 0.002,
          ]
        }
        const turn = (j) => -1.34 + (3.24 * j) / 14
        for (let i = 0; i < 8; i++)
          for (let j = 0; j < 15; j++) move(from + i * 15 + j, place(i / 7, turn(j)))
        for (let j = 0; j < 15; j++) {
          // The piping follows the new hem.
          const p = place(1, turn(j)),
            way = unit(add(place(1, turn(min(14, j + 1))), place(1, turn(max(0, j - 1))), -1)),
            high = unit(add([0, 1, 0], way, -way[1])),
            wide = cross(way, high)
          for (let n = 0; n < 5; n++) {
            const a = (n / 5) * 2 * PI
            move(from + 120 + j * 5 + n, add(add(p, high, 0.0045 * cos(a)), wide, 0.0045 * sin(a)))
          }
        }
      }
  }

  const j = new Jeweler()
  crowns[id](j)
  const fresh = j.position.length,
    count = keep + fresh
  assert.ok(count < 65536)
  const points = Buffer.alloc(fresh * 12),
    ink = Buffer.alloc(fresh * 8),
    uv = Buffer.alloc(fresh * 4),
    joint = Buffer.alloc(fresh * 4),
    weight = Buffer.alloc(fresh * 8)
  // Plain white on the sheet, where everything that carries its own color looks.
  const white = read(attributes.TEXCOORD_0).subarray(keep * 4 - 4, keep * 4)
  j.position.forEach((p, v) => {
    p.forEach((n, i) => points.writeFloatLE(n, v * 12 + i * 4))
    j.color[v].forEach((c, i) => ink.writeUInt16LE(Math.round(65535 * c ** 2.2), v * 8 + i * 2))
    ink.writeUInt16LE(65535, v * 8 + 6)
    white.copy(uv, v * 4)
    joint[v * 4] = head
    weight.writeUInt16LE(65535, v * 8)
  })
  const whole = read(indices),
    faces = []
  for (let i = 0; i < whole.length; i += 6) {
    const f = [0, 2, 4].map((o) => whole.readUInt16LE(i + o))
    if (max(...f) < keep) faces.push(...f)
  }
  for (const f of j.faces) faces.push(...f.map((v) => v + keep))

  const streams = new Map([
    [attributes.POSITION, Buffer.concat([position.subarray(0, keep * 12), points])],
    [attributes.COLOR_0, Buffer.concat([color.subarray(0, keep * 8), ink])],
    [attributes.TEXCOORD_0, Buffer.concat([read(attributes.TEXCOORD_0).subarray(0, keep * 4), uv])],
    [attributes.JOINTS_0, Buffer.concat([read(attributes.JOINTS_0).subarray(0, keep * 4), joint])],
    [attributes.WEIGHTS_0, Buffer.concat([read(attributes.WEIGHTS_0).subarray(0, keep * 8), weight])],
    [
      attributes._RELIEF,
      Buffer.concat([read(attributes._RELIEF).subarray(0, keep * 4), Buffer.alloc(fresh * 4)]),
    ],
    [indices, Buffer.from(Uint16Array.from(faces).buffer)],
  ])
  const fields = Array.from({ length: count }, (_, v) =>
    [0, 4, 8].map((o) => streams.get(attributes.POSITION).readFloatLE(v * 12 + o)),
  )
  Object.assign(model.accessors[attributes.POSITION], {
    min: [0, 1, 2].map((k) => fields.reduce((m, p) => min(m, p[k]), Infinity)),
    max: [0, 1, 2].map((k) => fields.reduce((m, p) => max(m, p[k]), -Infinity)),
  })
  for (const key of Object.values(attributes)) model.accessors[key].count = count
  model.accessors[indices].count = faces.length

  // The relief goes last, where tools/detail.mjs expects to find it.
  const byView = new Map([...streams].map(([ix, data]) => [model.accessors[ix].bufferView, data]))
  const last = model.accessors[attributes._RELIEF].bufferView
  const parts = []
  let at = 0
  const order = model.bufferViews.map((_, i) => i).filter((i) => i !== last)
  for (const i of [...order, last]) {
    const v = model.bufferViews[i],
      data = byView.get(i) ?? Buffer.from(bin.subarray(v.byteOffset, v.byteOffset + v.byteLength))
    const pad = Buffer.alloc(-at & 3)
    parts.push(pad, data)
    at += pad.length
    if (i === last) model.extras = { sourceSize: at }
    Object.assign(v, { byteOffset: at, byteLength: data.length })
    at += data.length
  }
  outfit.color = outfit.color.filter(([from]) => from < keep).map(([a, b]) => [a, min(b, keep)])
  outfit.color.push([keep, count])
  delete mesh.extras.detail
  const body = Buffer.concat(parts)
  model.buffers[0].byteLength = body.length
  const json = chunk('JSON', Buffer.from(JSON.stringify(model)), 32),
    data = chunk('BIN\0', body)
  fs.writeFileSync(
    file,
    Buffer.concat([src.subarray(0, 8), u32(12 + json.length + data.length), json, data]),
  )
  console.log(id, fresh, 'points and', j.faces.length, 'triangles in her headdress')
}
