import * as T from 'three/webgpu'
import { float, Fn, If, positionGeometry, screenUV, uniform, varying, vec2, vec3, vec4 } from 'three/tsl'
import { nightfall } from './evening'
import { light } from './light'

// What a polished floor sees: the sky again, upside down. It is laid under the
// deck first, the fighters' reflections are drawn over it, and the deck then
// lets through as much of both as its lacquer would.
const pitch = uniform(0),
  // Half the height and half the width of the view, a metre from the lens.
  open = uniform(new T.Vector2(1, 1))
let painted: { sample: (at: any) => any } | null = null
let pane: T.UniformNode<'vec4', T.Vector4>
type Spot = T.Node<'vec3'>
// Across, up, and how far away: the first two divided by the last are where
// the reflected ray meets the painting. All three run straight across a
// screen, so the big pane works them out at its corners only.
const ray = (at: any): Spot => {
  const up = pitch.sin(),
    on = pitch.cos()
  const y = up.add(at.y.mul(on)).negate(),
    z = at.y.mul(up).sub(on)
  return vec3(at.x, y.mul(on).add(z.mul(up)), y.mul(up).sub(z.mul(on))) as any
}
const look = (way: any, taps: number[][]) => {
  const spot = way.xy.div(way.z.max(0.05)).div(open).mul(0.5).add(0.5).toVar()
  // The boards are never quite flat, and smear it toward the eye.
  const sum = vec3(0).toVar()
  for (const [d, k, blur] of taps)
    sum.addAssign(
      painted!
        .sample(spot.add(vec2(0, d)).mul(pane.zw).add(pane.xy))
        .bias(blur)
        .rgb.mul(k),
    )
  If(light.night.greaterThan(0), () => {
    sum.assign(sum.mul(light.night.oneMinus()).add(nightfall(sum as any).mul(light.night)))
  })
  return sum.mul(light.dim)
}
/** The reflected sky at one spot of the screen, for a body that fades into it. */
export const below = Fn(() => {
  const at = vec2(screenUV.x, float(1).sub(screenUV.y)).mul(2).sub(1).mul(open)
  return look(ray(at).toVar(), [[0.02, 1, 3]])
}) as unknown as () => T.Node<'vec3'>

export function mirror(painting: any, window: T.UniformNode<'vec4', T.Vector4>) {
  painted = painting
  pane = window
  const material = new T.MeshBasicNodeMaterial({ depthWrite: false, toneMapped: false })
  // Only the part of the screen that is below the horizon.
  const top = uniform(0)
  const at = vec2(positionGeometry.x.mul(2), positionGeometry.y.add(0.5).mul(top.add(1)).sub(1))
  // As far away as anything can be, since the fighters are already drawn.
  material.vertexNode = vec4(at, 1, 1)
  const way = varying(ray(at.mul(open)))
  material.colorNode = Fn(() =>
    vec4(
      look(way, [
        [-0.03, 0.55, 2.1],
        [0.085, 0.45, 2.3],
      ]),
      1,
    ),
  )()
  const mesh = new T.Mesh(new T.PlaneGeometry(1, 1), material)
  mesh.frustumCulled = false
  mesh.renderOrder = -3
  return {
    mesh,
    aim(camera: T.PerspectiveCamera, rise: number) {
      pitch.value = Math.asin(rise)
      const half = Math.tan((camera.fov * Math.PI) / 360)
      open.value.set(half * camera.aspect, half)
      top.value = Math.min(1, Math.max(-0.9, -Math.tan(pitch.value) / half + 0.05))
    },
  }
}
