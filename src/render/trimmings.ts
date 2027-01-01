import type { Arena } from '../arenas'

// What hangs and floats around the ring. Every piece is a small picture from
// the arena's own sheet, painted by tools/trimmings.mjs, and faces the middle.
// This file only says what goes where. `trim.ts` draws and moves it.
type Rect = readonly [x: number, y: number, w: number, h: number]
export const sheetSize = 512
/** Where each picture is on the sheet of its arena, in pixels. */
export const sheets = {
  panorama: {
    warm: [0, 0, 64, 96],
    rose: [64, 0, 64, 96],
    paper: [128, 0, 112, 144],
    rope: [4, 496, 120, 12],
    pole: [256, 0, 40, 512],
  },
  shrine: {
    tall: [0, 0, 168, 232],
    round: [176, 0, 168, 200],
    box: [352, 0, 152, 208],
    bud: [0, 248, 120, 150],
  },
  neon: {
    rose: [0, 0, 440, 128],
    aqua: [0, 128, 440, 128],
    gold: [0, 256, 440, 128],
    pole: [464, 0, 40, 512],
  },
  summit: {
    blue: [0, 0, 96, 120],
    white: [100, 0, 96, 120],
    red: [200, 0, 96, 120],
    green: [300, 0, 96, 120],
    yellow: [0, 128, 96, 120],
    rope: [4, 496, 120, 12],
    pole: [464, 0, 40, 512],
  },
  tide: {
    flame: [0, 0, 128, 200],
    lick: [132, 0, 112, 176],
    gull: [0, 216, 216, 84],
    torch: [440, 0, 64, 512],
  },
  evenfall: {
    long: [0, 0, 112, 320],
    wide: [120, 0, 168, 250],
    chip: [296, 0, 100, 150],
    star: [404, 0, 100, 100],
  },
} satisfies Record<Arena, Record<string, Rect>>

/** How many parts the ring is cut into. Each swings by itself. */
export const sectors = 16
export const sectorOf = (x: number, z: number) =>
  Math.min(sectors - 1, Math.floor(((Math.atan2(x, -z) / (2 * Math.PI) + 1) % 1) * sectors))

