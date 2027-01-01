import * as T from 'three/webgpu'
import {
  attribute,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  float,
  mat3,
  materialColor,
  mix,
  modelWorldMatrix,
  positionGeometry,
  positionLocal,
  smoothstep,
  texture,
  uniform,
  uniformArray,
  varyingProperty,
  vertexColor,
  vec2,
  vec3,
  vec4,
  Discard,
  Fn,
  If,
} from 'three/tsl'
import { light } from './light'

// This fixed rig fits into a 2.1 KiB block on both graphics backends.
// Fold the bind transforms into each joint once per draw. Keep the
// artwork, all four weights and the existing skinned mesh for animation.
export function skin(body: T.SkinnedMesh, material: T.MeshBasicNodeMaterial) {
  const { bones, boneInverses } = body.skeleton
  const matrices = bones.map(() => new T.Matrix4())
  const palette = uniformArray(matrices, 'mat4' as const)
  body.onBeforeRender = () => {
    for (let i = 0; i < bones.length; i++) {
      matrices[i]
        .multiplyMatrices(body.bindMatrixInverse, bones[i].matrixWorld)
        .multiply(boneInverses[i])
        .multiply(body.bindMatrix)
    }
  }
  // Each mesh has its own uniform block. The GPU pipeline still shares
  // the same shader code, but a mirror cannot reuse the first pose.
  material.customProgramCacheKey = () => 'VesperSkin:' + body.uuid
  const pose = Fn(([p, w]: any[]) => {
    const joints = attribute('skinIndex', 'uvec4')
    const weights = attribute('skinWeight', 'vec4')
    const v = vec4(p, w)
    const point = palette.element(joints.x).mul(v).mul(weights.x).toVar()
    If(weights.y.greaterThan(0), () => {
      point.addAssign(palette.element(joints.y).mul(v).mul(weights.y))
    })
    If(weights.z.add(weights.w).greaterThan(0), () => {
      point.addAssign(palette.element(joints.z).mul(v).mul(weights.z))
      point.addAssign(palette.element(joints.w).mul(v).mul(weights.w))
    })
    return point.xyz
  })
  const place = varyingProperty('vec3', 'vPlace'),
    slope = varyingProperty('vec3', 'vSlope'),
    skull = varyingProperty('float', 'vSkull')
  material.setupPosition = () => {
    const bump = attribute('relief', 'vec4')
    positionLocal.assign(pose(positionGeometry, float(1)))
    place.assign(modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz)
    slope.assign(mat3(modelWorldMatrix).mul(pose(bump.xyz, float(0))))
    skull.assign(bump.w)
    return positionLocal
  }
  // The paint already holds its own soft shading. Add only what paint cannot
  // know: which side faces away, where the sun catches an edge, and a blow.
  material.colorNode = Fn(() => {
    const ink = vertexColor().toVar()
    const paint = materialColor.rgb.mul(ink.rgb).toVar()
    // Folds, collars and the gaps between layers hold the arena's shade.
    const fold = smoothstep(0.02, 0.62, ink.a)
    const view = cameraPosition.sub(place).normalize()
    const raw = slope.normalize()
    const facing = raw.dot(view)
    // Cloth is a single sheet. Seen from behind, its relief points away.
    const n = raw.mul(facing.lessThan(0).select(float(-1), float(1))).toVar()
    const edge = float(1).sub(facing.abs())
    const lit = smoothstep(-0.34, 0.1, n.dot(light.key))
    const tone = mix(light.shade, light.day, mix(lit, lit.mul(0.45).add(0.55), skull)).mul(
      mix(light.shade.mul(0.78), vec3(1), mix(fold, fold.mul(0.55).add(0.45), skull)),
    )
    const line = smoothstep(0.38, 0.72, edge)
    const rim = light.sunColor
      .mul(smoothstep(-0.12, 0.5, n.dot(light.sun)))
      .add(light.glowColor.mul(smoothstep(0.02, 0.62, n.dot(light.glow))))
      .mul(line)
      .mul(fold)
      .mul(mix(float(0.95), float(0.55), skull))
    const gap = light.flash.sub(place)
    const reach = float(1).div(gap.dot(gap).mul(7).add(1))
    const struck = light.flashColor.mul(reach).mul(n.dot(gap.normalize()).mul(0.5).add(0.5).pow(1.6))
    return vec4(
      paint
        .mul(tone)
        .mul(struck.add(1))
        .add(rim.mul(paint.mul(0.55).add(0.45)))
        .add(struck.mul(0.2)),
      1,
    )
  })()
  const world = Fn(() => modelWorldMatrix.mul(vec4(pose(positionGeometry, float(1)), 1)).xyz)
  return { palette, world }
}
type Skin = ReturnType<typeof skin>
// The printed floor, seen through a shadow. Painting the floor's own picture a
// shade darker needs no blending, so limbs that overlap never darken twice.
export function shadow(body: T.SkinnedMesh, { world }: Skin, floor: T.Texture, radius: number) {
  const centre = uniform(new T.Vector2())
  const map = texture(floor)
  const material = new T.MeshBasicNodeMaterial({ side: T.DoubleSide, toneMapped: false })
  const spot = varyingProperty('vec2', 'vSpot')
  material.customProgramCacheKey = () => 'VesperShadow:' + body.uuid
  material.vertexNode = Fn(() => {
    const p = world().toVar()
    const flat = p.xz.add(light.cast.mul(p.y.max(0))).toVar()
    spot.assign(flat)
    return cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(flat.x, 0.0042, flat.y, 1))
  })()
  material.colorNode = Fn(() => {
    Discard(spot.length().greaterThan(radius))
    const uv = vec2(spot.x.div(radius).mul(0.5).add(0.5), float(0.5).sub(spot.y.div(radius).mul(0.5)))
    const fade = smoothstep(0.35, 1.75, spot.sub(centre).length())
    return vec4(map.sample(uv).rgb.mul(mix(vec3(0.46, 0.4, 0.58), vec3(1), fade)), 1)
  })()
  // Where two fighters overlap, the darker shadow wins.
  material.blending = T.CustomBlending
  material.blendEquation = T.MinEquation
  material.blendSrc = material.blendDst = T.OneFactor
  material.depthWrite = false
  const mesh = new T.Mesh(new T.BufferGeometry(), material)
  mesh.frustumCulled = false
  mesh.renderOrder = 0
  return { mesh, centre, map }
}
// The same body under the floor, which the deck then lets through by its gloss.
export function reflection(body: T.SkinnedMesh, { world }: Skin, paint: T.Texture, radius: number) {
  const material = new T.MeshBasicNodeMaterial({
    map: paint,
    vertexColors: true,
    side: T.DoubleSide,
    toneMapped: false,
  })
  const under = varyingProperty('vec3', 'vUnder')
  material.customProgramCacheKey = () => 'VesperGloss:' + body.uuid
  material.vertexNode = Fn(() => {
    under.assign(world().mul(vec3(1, -1, 1)))
    return cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(under, 1))
  })()
  material.colorNode = Fn(() => {
    // Only the deck is polished. Drop what would show past its rim.
    const sight = under.sub(cameraPosition)
    const floor = cameraPosition.add(sight.mul(cameraPosition.y.div(cameraPosition.y.sub(under.y))))
    Discard(floor.xz.length().greaterThan(radius).or(under.y.greaterThan(0)))
    return vec4(materialColor.rgb.mul(under.y.mul(1.7).exp()).mul(light.shade.mul(0.5).add(0.5)), 1)
  })()
  const mesh = new T.Mesh(new T.BufferGeometry(), material)
  mesh.frustumCulled = false
  mesh.renderOrder = -1.5
  return { mesh, material }
}
