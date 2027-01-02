import * as T from 'three/webgpu'
import {
  float,
  Fn,
  fract,
  If,
  mix,
  screenCoordinate,
  smoothstep,
  texture,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
} from 'three/tsl'
import type { Arena } from '../arenas'

// What happens to a picture between the stage and the glass. The scene is drawn
// with room above white, so that a spark can be brighter than paper. Whatever
// is that bright bleeds a little light into its surroundings, every arena is
// given its own colour of shadow and of sun, and the blows that decide a round
// are allowed to shake the lens.
type Mood = {
  /** What the darks and the lights lean toward. */
  shadow: [number, number, number]
  sun: [number, number, number]
  /** How steep the middle of the curve is, and how much colour survives it. */
  contrast: number
  colour: number
  /** How much light bleeds. */
  glow: number
}
const moods: Record<Arena, Mood> = {
  panorama: { shadow: [0.9, 0.88, 1.1], sun: [1.05, 1, 0.95], contrast: 0.24, colour: 1.05, glow: 0.85 },
  shrine: { shadow: [0.84, 0.9, 1.14], sun: [1.02, 1, 1.03], contrast: 0.22, colour: 1.06, glow: 1.15 },
  neon: { shadow: [0.84, 0.92, 1.14], sun: [1.02, 1.02, 1.04], contrast: 0.3, colour: 1.08, glow: 1.3 },
  summit: { shadow: [0.88, 0.95, 1.1], sun: [1.03, 1.01, 0.97], contrast: 0.17, colour: 1.08, glow: 0.7 },
  tide: { shadow: [0.9, 0.92, 1.06], sun: [1.06, 1.01, 0.93], contrast: 0.23, colour: 1.06, glow: 1 },
  evenfall: {
    shadow: [0.88, 0.86, 1.14],
    sun: [1.06, 0.99, 0.98],
    contrast: 0.26,
    colour: 1.08,
    glow: 1.2,
  },
}
type Node3 = T.Node<'vec3'>
// Six places inside a pixel, spread so that an edge at any slope meets them all.
const around: [number, number][] = [
  [-0.46, 0.15],
  [0.46, -0.15],
  [0.15, 0.46],
  [-0.15, -0.46],
  [0.27, 0.27],
  [-0.27, -0.27],
]
const shine = (c: Node3) => c.dot(vec3(0.299, 0.587, 0.114))

/** Everything the rest of the game may turn while a fight is on. */
export const lensing = {
  /** Where a blow landed on the glass, and how hard it pushes outward from there. */
  centre: uniform(new T.Vector2(0.5, 0.5)),
  push: uniform(0),
  /** A drawing of the moment: two colours and nothing between them. */
  ink: uniform(0),
  dark: uniform(new T.Color(0.05, 0.02, 0.1)),
  pale: uniform(new T.Color(1, 0.96, 0.9)),
  /** How far the corners are down. */
  iris: uniform(0),
}

function pass(name: string, colour: () => T.Node<'vec4'>) {
  const material = new T.NodeMaterial()
  material.name = name
  material.fragmentNode = Fn(colour)()
  material.depthTest = material.depthWrite = false
  material.fog = false
  const quad = new T.QuadMesh(material)
  quad.name = name
  return quad
}
const buffer = () => {
  const target = new T.RenderTarget(2, 2, { type: T.HalfFloatType, depthBuffer: false })
  target.texture.generateMipmaps = false
  return target
}

