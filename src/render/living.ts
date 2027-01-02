import * as T from 'three/webgpu'
import {
  dFdx,
  dFdy,
  float,
  Fn,
  fract,
  If,
  mix,
  sin,
  smoothstep,
  step,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
} from 'three/tsl'
import { evening } from './evening'
import { light } from './light'
import { art } from '../assets'
import type { Arena } from '../arenas'

// The paintings are one flat picture each. A small map beside every one says
// which parts of it are alive (tools/living.py draws them), and the sky shader
// lets those parts move: cloud drifts, water runs, boughs sway, windows come
// and go. A heavy blow sends a ring out through all of it.
type Nature = {
  // How far cloud travels in one breath, as a share of the panorama. Above the
  // horizon, then below it, where a sea of cloud comes closer.
  drift: [number, number]
  // Seconds that one breath of cloud takes.
  breath: number
  // Where land or sea meets the sky, in rows from the foot of the painting.
  horizon: number
  // How far water runs, and how far boughs and cloth swing.
  swell: number
  sway: [number, number]
  // Cloth on a pole ripples along its length.
  flutter: number
}
const natures: Record<Arena, Nature> = {
  panorama: { drift: [0.0046, 0], breath: 17, horizon: 0.31, swell: 0.6, sway: [0, 0], flutter: 0 },
  shrine: { drift: [0.011, 0], breath: 19, horizon: 0.279, swell: 1, sway: [0.0026, 0.005], flutter: 0 },
  neon: { drift: [-0.016, 0], breath: 15, horizon: 0, swell: 0, sway: [0.0012, 0.004], flutter: 0 },
  summit: { drift: [0.02, 0.018], breath: 14, horizon: 0.56, swell: 0, sway: [0, 0.011], flutter: 1 },
  tide: { drift: [-0.009, 0], breath: 21, horizon: 0.435, swell: 1.5, sway: [0.0036, 0.008], flutter: 0 },
  evenfall: { drift: [0, 0.022], breath: 15, horizon: 0.45, swell: 0, sway: [0, 0], flutter: 0 },
}
const TAU = Math.PI * 2
/** The koi sign hangs right behind two fighters. Across a ring it burns lower and
 * bluer, or whoever wears its colour is lost in front of it. */
export const calm = (paint: T.Node<'vec3'>, near: T.Node<'float'>) =>
  mix(
    vec3(1),
    vec3(0.6, 0.66, 0.9),
    smoothstep(0.08, 0.42, paint.r.sub(paint.g))
      .mul(smoothstep(0.3, 0.6, paint.r))
      .mul(near.oneMinus()),
  )
const load = new T.TextureLoader()
/** The map that goes with a painting. */
export const lifeOf = async (venue: Arena) => {
  const map = await load.loadAsync(art(venue + '-life.webp'))
  map.wrapS = T.RepeatWrapping
  map.wrapT = T.MirroredRepeatWrapping
  map.generateMipmaps = false
  map.minFilter = T.LinearFilter
  return map
}

