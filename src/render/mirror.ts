import * as T from 'three/webgpu'
import { float, Fn, If, positionGeometry, screenUV, uniform, vec2, vec3, vec4 } from 'three/tsl'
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
/** The reflected sky at one spot of the screen. */
export const below = Fn(() => {
  const at = vec2(screenUV.x, float(1).sub(screenUV.y)).mul(2).sub(1).mul(open).toVar()
  const up = pitch.sin(),
    on = pitch.cos()
  const y = up.add(at.y.mul(on)).negate().toVar(),
    z = at.y.mul(up).sub(on).toVar()
  const away = y.mul(up).sub(z.mul(on)).max(0.05).toVar()
  const spot = vec2(at.x, y.mul(on).add(z.mul(up)))
    .div(away)
    .div(open)
    .mul(0.5)
    .add(0.5)
    .toVar()
  // The boards are never quite flat, and smear it toward the eye.
  const sum = vec3(0).toVar()
  for (const [d, k] of [
    [-0.055, 0.25],
    [0, 0.35],
    [0.06, 0.25],
    [0.14, 0.15],
  ])
    sum.addAssign(
      painted!
        .sample(spot.add(vec2(0, d)).mul(pane.zw).add(pane.xy))
        .bias(1.5)
        .rgb.mul(k),
    )
  If(light.night.greaterThan(0), () => {
    sum.assign(sum.mul(light.night.oneMinus()).add(nightfall(sum as any).mul(light.night)))
  })
  return sum.mul(light.dim)
}) as unknown as () => T.Node<'vec3'>

export function mirror(painting: any, window: T.UniformNode<'vec4', T.Vector4>) {
  painted = painting
  pane = window
  const material = new T.MeshBasicNodeMaterial({ depthWrite: false, toneMapped: false })
  // Only the part of the screen that is below the horizon.
  const top = uniform(0)
  material.vertexNode = vec4(
    positionGeometry.x.mul(2),
    positionGeometry.y.add(0.5).mul(top.add(1)).sub(1),
    // As far away as anything can be, since the fighters are already drawn.
    1,
    1,
  )
  material.colorNode = vec4(below(), 1)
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
