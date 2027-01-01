import * as T from 'three/webgpu'
import { atan, float, fract, mix, screenUV, sin, smoothstep, uniform, uv, vec2, vec3 } from 'three/tsl'
import { onAtlas } from './face'

// The evening star has no cloth of her own. Everything she wears, and all of
// her hair, is a window onto the same sky: the last warm light at the hem,
// violet at the waist, and above it a night whose stars stay where they are
// while she moves across them.
export const evening = {
  // How far into the night it is. 0 is the last of the sunset, 1 the small hours.
  hour: uniform(0),
  clock: uniform(0),
  // How bright she is over the five places on the way to hers. 0 is not there.
  omen: uniform(0),
  // Width over height of the picture, so that stars stay round.
  aspect: uniform(1),
}
const { hour, clock, aspect } = evening
// What the sky wears at each height, in metres from the floor.
const hem = vec3(1, 0.68, 0.43),
  rose = vec3(0.95, 0.4, 0.56),
  dusk = vec3(0.47, 0.26, 0.76),
  deep = vec3(0.17, 0.15, 0.52),
  night = vec3(0.075, 0.08, 0.3)
type N = T.Node<'vec3'>
export function sky(height: T.Node<'float'>): N {
  // The dark comes down from the top.
  const h = height.add(hour.mul(0.6)) as T.Node<'float'>
  const low = mix(hem, rose, smoothstep(0.08, 0.5, h)) as N
  const mid = mix(low, dusk, smoothstep(0.42, 0.92, h)) as N
  return mix(mix(mid, deep, smoothstep(0.86, 1.24, h)), night, smoothstep(1.2, 1.66, h)) as N
}
// One star at most in each square of a grid that belongs to the picture.
function stars(cells: number, share: number, size: number) {
  const at = screenUV.mul(vec2(aspect, 1)).mul(cells).toVar()
  const cell = at.floor().toVar()
  const luck = fract(sin(cell.dot(vec2(12.9898, 78.233))).mul(43758.5453)).toVar()
  const spot = vec2(fract(luck.mul(57.31)), fract(luck.mul(131.7)))
    .mul(0.56)
    .add(0.22)
  const away = fract(at).sub(spot).length()
  const twinkle = sin(clock.mul(luck.mul(2.6).add(1.1)).add(luck.mul(40)))
    .mul(0.28)
    .add(0.72)
  return smoothstep(float(size).mul(luck.mul(0.5).add(0.75)), float(0), away)
    .mul(twinkle)
    .mul(luck.greaterThan(1 - share).select(float(1), float(0)))
}
// Any painting, seen by night. Its darks fall to indigo and what shone in the
// sun is left silver. Only the brightest lamps keep a little of their warmth.
export function nightfall(paint: N): N {
  const shine = paint.dot(vec3(0.3, 0.52, 0.18)).toVar()
  const pale = mix(
    vec3(0.028, 0.03, 0.115),
    vec3(0.4, 0.42, 0.86),
    shine.mul(shine).mul(0.55).add(shine.mul(0.45)),
  )
  return pale.add(paint.mul(smoothstep(0.66, 1, shine)).mul(0.34)) as N
}
// One star over a painting, `away` from its middle in units of the sky's height.
export function beacon(away: T.Node<'vec2'>): N {
  const near = away.abs().toVar()
  const r = away.length().toVar()
  const pulse = sin(clock.mul(1.7)).mul(0.1).add(0.95)
  const core = smoothstep(0.0062, 0.0022, r)
  const halo = float(0.00021).div(r.mul(r).add(0.00042)).sub(0.012).max(0)
  // Four thin points, the long way down.
  const rays = smoothstep(0.0019, 0, near.x)
    .mul(smoothstep(0.062, 0, near.y))
    .add(smoothstep(0.0019, 0, near.y).mul(smoothstep(0.038, 0, near.x)))
  return vec3(1, 0.93, 0.78)
    .mul(core.add(rays.mul(0.7)))
    .add(vec3(1, 0.74, 0.52).mul(halo))
    .mul(pulse) as N
}
// A night held open for hours. `at` is a spot on the panorama, in units of its
// height, with the one star that stays still at the origin.
export function trails(at: T.Node<'vec2'>): N {
  const r = at.length().mul(43).toVar()
  const ring = r.floor().toVar()
  const luck = fract(sin(ring.mul(78.233)).mul(43758.5453)).toVar()
  const other = fract(luck.mul(57.31)).toVar()
  const turn = atan(at.y, at.x)
    .div(2 * Math.PI)
    .add(clock.mul(0.0052))
    .mul(other.mul(4).floor().add(3))
    .add(luck.mul(7))
  const run = fract(turn),
    span = other.mul(0.4).add(0.16)
  // Each arc brightens toward the star that is drawing it.
  const arc = smoothstep(0, span, run).mul(run.lessThan(span).select(float(1), float(0)))
  const thin = smoothstep(0.15, 0.03, fract(r).sub(0.5).abs())
  const tint = mix(vec3(0.62, 0.62, 1), vec3(1, 0.83, 0.58), luck)
  return tint.mul(arc.mul(thin).mul(luck.mul(0.6).add(0.4))) as N
}
const skull = vec2(onAtlas(512), onAtlas(560))
// Colours one pixel of her. `veil` holds how much of that spot is cloth, boot
// and enamel, and how high it sits before she bends. `tone` is the light on
// painted skin and metal, and `glow` the light on the sky she wears.
export function weave(paint: any, veil: any, tone: any, glow: any) {
  const at = uv().toVar()
  const wear = veil.x,
    height = veil.w
  const top = paint.r.max(paint.g).max(paint.b).toVar()
  // Hair is a strip of the painting, and the dark border around the face.
  const strip = at.x.lessThan(0.5).and(at.y.greaterThan(0.5)).and(at.y.lessThan(0.75))
  const crown = at.x
    .lessThan(0.5)
    .and(at.y.lessThan(0.5))
    .select(smoothstep(0.92, 1.06, at.sub(skull).div(vec2(0.205, 0.262)).length()), float(0))
    .mul(smoothstep(0.52, 0.34, top))
  const mane = strip.select(float(1), crown).toVar()
  // Whatever was violet or enamel on her is gold.
  const violet = smoothstep(0.1, 0.34, paint.r.min(paint.b).sub(paint.g)).toVar()
  const trim = violet.max(veil.z).mul(float(1).sub(mane)).toVar()
  const gild = vec3(1, 0.7, 0.35).mul(top.mul(0.62).add(0.4))
  const cloth = wear.max(mane).toVar()
  // Her hair holds a whole evening between the crown and the tips.
  const up = mix(height, height.sub(0.96).mul(2.1), mane).toVar()
  const field = (sky(up) as any).toVar()
  field.addAssign(
    vec3(1, 0.96, 0.86)
      .mul(stars(26, 0.3, 0.12).add(stars(61, 0.24, 0.16).mul(0.7)))
      .mul(smoothstep(0.55, 1.1, up.add(hour.mul(0.8)))),
  )
  // Below the horizon is the dark land, and the last light runs along its edge.
  const shin = smoothstep(0.45, 0.75, veil.y).toVar()
  const ridge = smoothstep(0.36, 0.3, height).mul(shin)
  const line = smoothstep(0.035, 0.012, height.sub(0.345).abs()).mul(shin)
  field.assign(mix(mix(field, vec3(0.2, 0.09, 0.27), ridge), vec3(1, 0.83, 0.5), line))
  // Strands, seams and folds stay readable as a change of light.
  const relief = strip.select(top.mul(1.5).add(0.72), float(1))
  const shine = glow
    .dot(vec3(0.34, 0.34, 0.32))
    .mul(0.66)
    .add(0.36)
  const bare = mix(paint.mul(vec3(0.98, 0.98, 1.05)), gild, violet.mul(float(1).sub(wear))).mul(tone)
  const worn = mix(field.mul(shine).mul(relief), gild.mul(shine), trim.mul(wear))
  return mix(bare, worn, cloth)
}