export function finish(samples: number, steps: number) {
  const scene = new T.RenderTarget(2, 2, { type: T.HalfFloatType, samples, depthBuffer: true })
  scene.texture.generateMipmaps = false
  // Four samples to a pixel are only ever needed on the chip.
  scene.storeMultisampledColorBuffer = scene.storeMultisampledDepthBuffer = false
  const down = Array.from({ length: steps }, buffer),
    up = Array.from({ length: steps - 1 }, buffer)
  const grain = down.map(() => uniform(new T.Vector2(1, 1)))
  const fine = uniform(new T.Vector2(1, 1))
  const knee = uniform(1),
    glow = uniform(1),
    bleed = uniform(1),
    steady = uniform(samples ? 0 : 1),
    shadow = uniform(new T.Vector3(1, 1, 1)),
    sun = uniform(new T.Vector3(1, 1, 1)),
    contrast = uniform(0),
    colour = uniform(1),
    wide = uniform(1)

  // Four soft taps cover a square of sixteen pixels. The brightest of them is
  // held back, or one hot pixel would flicker across half the screen.
  const first = pass('Gather', () => {
    const map = texture(scene.texture)
    const at = uv().toVar()
    const sum = vec4(0).toVar()
    for (const [x, y] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      const c = (map.sample(at.add(fine.mul(vec2(x, y)))).rgb as any).min(vec3(8)).toVar()
      const peak = c.r.max(c.g).max(c.b).toVar()
      // Only what is brighter than the painting itself can be.
      const over = peak.sub(knee).max(0)
      const part = over.mul(over).div(over.add(0.22)).div(peak.max(0.0001))
      const calm = float(1).div(peak.add(1))
      sum.addAssign(vec4(c.mul(part).mul(calm), calm))
    }
    return vec4(sum.rgb.div(sum.a), 1)
  })
  const sinks = down.slice(1).map((_, i) =>
    pass('Sink ' + i, () => {
      const map = texture(down[i].texture),
        d = grain[i]
      const at = uv().toVar()
      const c = map.sample(at).rgb.mul(4).toVar()
      for (const [x, y] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ])
        c.addAssign(map.sample(at.add(d.mul(vec2(x, y)))).rgb)
      return vec4(c.div(8), 1)
    }),
  )
  // On the way back up each step is laid over the one below it, a little wider.
  const rises = up.map((_, i) =>
    pass('Rise ' + i, () => {
      const broad = texture(i === steps - 2 ? down[steps - 1].texture : up[i + 1].texture),
        near = texture(down[i].texture),
        d = grain[i + 1]
      const at = uv().toVar()
      const c = vec3(0).toVar()
      for (const [x, y, k] of [
        [-1, 0, 2],
        [1, 0, 2],
        [0, -1, 2],
        [0, 1, 2],
        [-1, -1, 1],
        [1, -1, 1],
        [-1, 1, 1],
        [1, 1, 1],
      ])
        c.addAssign(broad.sample(at.add(d.mul(vec2(x, y)))).rgb.mul(k))
      c.addAssign(broad.sample(at).rgb.mul(4))
      return vec4(c.div(16).mul(0.94).add(near.sample(at).rgb), 1)
    }),
  )
  const last = pass('Finish', () => {
    const map = texture(scene.texture),
      halo = texture(up[0].texture)
    const at = uv().toVar()
    const { centre, push, ink, dark, pale, iris } = lensing
    const grit = fract(
      fract(screenCoordinate.x.mul(0.06711056).add(screenCoordinate.y.mul(0.00583715))).mul(52.9829189),
    ).toVar()
    const c = vec3(0).toVar()
    If(push.greaterThan(0.002), () => {
      // The glass is struck: every colour runs outward at its own speed.
      const away = at.sub(centre).toVar()
      const far = smoothstep(0.04, 0.75, away.mul(vec2(wide, 1)).length())
        .mul(push)
        .toVar()
      // Six looks around the pixel also smooth the edges near the blow, where
      // nothing runs yet, on screens that have no other smoothing.
      const part = fine.mul(steady.greaterThan(0).select(1, 0)).toVar()
      const sum = vec3(0).toVar()
      for (let i = 0; i < 6; i++) {
        const k = float(i).add(grit).div(6).mul(far).toVar()
        const from = at.add(part.mul(vec2(...around[i]))).toVar()
        const red = map.sample(from.sub(away.mul(k.mul(0.19)))),
          mid = map.sample(from.sub(away.mul(k.mul(0.15)))),
          blue = map.sample(from.sub(away.mul(k.mul(0.11))))
        sum.addAssign(vec3(red.r, mid.g, blue.b))
      }
      c.assign(sum.div(6))
    })
      .ElseIf(steady.greaterThan(0), () => {
        // One sample to a pixel leaves every shoulder a flight of stairs. Feel
        // for the slope of an edge at the four corners of the pixel, and where
        // there is one, draw the colour out along it.
        const see = (x: number, y: number) =>
          shine((map.sample(at.add(fine.mul(vec2(x, y)))).rgb as any).min(1))
        const a = see(-0.5, -0.5).toVar(),
          b = see(0.5, -0.5).toVar(),
          d = see(-0.5, 0.5).toVar(),
          e = see(0.5, 0.5).toVar()
        c.assign(map.sample(at).rgb)
        const own = shine((c as any).min(1)).toVar()
        const low = a.min(b).min(d.min(e)).min(own).toVar(),
          high = a.max(b).max(d.max(e)).max(own).toVar()
        If(high.sub(low).greaterThan(high.mul(0.11).max(0.045)), () => {
          const way = vec2(d.add(e).sub(a).sub(b), a.add(d).sub(b).sub(e)).toVar()
          const rest = a.add(b).add(d).add(e).mul(0.03).max(0.008)
          way.assign(way.div(way.x.abs().min(way.y.abs()).add(rest)).clamp(-6, 6).mul(fine))
          const close = map
            .sample(at.sub(way.mul(1 / 6)))
            .rgb.add(map.sample(at.add(way.mul(1 / 6))).rgb)
            .mul(0.5)
            .toVar()
          const broad = close
            .mul(0.5)
            .add(
              map
                .sample(at.sub(way.mul(0.5)))
                .rgb.add(map.sample(at.add(way.mul(0.5))).rgb)
                .mul(0.25),
            )
            .toVar()
          const k = shine((broad as any).min(1)).toVar()
          // Reaching that far found something that isn't this edge. Stay close.
          c.assign(mix(broad, close, k.lessThan(low).or(k.greaterThan(high)).select(1, 0)))
        })
      })
      .Else(() => {
        c.assign(map.sample(at).rgb)
      })
    If(bleed.greaterThan(0), () => {
      c.addAssign(halo.sample(at).rgb.mul(glow).mul(bleed))
    })
    // Light above white keeps its colour on the way down and only then pales.
    const peak = c.r.max(c.g).max(c.b).max(0.0001).toVar()
    If(peak.greaterThan(0.84), () => {
      const held = float(1).sub(peak.sub(0.84).div(-0.16).exp().mul(0.16)).toVar()
      c.mulAssign(held.div(peak))
      c.assign(mix(c, vec3(held), smoothstep(1.05, 3.2, peak).mul(0.72)))
    })
    const l = shine(c as any).toVar()
    c.assign(mix(vec3(l), c, colour))
    c.mulAssign(mix(shadow, sun, smoothstep(0.08, 0.78, l)))
    c.assign(c.clamp(0, 1))
    c.assign(mix(c, c.mul(c).mul(c.mul(-2).add(3)), contrast))
    // The page is paper and a body is ink, with a thin edge of light on it.
    If(ink.greaterThan(0), () => {
      c.assign(mix(c, mix(dark, pale, smoothstep(0.1, 0.94, shine(c as any))), ink))
    })
    const corner = at.sub(0.5).mul(vec2(1, 0.94)).length()
    c.mulAssign(
      mix(
        vec3(1),
        mix(vec3(0.66, 0.6, 0.78), vec3(0.2, 0.16, 0.3), iris),
        smoothstep(float(0.4).sub(iris.mul(0.2)), 0.82, corner),
      ),
    )
    // A little unevenness, finer than one step of the screen, hides the steps.
    return vec4(c.add(grit.sub(0.5).div(255)), 1)
  })
  const size = new T.Vector2()
  let w = 0,
    h = 0
  function fit(gl: T.WebGPURenderer) {
    gl.getDrawingBufferSize(size)
    if (size.x === w && size.y === h) return
    w = size.x
    h = size.y
    scene.setSize(w, h)
    fine.value.set(1 / w, 1 / h)
    wide.value = w / h
    let x = w / 4,
      y = h / 4
    for (let i = 0; i < steps; i++) {
      const a = Math.max(2, Math.ceil(x)),
        b = Math.max(2, Math.ceil(y))
      down[i].setSize(a, b)
      up[i]?.setSize(a, b)
      grain[i].value.set(1 / a, 1 / b)
      x /= 2
      y /= 2
    }
  }
  return {
    mood(arena: Arena) {
      const m = moods[arena]
      shadow.value.set(...m.shadow)
      sun.value.set(...m.sun)
      contrast.value = m.contrast
      colour.value = m.colour
      glow.value = m.glow
    },
    /** Light that bleeds costs a handful of small passes. Zero costs nothing. */
    bleed,
    /** Smoothing by eye, for a screen that is drawn with one sample to a pixel. */
    steady,
    alone: !samples,
    render(gl: T.WebGPURenderer, stage: T.Scene, camera: T.Camera) {
      fit(gl)
      gl.setRenderTarget(scene)
      gl.render(stage, camera)
      if (bleed.value) {
        gl.setRenderTarget(down[0])
        first.render(gl)
        sinks.forEach((quad, i) => {
          gl.setRenderTarget(down[i + 1])
          quad.render(gl)
        })
        for (let i = steps - 2; i >= 0; i--) {
          gl.setRenderTarget(up[i])
          rises[i].render(gl)
        }
      }
      gl.setRenderTarget(null)
      last.render(gl)
    },
    dispose() {
      for (const target of [scene, ...down, ...up]) target.dispose()
    },
  }
}
export type Finish = ReturnType<typeof finish>