export function living(painting: T.Texture<HTMLImageElement>, map: T.Texture) {
  const view = texture(painting),
    // The same painting through a lens that is looking at somebody close by.
    blur = texture(painting),
    life = texture(map)
  // How close the lens is looking: 0 across a ring, 1 into a face.
  const near = uniform(0)
  const on = uniform(1),
    fine = uniform(new T.Vector2(1, 1)),
    // The window onto the panorama: its corner, then its size.
    pane = uniform(new T.Vector4(0, 0, 1, 1)),
    // Width of the panorama over its height, so that rings stay round.
    wide = uniform(1),
    drift = uniform(new T.Vector2()),
    breath = uniform(1),
    horizon = uniform(0),
    swell = uniform(0),
    sway = uniform(new T.Vector2()),
    flutter = uniform(0),
    // Where a blow was struck, how far its ring has run, and what is left of it.
    ring = uniform(new T.Vector4(0, 0, 0, 0)),
    // The same spot, and how far the brightest paint behind it has stood down.
    spark = uniform(new T.Vector3()),
    // How much harder than usual the air is moving, and how well the signs burn.
    gust = uniform(0),
    hush = uniform(0),
    buzz = uniform(1)
  const { clock } = evening

  /** The painting as it stands at this moment, for one pixel of the sky. */
  const color = Fn(() => {
    const at = uv().mul(pane.zw).add(pane.xy).toVar()
    const shift = vec2(0).toVar(),
      shine = float(1).toVar(),
      puff = float(0).toVar(),
      out = float(0).toVar(),
      flare = float(0).toVar(),
      pull = vec2(0).toVar()
    If(on.greaterThan(0), () => {
      const alive = life.sample(at).rgb.toVar()
      const deep = horizon.sub(at.y).toVar()
      const under = step(0, deep).toVar()
      const across = at.x.mul(wide).toVar()
      const depth = deep.max(0).div(horizon.max(0.05)).toVar()
      // Each kind of movement is only worked out where the map has any of it.
      If(alive.g.greaterThan(0.01), () => {
        If(deep.greaterThanEqual(0), () => {
          // Rows of ripples close up toward the horizon and run at the shore.
          const row = depth.add(0.05).log().mul(13).toVar()
          const wave = vec2(
            sin(row.add(clock.mul(1.25)).add(sin(across.mul(9).add(clock.mul(0.4))))).add(
              sin(row.mul(2.3).sub(clock.mul(1.9)).add(across.mul(17))).mul(0.5),
            ),
            sin(row.mul(0.6).sub(clock.mul(1.1)).add(across.mul(4))),
          )
          shift.assign(
            wave
              .mul(vec2(0.0019, 0.0042))
              .mul(depth.mul(0.9).add(0.1))
              .mul(swell)
              .mul(alive.g)
              .mul(gust.mul(0.9).add(1)),
          )
        }).Else(() => {
          // Boughs, palms and cloth hang above the waterline.
          const swing = sin(clock.mul(0.83).add(across.mul(3.1)))
            .mul(0.62)
            .add(sin(clock.mul(1.9).add(across.mul(8.7)).add(at.y.mul(7))).mul(0.38))
          const ripple = sin(across.mul(84).sub(clock.mul(7.4))).add(
            sin(across.mul(37).sub(clock.mul(5.1))),
          )
          shift.assign(
            sway
              .mul(mix(swing, ripple.mul(0.6), flutter))
              .mul(alive.g)
              .mul(gust.mul(1.7).add(1)),
          )
        })
      })
      // The ring of a blow bends what it passes, water and cloud most of all,
      // and every lamp it crosses flares. The painting says where the lamps are:
      // the map is too coarse, and a flare cut from it has corners.
      const lamp = alive.b
      // What kind of lamp it is, read from one spot of the map. Between two kinds
      // the map passes through a third, and that is only the edge of the first.
      const kind = life.sample(at.mul(fine).floor().add(0.5).div(fine)).b.toVar()
      If(ring.w.greaterThan(0.001), () => {
        const gap = at.sub(ring.xy).mul(vec2(wide, 1)).toVar()
        const far = gap.length().toVar()
        const crest = smoothstep(0.13, 0, far.sub(ring.z).abs()).mul(ring.w).toVar()
        shift.addAssign(
          gap
            .div(far.add(0.02))
            .div(vec2(wide, 1))
            .mul(crest)
            .mul(alive.r.mul(0.03).add(alive.g.mul(0.026)).add(0.004)),
        )
        shine.addAssign(crest.mul(0.07))
        flare.assign(crest.mul(alive.r.oneMinus()).mul(alive.g.oneMinus()))
      })
      // Lanterns breathe. Windows go out one at a time. Signs keep their own time.
      If(lamp.greaterThan(0.1), () => {
        const flame = sin(clock.mul(6.7).add(across.mul(61)))
          .mul(sin(clock.mul(4.1).add(across.mul(23))))
          .mul(0.13)
          .mul(smoothstep(0.1, 0.25, lamp))
          .mul(step(0.1, kind))
          .mul(step(kind, 0.42))
        const blind = at.mul(vec2(wide, 1)).mul(74).toVar()
        const cell = blind.floor()
        // Nothing to either side of a window may show where its cell ends.
        const edge = blind.fract().mul(blind.fract().oneMinus()).mul(4).toVar()
        const luck = fract(sin(cell.dot(vec2(12.9898, 78.233))).mul(43758.5453)).toVar()
        out.assign(
          smoothstep(0.1, -0.1, sin(clock.mul(luck.mul(0.5).add(0.22)).add(luck.mul(97))))
            .mul(step(0.72, luck))
            .mul(step(0.42, kind))
            .mul(step(kind, 0.62))
            .mul(smoothstep(0, 0.7, edge.x.mul(edge.y)))
            .mul(near.oneMinus()),
        )
        shine.mulAssign(flame.add(1).mul(mix(float(1), buzz, smoothstep(0.5, 1, lamp))))
      })
      puff.assign(alive.r)
      pull.assign(
        vec2(mix(drift.x, drift.y.mul(depth.mul(0.8).add(0.2)), under), 0)
          .mul(puff)
          .mul(gust.mul(0.25).add(1)),
      )
    })
    // Cloud flows a little way and starts over, twice, half a breath apart, and
    // each copy is only seen while it is nowhere near starting over.
    const phase = fract(
      clock
        .div(breath)
        .add(sin(at.x.mul(TAU * 3)).mul(0.16))
        .add(at.y.mul(0.9)),
    ).toVar()
    // Say how far apart two pixels are. Left to guess it from places that move
    // on their own, the card draws a box around every window.
    const run = dFdx(at).toVar(),
      fall = dFdy(at).toVar()
    const paint = view
      .sample(at.add(shift).sub(pull.mul(phase.sub(0.5))))
      .grad(run, fall)
      .rgb.toVar()
    If(near.greaterThan(0.01), () => {
      paint.assign(mix(paint, blur.sample(at.add(shift)).grad(run, fall).rgb, near))
    })
    If(puff.greaterThan(0.004).and(near.lessThan(0.99)), () => {
      const late = fract(phase.add(0.5))
      const other = view.sample(at.add(shift).sub(pull.mul(late.sub(0.5)))).level(float(0)).rgb
      paint.assign(mix(paint, other, phase.mul(2).sub(1).abs().mul(near.oneMinus())))
    })
    // A window that is out takes the colour of the wall around it, and only what
    // burns brighter than its wall flares up as the ring goes by. It rises with
    // how bright the lamp is, or the edge of every glow turns into a cut-out, and
    // with the house lights down it hardly rises at all.
    If(out.add(flare).greaterThan(0.01), () => {
      const wall = view.sample(at).level(float(3.6)).rgb.toVar()
      const lit = smoothstep(0.06, 0.5, paint.sub(wall).dot(vec3(0.3, 0.55, 0.15))).toVar()
      paint.assign(
        mix(
          paint,
          wall,
          smoothstep(0.02, 0.16, paint.sub(wall).dot(vec3(0.3, 0.55, 0.15)))
            .mul(out)
            .mul(0.85),
        ),
      )
      paint.mulAssign(lit.mul(flare).mul(light.dim.mul(0.75)).add(1))
    })
    If(hush.greaterThan(0).and(near.lessThan(0.99)), () => {
      paint.mulAssign(calm(paint, near))
    })
    // The sun and the lamps are as bright as paint can be. Let them be more.
    const glare = paint.dot(vec3(0.34, 0.5, 0.16)).toVar()
    // Light lands on light and disappears, so the whole sky around a blow steps
    // back for as long as the sparks are in the air. What burns in it goes a
    // little further, and is still the brightest thing there.
    If(spark.z.greaterThan(0.01), () => {
      const far = at.sub(spark.xy).mul(vec2(wide, 1)).length()
      const low = smoothstep(0.62, 0.04, far).mul(spark.z).toVar()
      const lamp = smoothstep(0.66, 0.92, glare).mul(near.oneMinus())
      paint.mulAssign(
        mix(vec3(0.46, 0.44, 0.38), vec3(0.3, 0.52, 0.5), lamp)
          .mul(low)
          .oneMinus(),
      )
    })
    const hot = smoothstep(0.66, 0.97, paint.dot(vec3(0.34, 0.5, 0.16))).mul(light.heat)
    return paint.mul(shine).mul(hot.mul(0.42).add(1))
  })

  let age = 9,
    force = 0,
    hit = 0,
    wind = 0
  return {
    color: color as () => T.Node<'vec3'>,
    pane,
    near,
    blur,
    /** Pictures of the painting through the two lenses, once there are any. */
    focus(fight: T.Texture, close: T.Texture) {
      view.value = fight
      blur.value = close
    },
    /** How hard the last blow still has the air moving. */
    get wind() {
      return wind
    },
    /** The blow landed at this spot of the painting. */
    stir(x: number, y: number, power: number) {
      spark.value.x = x
      spark.value.y = y
      hit = Math.min(0.6, 0.3 + 0.4 * power)
      if (power < force * Math.exp(-2.6 * age)) return
      ring.value.set(x, y, 0, 0)
      age = 0
      force = Math.min(1.5, power)
      wind = Math.max(wind, force)
    },
    choose(venue: Arena, painting: T.Texture<HTMLImageElement>, map: T.Texture) {
      const nature = natures[venue]
      view.value = blur.value = painting
      life.value = map
      const grid = map.image as { width: number; height: number }
      fine.value.set(grid.width, grid.height)
      wide.value = painting.image.width / painting.image.height
      drift.value.set(...nature.drift)
      breath.value = nature.breath
      horizon.value = nature.horizon
      swell.value = nature.swell
      sway.value.set(...nature.sway)
      flutter.value = nature.flutter
      hush.value = venue === 'neon' ? 1 : 0
      spark.value.z = hit = 0
      age = 9
      force = wind = 0
    },
    update(dt: number, awake: boolean) {
      on.value = awake ? 1 : 0
      age += dt
      // Down in three pictures and back over a quarter of a second, never a blink.
      spark.value.z += (hit - spark.value.z) * (1 - Math.exp(-(hit > spark.value.z ? 26 : 9) * dt))
      hit *= Math.exp(-4.2 * dt)
      wind *= Math.exp(-1.25 * dt)
      gust.value = wind
      ring.value.z = 0.06 + 1.25 * age - 0.2 * Math.min(1, age) ** 2
      ring.value.w = age < 2.2 ? force * Math.exp(-2.1 * age) * Math.min(1, age * 14) : 0
      // A neon tube dips now and then by itself, and after a blow for sure.
      // It sits right behind two fighters, so it never goes out and never strobes.
      const t = evening.clock.value,
        turn = Math.floor(t / 11),
        chance = Math.abs(Math.sin(turn * 127.1) * 43758.5453) % 1,
        since = t - turn * 11 - chance * 8
      const dip = (x: number) => (x < 0 ? 0 : x < 0.07 ? 1 : Math.max(0, 1 - (x - 0.07) / 0.3))
      const own = chance > 0.35 ? 0.26 * dip(since) + 0.14 * dip(since - 0.6) : 0
      buzz.value = awake
        ? (1 + 0.035 * Math.sin(t * 9)) * (1 - Math.max(own, 0.36 * Math.min(1, force) * dip(age - 0.12)))
        : 1
    },
  }
}
export type Living = ReturnType<typeof living>