type Mood = {
  /** How far it swings about its pivot. */
  swing?: number
  /** How much its pivot itself gives way. */
  give?: number
  /** How brightly it burns, over the paint. */
  glow?: number
  /** Ripples, in metres, at a point this far along and up the piece. Above
   * zero they lift it, below zero they carry it sideways. */
  wave?: (along: number, up: number) => number
}
export type Trimmings = {
  pivot: number[]
  reach: number[]
  uv: number[]
  mood: number[]
  index: number[]
}
/** The pieces of one arena as plain lists, four corners to a piece. */
export function trimmings(venue: Arena): Trimmings {
  const out: Trimmings = { pivot: [], reach: [], uv: [], mood: [], index: [] }
  let seed = 7
  const luck = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  // A piece and the light around it move as one, so the light takes its luck.
  let own = 0
  const between = (a: number, b: number) => a + (b - a) * luck()
  /** One picture, hung `across` and `over` its pivot, cut into columns or rows
   * where it has to bend. */
  function piece(
    rect: Rect | null,
    angle: number,
    radius: number,
    y: number,
    [x0, y0, x1, y1]: readonly [number, number, number, number],
    { swing = 0, give = 0, glow = 0, wave }: Mood = {},
    [columns, rows]: readonly [number, number] = [1, 1],
    // A slant, in metres of height from its left edge to its right.
    slant = 0,
    // Goes with the piece before it.
    wed = false,
  ) {
    const px = radius * Math.sin(angle),
      pz = -radius * Math.cos(angle)
    const base = out.pivot.length / 3
    if (rect && !wed) own = sectorOf(px, pz) + 0.02 + 0.96 * luck()
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= columns; i++) {
        const s = i / columns,
          t = j / rows
        const along = x0 + (x1 - x0) * s,
          up = y0 + (y1 - y0) * t
        out.pivot.push(px, y, pz)
        out.reach.push(along, up + slant * s, 0, give)
        // Without a picture it is a soft light, drawn from its own middle.
        if (rect)
          out.uv.push((rect[0] + rect[2] * s) / sheetSize, 1 - (rect[1] + rect[3] * (1 - t)) / sheetSize)
        else out.uv.push(s * 2 - 1, t * 2 - 1)
        out.mood.push(own, swing, wave?.(along, up) ?? 0, rect ? glow : 2 + glow)
      }
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < columns; i++) {
        const p = base + j * (columns + 1) + i
        out.index.push(p, p + 1, p + columns + 1, p + columns + 1, p + 1, p + columns + 2)
      }
  }
  const halo = (angle: number, radius: number, y: number, up: number, size: number, mood: Mood) =>
    piece(null, angle, radius, y, [-size, up - size, size, up + size], mood)
  /** A rope from one post to the next, with something hung at every step. */
  function rope(
    rect: Rect,
    from: readonly [angle: number, y: number],
    to: readonly [angle: number, y: number],
    radius: number,
    sag: number,
    steps: number,
    hang: (angle: number, radius: number, y: number, i: number, give: number) => void,
  ) {
    const a = [radius * Math.sin(from[0]), from[1], -radius * Math.cos(from[0])],
      b = [radius * Math.sin(to[0]), to[1], -radius * Math.cos(to[0])]
    const at = (t: number) => {
      const x = a[0] + (b[0] - a[0]) * t,
        z = a[2] + (b[2] - a[2]) * t
      const deep = 4 * t * (1 - t)
      return {
        angle: Math.atan2(x, -z),
        radius: Math.hypot(x, z),
        y: a[1] + (b[1] - a[1]) * t - sag * deep,
        give: deep,
      }
    }
    const n = Math.max(8, steps)
    // The rope itself is one strip, so that it never comes apart.
    const base = out.pivot.length / 3
    for (let i = 0; i <= n; i++) {
      const p = at(i / n)
      const x = p.radius * Math.sin(p.angle),
        z = -p.radius * Math.cos(p.angle)
      for (const side of [-1, 1]) {
        out.pivot.push(x, p.y, z)
        out.reach.push(0, side * 0.013, 0, p.give)
        out.uv.push(
          (rect[0] + (rect[2] * i) / n) / sheetSize,
          1 - (rect[1] + rect[3] * (side < 0 ? 0.9 : 0.1)) / sheetSize,
        )
        out.mood.push(sectorOf(x, z) + 0.5, 0, 0, 0)
      }
      if (i < n)
        out.index.push(
          base + i * 2,
          base + i * 2 + 2,
          base + i * 2 + 1,
          base + i * 2 + 1,
          base + i * 2 + 2,
          base + i * 2 + 3,
        )
    }
    for (let i = 0; i < steps; i++) {
      const p = at((i + 0.5) / steps)
      hang(p.angle, p.radius, p.y, i, p.give)
    }
  }
  const turn = Math.PI * 2
  // However tall it is, a post goes on down past the rim of the platform.
  const post = (rect: Rect, angle: number, radius: number, top: number, wide = 0.15) =>
    piece(rect, angle, radius, top, [
      -wide / 2,
      -Math.max(top + 1.1, 2.4 * ((wide * rect[3]) / rect[2])),
      wide / 2,
      0,
    ])

  if (venue === 'panorama') {
    const s = sheets.panorama,
      n = 8,
      r = 7.5
    const post_ = (i: number) => ((i + 0.5) / n) * turn
    for (let i = 0; i < n; i++) {
      post(s.pole, post_(i), r, 3.62)
      rope(s.rope, [post_(i), 3.5], [post_(i + 1), 3.5], r, i % 2 ? 0.86 : 0.7, 11, (a, d, y, k, give) => {
        const big = k % 5 === 2
        const mood = { swing: 1, give, glow: 1 }
        if (big) piece(s.paper, a, d, y, [-0.17, -0.44, 0.17, 0], mood)
        else piece(k % 2 ? s.warm : s.rose, a, d, y, [-0.062, -0.18, 0.062, 0.006], mood)
        halo(a, d, y, big ? -0.24 : -0.12, big ? 0.52 : 0.3, { ...mood, glow: big ? 0.3 : 0.5 })
      })
    }
  }
  if (venue === 'shrine') {
    const s = sheets.shrine,
      kinds = [s.tall, s.round, s.box, s.bud]
    for (let i = 0; i < 60; i++) {
      // Most keep their distance. A few come up close to the ring.
      const close = i % 5 === 0
      const a = ((i * 0.618034) % 1) * turn,
        d = close ? between(8.2, 10.5) : between(12, 30)
      const rect = kinds[i % 4],
        tall = between(0.62, 0.86) * (i % 4 === 3 ? 0.72 : 1),
        wide = (tall * rect[2]) / rect[3]
      const y = between(0, 1),
        mood = { swing: 0.5, give: 1, glow: 1 }
      piece(rect, a, d, y, [-wide / 2, -tall, wide / 2, 0], mood)
      halo(a, d, y, -tall * 0.62, tall * 1.25, { ...mood, glow: 0.42 })
    }
  }
  if (venue === 'neon') {
    const s = sheets.neon
    const poles = [-58, -16.5, 19, 62, 104, 146, 188, 226, 266]
    poles.forEach((deg, i) => {
      const a = (deg / 360) * turn,
        r = 7.9
      post(s.pole, a, r, 3.95, 0.16)
      const set = [s.rose, s.aqua, s.gold]
      for (let k = 0; k < 3; k++) {
        const long = 1.9 - k * 0.32,
          tall = (long * 128) / 440
        piece(
          set[(i + k) % 3],
          a,
          r - 0.02 - k * 0.01,
          3.56 - k * 0.55,
          [0.04, -tall / 2, 0.04 + long, tall / 2],
          { swing: 0.34, glow: 0.22, wave: (along) => 0.1 * (along / long) ** 1.2 },
          [12, 1],
        )
      }
    })
  }
  if (venue === 'summit') {
    const s = sheets.summit,
      n = 8,
      r = 7.6
    const flags = [s.blue, s.white, s.red, s.green, s.yellow]
    const at = (i: number): [number, number] => [((i + 0.5) / n) * turn, i % 2 ? 3.1 : 5.1]
    for (let i = 0; i < n; i++) {
      const [a, top] = at(i)
      post(s.pole, a, r, top + 0.14, 0.17)
      rope(s.rope, at(i), at(i + 1), r, 0.4, 14, (b, d, y, k, give) => {
        const tall = 0.36
        // Each flag hangs along its own piece of the rope.
        const t = (k + 0.5) / 14,
          rise = ((at(i + 1)[1] - top - 2 * (1 - 2 * t)) / 14) * (i % 2 ? 1 : 1)
        const wide = 0.29
        piece(
          flags[(k + i * 4) % 5],
          b,
          d - 0.01,
          y - rise * 0.35,
          [-wide / 2, -tall, wide / 2, 0],
          { swing: 0.25, give, wave: (_, up) => -0.085 * (-up / tall) ** 1.3 },
          [1, 4],
          rise * 0.7,
        )
      })
    }
  }
  if (venue === 'tide') {
    const s = sheets.tide,
      n = 9,
      r = 7.35
    for (let i = 0; i < n; i++) {
      const a = ((i - 0.3) / n) * turn
      piece(s.torch, a, r, 2.5, [-0.17, -2.72, 0.17, 0])
      const fire = (wide: number, tall: number): Mood => ({
        swing: -0.55,
        glow: 1,
        wave: (_, up) => -0.07 * (wide / 0.4) * Math.max(0, up / tall) ** 1.4,
      })
      halo(a, r, 2.44, 0.2, 1.15, { glow: 0.5, swing: 0 })
      piece(s.flame, a, r - 0.01, 2.4, [-0.2, 0, 0.2, 0.62], fire(0.4, 0.62), [1, 5])
      piece(s.lick, a, r - 0.02, 2.42, [-0.13, 0, 0.13, 0.4], fire(0.3, 0.4), [1, 5])
    }
    for (let i = 0; i < 9; i++) {
      const wide = between(1, 1.5),
        half = wide / 2
      piece(
        s.gull,
        ((i * 0.618034 + 0.04) % 1) * turn,
        between(17, 30),
        between(5, 10.5),
        [-half, -wide * 0.16, half, wide * 0.229],
        { give: 1, wave: (along) => 0.26 * wide * Math.max(0, Math.abs(along) / half - 0.16) },
        [8, 1],
      )
    }
  }
  if (venue === 'evenfall') {
    const s = sheets.evenfall,
      kinds = [s.long, s.wide, s.chip, s.chip]
    for (let i = 0; i < 34; i++) {
      const close = i % 4 === 0
      const a = ((i * 0.618034 + 0.03) % 1) * turn,
        d = close ? between(8.4, 11) : between(12, 24)
      const rect = kinds[i % 4]
      const tall = between(0.8, 1.25) * [1.25, 0.95, 0.5, 0.4][i % 4],
        wide = (tall * rect[2]) / rect[3]
      const y = between(-2.2, 7.5),
        mood = { swing: 0.55, give: 1, glow: 0.8 }
      piece(rect, a, d, y, [-wide / 2, -tall / 2, wide / 2, tall / 2], mood)
      if (i % 2 === 0) halo(a, d, y, 0, tall * 0.9, { ...mood, glow: 0.2 })
      if (i % 4 === 0)
        piece(
          s.star,
          a,
          d - 0.02,
          y,
          [-0.24, tall * 0.18, 0.24, tall * 0.18 + 0.48],
          { ...mood, glow: 1 },
          [1, 1],
          0,
          true,
        )
    }
  }
  return out
}
