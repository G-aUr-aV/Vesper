import * as T from 'three/webgpu'
import {
  atan,
  float,
  floor,
  Fn,
  fract,
  hash,
  If,
  mix,
  positionGeometry,
  smoothstep,
  step,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'

// Some moments are too big for a rooftop. For those the whole world is taken
// away and a drawing is put up behind the fighters in its place: two halves
// of a fight card before a match, and a burst of speed lines with one enormous
// word running through it when somebody means to end one. The fighters stay
// who they are, in the clothes they're wearing, and it costs less to draw than
// the city does.
const TAU = Math.PI * 2
const wide = 2048,
  tall = 384

/** One line of very large type, kept as a strip that can run past for ever. */
function strip() {
  const canvas = document.createElement('canvas')
  canvas.width = wide
  canvas.height = tall
  const map = new T.CanvasTexture(canvas)
  map.generateMipmaps = false
  map.minFilter = map.magFilter = T.LinearFilter
  // How much of the strip one word and the gap after it take up, and how long
  // that is for a line one unit tall.
  const used = uniform(1),
    length = uniform(4)
  let written = ''
  return {
    map,
    used,
    length,
    write(word: string) {
      if (word === written) return
      written = word
      const ink = canvas.getContext('2d')!
      ink.setTransform(1, 0, 0, 1, 0, 0)
      ink.fillStyle = '#000'
      ink.fillRect(0, 0, wide, tall)
      let size = tall * 0.93
      const pick = () => (ink.font = `400 ${size}px Anton, Impact, sans-serif`)
      pick()
      const gap = 0.3
      const across = () => ink.measureText(word).width + size * gap
      const room = (wide * 0.995) / across()
      // A long name is squeezed on and given its true length back when drawn.
      const squeeze = Math.min(1, room)
      const full = across()
      ink.setTransform(squeeze, 0, 0, 1, 0, 0)
      ink.textBaseline = 'alphabetic'
      ink.fillStyle = '#fff'
      ink.fillText(word, size * gap * 0.5, tall * 0.5 + size * 0.43)
      used.value = Math.min(1, (full * squeeze) / wide)
      length.value = full / tall
      map.needsUpdate = true
    },
  }
}
type Strip = ReturnType<typeof strip>

const clock = uniform(0),
  aspect = uniform(1.6),
  /** Where the lines run from, measured from the middle in picture heights. */
  centre = uniform(new T.Vector2(0, 0.1)),
  rushTint = uniform(new T.Color(1, 0.3, 0.2)),
  rushHeat = uniform(1),
  /** The front row of type: how high it runs, how tall it is, and whether it runs at all. */
  row = uniform(new T.Vector3(0, 0.5, 0)),
  /** Whose drawing it is: which mark is behind her, how big it is, and whether the page is dark. */
  mark = uniform(new T.Vector3(-1, 1, 0)),
  /** One drawing in two colours: a pale page, with the bodies on it in ink. The word comes after. */
  page = uniform(0),
  /** How far the type has come. */
  travel = uniform(0),
  tints = [uniform(new T.Color()), uniform(new T.Color())],
  /** Which way the cut between the halves faces, and how far it has been pushed back. */
  cut = uniform(new T.Vector3(1, -0.24, 0)),
  spark = uniform(0),
  between = uniform(0.99),
  /** A word thrown up behind a blow: where its middle is, how tall and how long it stands. */
  crySpot = uniform(new T.Vector4(0, 0.1, 0.3, 0.3)),
  cryTint = uniform(new T.Color()),
  cryInk = uniform(1),
  cryDeep = uniform(0.99)

// How much of a running line of type covers a spot.
const run = (s: Strip, at: any, from: number, size: number, shift: any) => {
  const y = at.y.sub(from).div(size).add(0.5)
  const u = fract(at.x.sub(shift).div(size).div(s.length)).mul(s.used)
  return texture(s.map, vec2(u, y)).level(float(0)).r.mul(step(0, y)).mul(step(y, 1)) as any
}
// The same type standing still, once.
const stand = (s: Strip, at: any) => {
  const y = at.y.sub(row.x).div(row.y).add(0.5)
  const x = at.x.sub(travel).div(row.y).div(s.length).add(0.5)
  const u = mix(x, fract(x), step(row.z, 0.5))
  return texture(s.map, vec2(u.clamp(0, 1).mul(s.used), y))
    .level(float(0))
    .r.mul(step(0, y))
    .mul(step(y, 1))
    .mul(step(0, u))
    .mul(step(u, 1)) as any
}
// Newsprint. The dots grow with the amount asked for.
const dots = (at: any, amount: any, scale: number) => {
  const g = vec2(at.x.add(at.y), at.x.sub(at.y)).mul(scale * 0.7071)
  const d = fract(g).sub(0.5).length()
  const r = amount.clamp(0, 1).sqrt().mul(0.72)
  return smoothstep(r, r.sub(0.09), d).mul(step(0.004, amount)) as any
}
const tilt = (at: any, angle: number) => {
  const c = Math.cos(angle),
    s = Math.sin(angle)
  return vec2(at.x.mul(c).add(at.y.mul(s)), at.y.mul(c).sub(at.x.mul(s))) as any
}

// Each of the seven has a mark of her own, and it opens behind her when she
// means it. All of them are worked out where they're drawn, so they stay sharp
// at any size: three claws, a moon, a heart, a sun, an iris, a gate and a star.
const emblem = (at: any, which: any, size: any) => {
  const e = at.div(size).toVar()
  const m = float(0).toVar()
  const r = e.length().toVar()
  const a = atan(e.y, e.x).toVar()
  const inside = (d: any) => smoothstep(0.004, -0.004, d) as any
  const line = (d: any, w: number) => inside(d.abs().sub(w))
  const turned = (k: any) =>
    vec2(e.x.mul(k.cos()).add(e.y.mul(k.sin())), e.y.mul(k.cos()).sub(e.x.mul(k.sin())))
  const marks: (() => void)[] = [
    () => {
      const u = tilt(e, 1.02).toVar()
      for (const [x, slip] of [
        [-0.2, -0.07],
        [0, 0.05],
        [0.2, -0.03],
      ])
        m.assign(
          m.max(
            inside(
              u.y
                .sub(x)
                .sub(u.x.mul(u.x).mul(0.16))
                .abs()
                .sub(float(0.066).sub(u.x.sub(slip).abs().pow(1.7).mul(0.17))),
            ),
          ),
        )
    },
    () => {
      const moon = inside(r.sub(0.42)).mul(inside(e.sub(vec2(0.17, 0.09)).length().sub(0.35)).oneMinus())
      m.assign(moon.max(line(r.sub(0.53), 0.007)).max(line(r.sub(0.47), 0.003)))
    },
    () => {
      const d = vec2(e.x.mul(1.08), e.y.add(0.1).sub(e.x.abs().sqrt().mul(0.46)))
        .length()
        .toVar()
      const beat = fract(clock.mul(1.6)).toVar()
      m.assign(
        inside(d.sub(0.34))
          .max(line(d.sub(0.4), 0.008))
          .max(line(d.sub(beat.mul(0.3).add(0.42)), 0.006).mul(beat.oneMinus())),
      )
    },
    () => {
      const ray = fract(a.div(TAU).mul(12).add(r.mul(2.6)).sub(clock.mul(0.5)))
        .sub(0.5)
        .abs()
      m.assign(
        inside(r.sub(0.19)).max(
          inside(ray.sub(float(0.36).mul(smoothstep(0.62, 0.24, r))))
            .mul(step(0.235, r))
            .mul(step(r, 0.62)),
        ),
      )
    },
    () => {
      const petal = a.mul(3).add(clock.mul(0.5)).cos().abs().pow(0.55).toVar()
      m.assign(
        inside(r.sub(petal.mul(0.52)))
          .sub(inside(r.sub(petal.mul(0.4))))
          .max(inside(r.sub(petal.mul(0.34))).sub(inside(r.sub(0.13))))
          .max(inside(r.sub(0.085))),
      )
    },
    () => {
      const box = (v: any) => v.x.abs().max(v.y.abs())
      const turn = clock.mul(0.16)
      m.assign(
        line(box(turned(turn)).sub(0.4), 0.016)
          .max(line(box(turned(turn.add(TAU / 8))).sub(0.4), 0.016))
          .max(line(r.sub(0.3), 0.01))
          .max(
            inside(box(turned(turn.negate())).sub(0.17)).sub(
              inside(box(turned(turn.negate().add(TAU / 8))).sub(0.1)),
            ),
          ),
      )
    },
    () => {
      const point = (v: any, k: number) =>
        inside(v.x.abs().add(0.0001).sqrt().add(v.y.abs().add(0.0001).sqrt()).sub(k))
      m.assign(
        point(e, 0.82)
          .max(point(turned(float(TAU / 8)), 0.56))
          .max(line(r.sub(0.5), 0.004)),
      )
    },
  ]
  marks.forEach((draw, i) => {
    If(which.sub(i).abs().lessThan(0.5), draw)
  })
  return m
}

function rush(word: Strip) {
  return Fn(() => {
    const p = uv().sub(0.5).mul(vec2(aspect, 1)).toVar()
    const q = p.sub(centre).toVar()
    const r = q.length().toVar()
    const deep = rushTint
      .mul(0.1)
      .add(vec3(0.02, 0.008, 0.04))
      .toVar()
    const c = mix(rushTint.mul(0.92), deep, smoothstep(0.02, 0.86, r)).toVar()
    // Every other cut is the same drawing by night, with the light at its edges.
    c.assign(mix(c, mix(deep.mul(0.8), rushTint.mul(0.5), smoothstep(0.1, 1.05, r)), mark.z))
    c.assign(mix(c, deep, dots(p, smoothstep(0.1, 1.0, r).mul(0.8), 46).mul(0.55)))
    If(mark.x.greaterThan(-0.5), () => {
      const sign = emblem(q, mark.x, mark.y)
      c.assign(
        mix(c, rushTint.mul(mark.z.mul(-0.35).add(1.3)).add(0.04), sign.mul(mark.z.mul(0.08).add(0.42))),
      )
    })
    // Three rows of the same word, and the middle one is meant to be read.
    const t = tilt(p, 0.13)
    const back = run(word, t, 0.43, 0.36, travel.mul(-0.7))
      .add(run(word, t, -0.43, 0.36, travel.mul(-0.9).add(0.6)))
      .toVar()
    c.assign(mix(c, rushTint.mul(1.25).add(0.04), back.mul(0.3).mul(float(1).sub(row.z))))
    const front = stand(word, t).toVar()
    // The letters step down where the two of them stand, so a pale sleeve or a
    // white boot still has an edge against its own name. Upright, the word hangs
    // over their heads and has nobody to make room for.
    const shade = smoothstep(0.06, 0.58, q.mul(vec2(1, 0.7)).length())
      .max(step(aspect, 1))
      .toVar()
    c.assign(
      mix(
        c,
        mix(rushTint, vec3(1), shade.mul(0.22).add(0.5)).mul(shade.mul(0.2).add(0.85)),
        front.mul(0.94),
      ),
    )
    // Lines drawn inward by hand, and drawn again twelve times a second.
    const turn = floor(clock.mul(18)).toVar()
    for (const [n, edge, cover, bright] of [
      [96, 0.58, 0.44, 0],
      [54, 0.8, 0.3, 1],
    ] as const) {
      const a = atan(q.y, q.x).div(TAU).add(0.5).mul(n).toVar()
      const cell = floor(a)
        .mod(n)
        .add(turn.mul(37))
        .add(edge * 1000)
      const h = hash(cell).toVar(),
        h2 = hash(cell.add(977)).toVar()
      const start = h2.mul(0.34).add(bright ? 0.42 : 0.3)
      const width = smoothstep(start, start.add(0.62), r).mul(cover)
      const on = smoothstep(width, width.sub(0.06), fract(a).sub(0.5).abs())
        .mul(step(edge, h))
        .mul(step(start, r))
      c.assign(
        bright
          ? mix(c, mix(rushTint, vec3(1), 0.55).mul(rushHeat.mul(1.1).add(1)), on)
          : mix(c, deep.mul(0.6), on.mul(0.88)),
      )
      if (!bright) c.assign(mix(c, vec3(float(1).sub(on)), page))
    }
    return vec4(c, 1)
  })()
}

// One half of a fight card.
function half(i: 0 | 1, word: Strip) {
  return Fn(() => {
    const p = uv().sub(0.5).mul(vec2(aspect, 1)).toVar()
    const tint = tints[i]
    const side = p.dot(cut.xy).sub(cut.z).toVar()
    const deep = tint
      .mul(0.14)
      .add(vec3(0.025, 0.012, 0.05))
      .toVar()
    const c = mix(deep, tint.mul(0.95), smoothstep(-0.62, 0.5, p.y.add(side.abs().mul(0.35)))).toVar()
    // Wide bands sliding by, like light through the slats of a gate.
    const d = p.x.add(p.y.mul(i ? -0.24 : -0.24))
    const band = fract(d.mul(2.6).add(clock.mul(i ? -0.16 : 0.16))).toVar()
    c.addAssign(tint.mul(step(0.62, band).mul(0.13)))
    c.addAssign(tint.mul(step(0.9, band).mul(0.16)))
    // Their name, far too big to fit.
    const t = tilt(p, 0.24)
    const name = run(word, t, i ? 0.14 : 0.2, 0.62, clock.mul(i ? -0.13 : 0.13).add(i ? 0.2 : -0.9))
    c.assign(mix(c, mix(tint, vec3(1), 0.3).mul(1.15), name.mul(0.34)))
    c.assign(mix(c, deep, dots(p, smoothstep(0.12, -0.55, p.y), 40).mul(0.7)))
    // The cut itself is still hot.
    const hair = hash(floor(clock.mul(30)).add(floor(p.y.sub(p.x).mul(26)).mul(13)))
      .sub(0.5)
      .mul(0.016)
      .mul(spark)
    const near = side.add(hair).abs()
    const core = smoothstep(0.0085, 0.003, near)
    c.assign(mix(c, vec3(1, 0.95, 0.86).mul(spark.mul(3).add(1.5)), core))
    c.addAssign(
      mix(vec3(1, 0.75, 0.5), tint, 0.4)
        .mul(near.mul(-26).exp())
        .mul(spark.mul(1.2).add(0.25)),
    )
    return vec4(c, i ? smoothstep(-0.0085, -0.0055, side.add(hair)) : 1)
  })()
}

// A word behind the two of them, leaning the way a shout leans. It stands in the
// arena, so a body in front of it stays in front of it.
function cry(word: Strip) {
  const at = uv().toVar()
  const ink = (x: number, y: number) => {
    const u = at.x.mul(1.06).sub(0.03).add(x),
      v = at.y.mul(1.16).sub(0.08).add(y)
    // Drawn this large, one reading of the strip leaves steps along every slant.
    // Five of them, just off its own grid, lay a clean edge through the middle.
    const read = (i: number, j: number) =>
      texture(
        word.map,
        vec2(
          u
            .clamp(0, 1)
            .mul(word.used)
            .add(i / wide),
          v.add(j / tall),
        ),
      ).level(float(0)).r
    const mean = read(0, 0)
      .add(read(0.9, 0.35))
      .add(read(-0.35, 0.9))
      .add(read(-0.9, -0.35))
      .add(read(0.35, -0.9))
      .mul(0.2)
    return smoothstep(0.34, 0.66, mean)
      .mul(step(0, u))
      .mul(step(u, 1))
      .mul(step(0, v))
      .mul(step(v, 1)) as any
  }
  return Fn(() => {
    const front = ink(0, 0).toVar()
    const back = ink(-0.011, 0.045).max(ink(-0.0055, 0.0225)).toVar()
    const c = mix(cryTint.mul(0.84), vec3(1.0, 0.97, 0.9), front)
    return vec4(c, front.max(back).mul(cryInk))
  })()
}

function board(colour: any, deep: any, clear = false) {
  const material = new T.MeshBasicNodeMaterial({
    depthWrite: false,
    toneMapped: false,
    transparent: clear,
  })
  material.vertexNode = vec4(positionGeometry.xy.mul(2), deep, 1)
  if (clear) {
    material.colorNode = colour.rgb
    material.opacityNode = colour.a
  } else material.colorNode = colour
  const mesh = new T.Mesh(new T.PlaneGeometry(1, 1), material)
  mesh.frustumCulled = mesh.visible = false
  return mesh
}

export type Backdrop = 'rush' | 'card' | null
export function graphic() {
  const word = strip(),
    names = [strip(), strip()]
  const burst = board(rush(word), float(0.99999))
  const left = board(half(0, names[0]), float(0.99999)),
    right = board(half(1, names[1]), between, true)
  burst.renderOrder = left.renderOrder = -3
  right.renderOrder = 4
  const shout = strip()
  const sign = board(cry(shout), cryDeep, true)
  // Its corners are laid out by hand: a plate, not the whole picture.
  const lay = positionGeometry.xy
  sign.material.vertexNode = vec4(
    crySpot.x.add(lay.x.mul(crySpot.w)).add(lay.y.mul(crySpot.z).mul(0.19)).div(aspect).mul(2),
    crySpot.y.add(lay.y.mul(crySpot.z)).add(lay.x.mul(crySpot.w).mul(0.07)).mul(2),
    cryDeep,
    1,
  )
  // The lens has to know how far away the letters are, or it blurs them with the skyline.
  sign.material.depthWrite = true
  sign.material.alphaTest = 0.05
  sign.renderOrder = 4
  let since = -1,
    held = false,
    side = 0,
    raise = 0,
    reach = 0,
    lift = 0
  let above: boolean | null = null
  let bare = false
  const group = new T.Group()
  group.add(burst, left, right, sign)
  const spot = new T.Vector3()
  let shown: Backdrop = null
  return {
    group,
    get shown() {
      return shown
    },
    show(next: Backdrop) {
      shown = next
      burst.visible = next === 'rush'
      left.visible = right.visible = next === 'card'
    },
    /** The word, its colour, and how far it has run. */
    rush(text: string, tint: string, x: number, y: number, run: number, heat = 1) {
      word.write(text)
      row.value.set(0, 0.5, 0)
      page.value = 0
      mark.value.x = -1
      rushTint.value.setStyle(tint, T.LinearSRGBColorSpace)
      centre.value.set(x, y)
      travel.value = run
      rushHeat.value = heat
    },
    /** Stands the word still, this high and this tall, instead of running it past. */
    still(high: number, size: number) {
      row.value.set(high, size, 1)
    },
    /** Puts her mark behind her: whose it is, how tall it is, and if it's a night. */
    mark(which: number, size: number, night = false) {
      mark.value.set(which, size, night ? 1 : 0)
    },
    /** Draws the burst in ink on a pale page. */
    print() {
      page.value = 1
    },
    /** How long the word is for a line one unit tall. */
    get length() {
      return word.length.value
    },
    card(texts: [string, string], colors: [string, string]) {
      texts.forEach((text, i) => {
        names[i].write(text)
        tints[i].value.setStyle(colors[i], T.LinearSRGBColorSpace)
      })
    },
    /** Opens or closes the card. `away` is how far its second half still has to come. */
    open(nx: number, ny: number, away: number, hot: number) {
      const n = Math.hypot(nx, ny)
      cut.value.set(nx / n, ny / n, away)
      spark.value = hot
    },
    /**
     * Throws a word up behind them, or takes it away. With a side to stand on,
     * it's a remark over her head and not the whole sky.
     */
    cry(text: string, tint = '#ffffff', stay = false, over = 0) {
      since = text ? 0 : -1
      held = stay
      side = over
      reach = lift = 0
      bare = false
      above = null
      sign.visible = false
      if (!text) return
      shout.write(text)
      cryTint.value.setStyle(tint, T.LinearSRGBColorSpace)
    },
    get calling() {
      return since >= 0 && side !== 0
    },
    /** How far a result has come up over the bottom of an upright screen. */
    lift(k: number) {
      raise = k
    },
    /**
     * `depth` is how far from the lens the thing stands that's between the
     * fighters and the world. `her` is the head a remark belongs to: how far out
     * her hair reaches and how high, where the screen is one tall.
     */
    aim(
      camera: T.PerspectiveCamera,
      dt: number,
      depth?: number,
      her?: { out: number; head: number; top: number },
    ) {
      if (since >= 0) {
        since += dt
        const t = held ? Math.min(0.6, since) : since
        // A remark is over sooner than an ending.
        const stays = side ? 0.34 : 0.6
        sign.visible = t < stays + 0.18 && !shown
        if (t >= stays + 0.18) since = -1
        const land = 1 + 0.9 * Math.exp(-t * 34) + 0.05 * t
        const go = Math.max(0, (t - stays) / 0.18) ** 2
        const upright = camera.aspect < 0.93
        // The name of whoever won stays up, and leaves the other side to the result.
        const beside = held && !upright
        // A phone on its side gives the result nearly half of the glass.
        const slim = camera.aspect > 1.9
        let size = Math.min(
          side ? (upright ? 0.075 : 0.15) : upright ? 0.2 : beside ? 0.5 : 0.36,
          (camera.aspect * (side ? 0.4 : beside ? (slim ? 0.425 : 0.48) : 0.92)) / shout.length.value,
        )
        // Half of how long the word is on screen, so that it never runs off it.
        let half = size * shout.length.value * 0.56
        let out = Math.min(0.25 * camera.aspect, 0.47 * camera.aspect - half),
          up = upright ? 0.21 : 0.235
        if (side && her) {
          // Beside her head if there is room for it, a little smaller if need be,
          // and over it if there isn't. Never behind it, or it loses a letter.
          // Hair swings. The word only ever makes way for it, so it never shakes.
          reach = Math.max(reach, bare ? her.head : her.out)
          // The button that pauses keeps its corner of a wide one.
          const edge = (upright ? 0.46 : 0.43) * camera.aspect
          // On a wide screen, when the word can't clear a braid, it stands in
          // front of the braid. It still keeps off her head.
          if (!upright && !bare && edge - reach < 1.24 * half) {
            bare = true
            reach = her.head
          }
          const fit = Math.min(1, (edge - reach) / (2 * half))
          // There is no sky to spare over her on a wide screen.
          above ??= upright && fit < 0.72
          if (above) {
            const top = her.top + 0.02 + size * 0.58 + half * 0.07
            lift = Math.max(lift, Math.min(top, upright ? 0.28 : 0.32))
            up = Math.max(up, lift)
          } else {
            size *= Math.max(0.52, fit)
            half *= Math.max(0.52, fit)
            out = Math.max(out, reach + half)
          }
          out = Math.min(out, edge - half)
        }
        crySpot.value.set(
          side
            ? side * out
            : beside
              ? Math.max(half - 0.48 * camera.aspect, (slim ? -0.265 : -0.235) * camera.aspect)
              : 0,
          side
            ? up
            : upright
              ? held
                ? 0.27 + 0.13 * raise
                : 0.19
              : held
                ? // As high as it goes. She stands in front of it, and it's still her name.
                  0.4 + 0.075 * raise - size * (0.5 + 0.035 * shout.length.value)
                : 0.13,
          size * land * 1.16 * (1 - 0.8 * go),
          size * land * shout.length.value * 1.06 * (1 + 0.35 * go),
        )
        cryInk.value = Math.min(1, t * 30) * (1 - go) * 0.94
        cryDeep.value = spot
          .set(0, 0, (bare ? 1.8 : 0) - (depth ?? 6))
          .applyMatrix4(camera.projectionMatrix).z
        aspect.value = camera.aspect
      }
      if (!shown) return
      clock.value = (clock.value + dt) % 600
      aspect.value = camera.aspect
      if (depth) between.value = spot.set(0, 0, -depth).applyMatrix4(camera.projectionMatrix).z
    },
  }
}
