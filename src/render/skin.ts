import * as T from 'three/webgpu'
import {
  attribute,
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  float,
  materialColor,
  materialReference,
  mix,
  modelWorldMatrix,
  positionGeometry,
  positionLocal,
  smoothstep,
  texture,
  uniform,
  uniformArray,
  varyingProperty,
  vec2,
  vec3,
  vec4,
  Discard,
  dFdx,
  dFdy,
  Fn,
  If,
  uv,
} from 'three/tsl'
import { light } from './light'
import { below } from './mirror'
import { brow, mouthOf, onAtlas, slide, eyes, lips } from './face'
import type { Look } from './face'
import { sky, weave } from './evening'
import type { Identity } from '../sim/moves.ts'

// The part of a fighter that changes her mind. Two windows in the painting, one
// over the eyes and one over the mouth, can show a picture from a second sheet.
export function mask(id: Identity, sheet: T.Texture) {
  const windows = [brow, mouthOf(id)].map((home) => ({ home, pick: uniform(new T.Vector3()) }))
  const wear = ([lid, mouth]: Look) => {
    windows[0].pick.value.set(...slide(id, 'eyes', eyes.indexOf(lid)))
    windows[1].pick.value.set(...slide(id, 'lips', lips.indexOf(mouth)))
  }
  // Most pixels of a body are not a face. They only pay for two comparisons.
  const paint = (color: T.Node<'vec3'>) => {
    const at = uv().toVar(),
      across = dFdx(at).toVar(),
      down = dFdy(at).toVar()
    for (const { home, pick } of windows) {
      const from = at.sub(vec2(onAtlas(home.x), onAtlas(home.y))).toVar()
      const inside = from.x
        .greaterThan(0)
        .and(from.y.greaterThan(0))
        .and(from.x.lessThan(onAtlas(home.w)))
        .and(from.y.lessThan(onAtlas(home.h)))
      If(inside.and(pick.z.greaterThan(0)), () => {
        // The sheet under it has been lit by whatever makes her glow. So is this.
        const other = texture(sheet, at.add(pick.xy)).grad(across, down)
        const lit = other.rgb.mul(materialReference('color', 'color') as any)
        ;(color as any).assign(mix(color, lit, other.a))
      })
    }
  }
  return { wear, paint }
}
export type Mask = ReturnType<typeof mask>

// A dye repaints the sheet as well as the cloth under it, or a jade jacket keeps
// its orange flames. Color alone gives way: light and dark stay as painted, so a
// flame still has a bright heart. Grey, white and black art is left as it is.
export type Dye = T.UniformNode<'vec4', T.Vector4>
// What takes one carries a negative sign (see `model.ts`).
const takes = (bump: T.Node<'vec4'>) => bump.w.lessThan(0).select(float(1), float(0))
const repaint = (paint: any, cloth: any, dye: Dye) => {
  If(cloth.mul(dye.w).greaterThan(0.01), () => {
    const high = paint.r.max(paint.g).max(paint.b).toVar(),
      low = paint.r.min(paint.g).min(paint.b)
    const rich = smoothstep(0.22, 0.46, high.sub(low).div(high.max(0.01)))
    const light = paint.dot(vec3(0.3, 0.59, 0.11)).toVar()
    const fresh = mix(
      dye.xyz.mul(smoothstep(-0.12, 0.5, light)),
      vec3(1),
      smoothstep(0.48, 1, light).mul(0.72),
    )
    paint.assign(mix(paint, fresh, rich.mul(cloth)))
  })
}

// This fixed rig fits into a 2.1 KiB block on both graphics backends.
// Fold the bind transforms into each joint once per draw. Keep the
// artwork, all four weights and the existing skinned mesh for animation.
// `veiled` is a body whose cloth is the evening sky.
export function skin(
  body: T.SkinnedMesh,
  material: T.MeshBasicNodeMaterial,
  face: Mask | null,
  dye: Dye,
  veiled = false,
) {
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
  // One blended transform serves the position and the relief alike.
  const bent = Fn(() => {
    const joints = attribute('skinIndex', 'uvec4')
    const weights = attribute('skinWeight', 'vec4')
    const joint = (n: any, share: any) => palette.element(n).mul(share as any) as any
    const blend = joint(joints.x, weights.x).toVar()
    If(weights.y.greaterThan(0), () => {
      blend.addAssign(joint(joints.y, weights.y))
    })
    If(weights.z.add(weights.w).greaterThan(0), () => {
      blend.addAssign(joint(joints.z, weights.z))
      blend.addAssign(joint(joints.w, weights.w))
    })
    return blend
  })
  const pose = bent as unknown as () => any
  // Blending two transforms cuts straight across a bent elbow or knee, and a
  // bare arm ends in a stump. Keep each point there as far from the joint as it
  // was drawn. Each of these joints knows where it sits and what it hangs from.
  const hinges = uniformArray(
    bones.map((bone, i) => {
      const home = new T.Matrix4().multiplyMatrices(boneInverses[i], body.bindMatrix).invert().elements
      const hangs = /Lower(Arm|Leg)$/.test(bone.name) ? bones.indexOf(bone.parent as T.Bone) : -1
      return new T.Vector4(home[12], home[13], home[14], hangs)
    }),
    'vec4' as const,
  )
  const put = (bend: any) => {
    const at = bend.mul(vec4(positionGeometry, 1)).xyz.toVar()
    If(attribute('skinWeight', 'vec4').y.greaterThan(0), () => {
      const joints = attribute('skinIndex', 'uvec4')
      const hinge = hinges.element(joints.x as any).toVar() as any
      If(hinge.w.notEqual(float(joints.y as any)), () => {
        hinge.assign(hinges.element(joints.y as any))
        If(hinge.w.notEqual(float(joints.x as any)), () => {
          hinge.w.assign(-1)
        })
      })
      If(hinge.w.greaterThanEqual(0), () => {
        const centre = (palette.element(hinge.w.toInt()) as any).mul(vec4(hinge.xyz, 1)).xyz.toVar()
        const arm = at.sub(centre).toVar()
        const drawn = positionGeometry.sub(hinge.xyz).length()
        at.assign(centre.add(arm.mul(drawn.div(arm.length().max(0.001)).clamp(1, 2.5))))
      })
    })
    return at
  }
  // The paint already holds its own soft shading. Add only what paint cannot
  // know: which side faces away, where the sun catches an edge, and a blow.
  // There are more vertices on a fighter than a phone can tell apart, so all of
  // it is worked out there. A pixel reads the paint and blends three colours.
  const cast = varyingProperty('vec3', 'vCast'),
    trim = varyingProperty('vec3', 'vTrim'),
    blow = varyingProperty('vec3', 'vBlow'),
    // Which way the skin faces: the lens, the key light, how soft to be, and
    // whether it takes a dye.
    edge = varyingProperty('vec4', 'vEdge'),
    veil = varyingProperty('vec4', 'vVeil'),
    glow = varyingProperty('vec3', 'vGlow')
  material.setupPosition = () => {
    const bump = attribute('relief', 'vec4')
    const ink = attribute('color', 'vec4')
    const skull = bump.w.abs()
    const bend = pose().toVar()
    positionLocal.assign(put(bend))
    const place = modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz.toVar()
    const raw = vec4(modelWorldMatrix.mul(bend.mul(vec4(bump.xyz, 0)) as T.Node<'vec4'>))
      .xyz.normalize()
      .toVar()
    // Folds, collars and the gaps between layers hold the arena's shade.
    const fold = smoothstep(0.02, 0.62, ink.a).toVar()
    const look = cameraPosition.sub(place).normalize().toVar()
    const facing = raw.dot(look).toVar()
    // A light straight behind her spills round every edge, not only the top one.
    const spill = light.sun.dot(look).negate().max(0).mul(0.3).toVar()
    // Cloth is a single sheet. Seen from behind, its relief points away.
    const n = raw.mul(facing.lessThan(-0.12).select(float(-1), float(1))).toVar()
    const tone = mix(light.shade.mul(0.74), vec3(1), mix(fold, fold.mul(0.55).add(0.45), skull)).toVar()
    const gap = light.flash.sub(place).toVar()
    const struck = light.flashColor
      .mul(n.dot(gap.normalize()).mul(0.5).add(0.5).pow(1.6))
      .div(gap.dot(gap).mul(7).add(1))
      // A face this bright has no features left. It takes less of the light.
      .mul(skull.mul(-0.62).add(1))
      .toVar()
    // So does the hand that did it, or there would be no hand.
    struck.divAssign(struck.r.max(struck.g).max(struck.b).mul(0.55).add(1))
    cast.assign(tone.mul(struck.add(1)).mul(ink.rgb))
    blow.assign(struck.mul(0.2))
    trim.assign(
      light.sunColor
        .mul(smoothstep(-0.12, 0.5, n.dot(light.sun).add(spill)))
        .add(light.glowColor.mul(smoothstep(0.02, 0.62, n.dot(light.glow))))
        .mul(fold)
        .mul(mix(float(0.95), float(0.55), skull)),
    )
    edge.assign(vec4(facing, n.dot(light.key), skull, takes(bump)))
    if (veiled) {
      // How light a panel was only matters here, so a pixel gets its height.
      const wear = attribute('veil', 'vec4')
      veil.assign(vec4(wear.xyz, positionGeometry.y))
      const lit = smoothstep(-0.34, 0.1, n.dot(light.key))
      glow.assign(
        tone
          .mul(mix(light.shade, light.day, lit))
          .mul(struck.add(1))
          .mul(smoothstep(0.1, 0.72, wear.w).mul(0.34).add(0.88)),
      )
    }
    return positionLocal
  }
  material.colorNode = Fn(() => {
    const paint = materialColor.rgb.toVar()
    face?.paint(paint)
    if (!veiled) repaint(paint, edge.w, dye)
    // White cloth has nowhere left to go when the light finds it, and turns into
    // a hole in the picture. Keep some of it back, so a fold still has a shape.
    // Most of her colour is in the cloth itself and not in the sheet over it.
    const tone = paint.mul(cast).toVar()
    const white = smoothstep(0.5, 0.86, tone.r.min(tone.g).min(tone.b)).mul(edge.z.oneMinus()).toVar()
    paint.mulAssign(white.mul(-0.13).add(1))
    // Black cloth gives back nothing but its edge, so its edge has to be drawn
    // for it, or the night takes the leg.
    const dark = smoothstep(0.08, 0.3, tone.r.max(tone.g).max(tone.b))
      .oneMinus()
      .mul(edge.z.oneMinus())
      .toVar()
    const rim = trim
      .mul(
        smoothstep(
          float(0.38).sub(dark.mul(0.14)),
          float(0.72).sub(dark.mul(0.1)),
          float(1).sub(edge.x.abs()),
        ),
      )
      .mul(white.mul(-0.42).add(1))
      .toVar()
    // Two tones with a quick step between them, as it is painted. A face keeps a
    // wide and gentle one.
    const soft = edge.z
    const lit = smoothstep(
      mix(float(0.02), float(-0.34), soft),
      mix(float(0.27), float(0.1), soft),
      edge.y,
    ).toVar()
    // Light runs a little way into the dark and comes out warmer.
    const turn = lit.mul(lit.oneMinus()).mul(4).mul(soft.oneMinus())
    const side = mix(light.shade, light.day, mix(lit, lit.mul(0.45).add(0.55), soft))
      .mul(turn.mul(vec3(0.13, 0.01, -0.03)).add(1))
      .mul(cast)
      .mul(mix(float(1), smoothstep(-0.5, 0.75, edge.y).mul(0.3).add(0.74), white))
      .toVar()
    const base = (veiled ? weave(paint, veil, side, glow) : paint.mul(side)).toVar()
    return vec4(
      base
        // A bare shoulder in full sun is bright already. Its edge takes what
        // room is left, or the arm turns into a white shape.
        .add(rim.mul(paint.mul(0.3).add(0.4).add(dark.mul(0.4))).mul(base.clamp(0, 1).mul(-0.62).add(1)))
        .add(light.shade.mul(dark.mul(0.085)))
        .add(blow),
      1,
    )
  })()
  const world = Fn(() => modelWorldMatrix.mul(vec4(put(pose().toVar()), 1)).xyz)
  return { palette, world }
}
type Skin = ReturnType<typeof skin>
// The bone that moves each vertex most.
function lead(geo: T.BufferGeometry, v: number) {
  const { skinIndex, skinWeight } = geo.attributes
  let best = 0
  for (let j = 1; j < 4; j++) if (skinWeight.getComponent(v, j) > skinWeight.getComponent(v, best)) best = j
  return skinIndex.getComponent(v, best)
}
// A floor gives back hardly anything above the hip of a fighter on her feet.
export function legs(body: T.SkinnedMesh, index: T.BufferAttribute) {
  const upper = body.skeleton.bones.map((bone) => {
    let at: T.Object3D | null = bone
    while (at && at.name !== 'Spine') at = at.parent
    return !!at
  })
  const list: number[] = []
  for (let i = 0; i < index.count; i += 3) {
    const tri = [index.getX(i), index.getX(i + 1), index.getX(i + 2)]
    if (!tri.every((v) => upper[lead(body.geometry, v)])) list.push(...tri)
  }
  return new T.Uint16BufferAttribute(list, 1)
}
// A shadow is only an outline. Gather the vertices of each bone into small
// cells and keep one from each, and a quarter of the triangles draw the same one.
export function outline(geo: T.BufferGeometry, index: T.BufferAttribute, cell = 0.055) {
  const { position } = geo.attributes
  const cells = new Map<number, number>()
  const near = new Map<number, number>()
  const gather = (v: number) => {
    let kept = near.get(v)
    if (kept === undefined) {
      let key = lead(geo, v)
      for (let j = 0; j < 3; j++) key = key * 128 + Math.round(position.getComponent(v, j) / cell) + 64
      kept = cells.get(key) ?? v
      cells.set(key, kept)
      near.set(v, kept)
    }
    return kept
  }
  const list: number[] = [],
    seen = new Set<number>()
  for (let i = 0; i < index.count; i += 3) {
    const tri = [gather(index.getX(i)), gather(index.getX(i + 1)), gather(index.getX(i + 2))]
    if (tri[0] === tri[1] || tri[1] === tri[2] || tri[2] === tri[0]) continue
    const [a, b, c] = [...tri].sort((a, b) => a - b)
    const key = (a * 65536 + b) * 65536 + c
    if (seen.has(key)) continue
    seen.add(key)
    list.push(...tri)
  }
  return new T.Uint16BufferAttribute(list, 1)
}
// The printed floor, seen through a shadow. Painting the floor's own picture a
// shade darker needs no blending, so limbs that overlap never darken twice.
export function shadow(body: T.SkinnedMesh, { world }: Skin, floor: T.Texture, radius: number) {
  const centre = uniform(new T.Vector2())
  const map = texture(floor)
  const material = new T.MeshBasicNodeMaterial({ side: T.DoubleSide, toneMapped: false })
  const spot = varyingProperty('vec2', 'vSpot'),
    dark = varyingProperty('vec3', 'vDark')
  material.customProgramCacheKey = () => 'VesperShadow:' + body.uuid
  material.vertexNode = Fn(() => {
    const p = world().toVar()
    const flat = p.xz.add(light.cast.mul(p.y.max(0))).toVar()
    // Stop at the rim here, so that no pixel has to be thrown away later.
    flat.mulAssign(float(radius).div(flat.length().max(radius)))
    const [c, s] = [light.laid.x, light.laid.y]
    const print = vec2(flat.x.mul(c).sub(flat.y.mul(s)), flat.x.mul(s).add(flat.y.mul(c))).div(radius)
    spot.assign(vec2(print.x.mul(0.5).add(0.5), float(0.5).sub(print.y.mul(0.5))))
    dark.assign(mix(vec3(0.46, 0.4, 0.58), vec3(1), smoothstep(0.35, 1.75, flat.sub(centre).length())))
    return cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(flat.x, 0.0042, flat.y, 1))
  })()
  material.colorNode = vec4(map.sample(spot).rgb.mul(dark), 1)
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
export function reflection(
  body: T.SkinnedMesh,
  { world }: Skin,
  paint: T.Texture,
  radius: number,
  dye: Dye,
  veiled = false,
) {
  const material = new T.MeshBasicNodeMaterial({
    map: paint,
    vertexColors: true,
    side: T.DoubleSide,
    toneMapped: false,
  })
  const under = varyingProperty('vec3', 'vUnder'),
    cloth = varyingProperty('float', 'vCloth'),
    veil = varyingProperty('vec2', 'vDim')
  material.customProgramCacheKey = () => 'VesperGloss:' + body.uuid
  material.vertexNode = Fn(() => {
    under.assign(world().mul(vec3(1, -1, 1)))
    cloth.assign(takes(attribute('relief', 'vec4')))
    if (veiled) veil.assign(vec2(attribute('veil', 'vec4').x, positionGeometry.y))
    return cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(under, 1))
  })()
  material.colorNode = Fn(() => {
    // Only the deck is polished. Drop what would show past its rim.
    const sight = under.sub(cameraPosition)
    const floor = cameraPosition.add(sight.mul(cameraPosition.y.div(cameraPosition.y.sub(under.y))))
    Discard(floor.xz.length().greaterThan(radius).or(under.y.greaterThan(0)))
    const paint = (veiled ? mix(materialColor.rgb, sky(veil.y), veil.x) : materialColor.rgb).toVar()
    if (!veiled) repaint(paint, cloth, dye)
    // The higher a limb is, the more the sky behind it shows through instead.
    // By her belt there is nothing left of her, which is where she is cut off.
    const left = under.y
      .mul(1.2)
      .exp()
      .mul(smoothstep(-0.96, -0.3, under.y))
    return vec4(mix(below(), (paint as any).mul(light.shade.mul(0.5).add(0.5)), left), 1)
  })()
  const mesh = new T.Mesh(new T.BufferGeometry(), material)
  mesh.frustumCulled = false
  mesh.renderOrder = -1.5
  return { mesh, material }
}
