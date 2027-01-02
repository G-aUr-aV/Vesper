import { legs, mask, outline, reflection, shadow, skin } from './skin'
import type { Look as Expression } from './face'
import { light } from './light'
import { smooth } from './smooth'
import { rim } from './district'
import type { Look } from '../progress'
import { art } from '../assets'
import * as T from 'three/webgpu'
import { uniform } from 'three/tsl'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { MeshoptDecoder as portableDecoder } from 'meshopt-js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { GLTFLoader, type GLTFParser } from 'three/examples/jsm/loaders/GLTFLoader.js'

import { star } from '../sim/moves.ts'
import { adorn } from './regalia'
import type { Identity } from '../sim/moves.ts'
export type Who = Identity
// Decode once at selection, outside the draw path. Some embedded browsers
// block WebAssembly even on an otherwise accelerated device.
const decoder = MeshoptDecoder.supported
  ? MeshoptDecoder.ready.then(
      () => MeshoptDecoder,
      () => portableDecoder,
    )
  : Promise.resolve(portableDecoder)
async function picture(file: Blob) {
  try {
    return await createImageBitmap(file, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' })
  } catch {
    // Older Safari has no such options.
    const url = URL.createObjectURL(file)
    try {
      const image = new Image()
      image.src = url
      await image.decode()
      return image
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}
// The stock loader fetches each picture back through a blob address, which a
// page with a strict content policy refuses. Decode the bytes directly.
const paint = (parser: GLTFParser) => ({
  name: 'EXT_texture_webp',
  async loadTexture(index: number) {
    const { textures, images } = parser.json
    const { source, extensions } = textures[index]
    const { bufferView, mimeType } = images[extensions?.EXT_texture_webp.source ?? source]
    const file = new Blob([await parser.getDependency('bufferView', bufferView)], { type: mimeType })
    const texture = new T.Texture(await picture(file))
    texture.flipY = false
    texture.wrapS = texture.wrapT = T.RepeatWrapping
    texture.needsUpdate = true
    parser.associations.set(texture, { textures: index })
    return texture
  },
})
// The evening star walks in a body drawn on a blank page of Veyra's archive, and
// wears it her own way. She needs no file of her own.
const body = (id: Who) => (id === star ? 'veyra' : id)
// Her other expressions. Without them she still fights, with one face.
async function visage(id: Who) {
  try {
    const file = await fetch(art(body(id) + '-face.webp'))
    if (!file.ok) return null
    const sheet = new T.Texture(await picture(await file.blob()))
    sheet.flipY = false
    sheet.needsUpdate = true
    return sheet
  } catch {
    return null
  }
}
export async function loadRole(id: Who) {
  const faces = visage(id)
  const loader = new GLTFLoader().setMeshoptDecoder(await decoder).register(paint)
  const gltf = await loader.loadAsync(art(body(id) + '.glb'))
  const figure = gltf.scene
  const mesh = figure.getObjectByName('Weave') as T.SkinnedMesh

  const map = (mesh.material as T.MeshBasicNodeMaterial).map!
  // The whole stage uses display-encoded paint, with no linear-light math.
  // Pack the linear RGB from the glTF once. Four bytes per vertex are cheaper
  // to fetch than three floats and avoid a per-pixel output conversion.
  map.colorSpace = T.NoColorSpace
  const geo = mesh.geometry
  const source = geo.getAttribute('color')
  const ink = new Uint8Array(4 * source.count)
  for (let i = 0; i < source.count; i++) {
    for (let c = 0; c < 3; c++)
      ink[i * 4 + c] = Math.round(255 * Math.pow(source.getComponent(i, c), 1 / 2.2))
    // How open this spot is to the sky, baked by tools/relief.mjs.
    ink[i * 4 + 3] = Math.round(255 * source.getW(i))
  }
  geo.setAttribute('color', new T.Uint8BufferAttribute(ink, 4, true))
  geo.setAttribute('relief', geo.getAttribute('_relief'))
  geo.deleteAttribute('_relief')
  if (id === star) {
    // Everything that could be dyed is cloth, and her cloth is the sky. Her
    // boots are the dark land under it, and whatever was enamel is gold: cloth,
    // boot, gold, and how light the panel was that the spot belongs to.
    const veil = new Uint8Array(4 * source.count),
      { skinIndex, skinWeight } = geo.attributes,
      sole = mesh.skeleton.bones.map(({ name }) => /Foot|Toe|LowerLeg/.test(name))
    for (const [from, to] of (mesh.userData.outfit as Pattern).color)
      for (let v = from; v < to; v++) {
        let boot = 0
        for (let j = 0; j < 4; j++)
          if (sole[skinIndex.getComponent(v, j)]) boot += skinWeight.getComponent(v, j)
        const [r, g, b] = ink.subarray(v * 4)
        const high = Math.max(r, g, b)
        veil[v * 4] = 255
        veil[v * 4 + 1] = Math.round(255 * Math.min(1, boot))
        veil[v * 4 + 2] = high > 188 && Math.min(r, g, b) < 250 ? 255 : 0
        veil[v * 4 + 3] = high
      }
    geo.setAttribute('veil', new T.Uint8BufferAttribute(veil, 4, true))
  }
  const material = new T.MeshBasicNodeMaterial({
    map,
    side: T.DoubleSide,
    toneMapped: false,
  })
  const info = mesh.userData.detail as { start: number; count: number; view?: number }[]
  const indices = await Promise.all(
    info.map(async ({ start, count, view }) => {
      const bytes = await gltf.parser.getDependency(view == null ? 'buffer' : 'bufferView', view ?? 0)
      return new T.BufferAttribute(new Uint16Array(bytes, view == null ? start : 0, count), 1)
    }),
  )
  const pattern = mesh.userData.outfit as Pattern
  const layers = Array.from({ length: source.count }, (_, v) => v)
  // A phone's points are too small to show a corner.
  if (!matchMedia('(pointer: coarse)').matches) {
    const { index, after } = smooth(geo, geo.index!)
    geo.setIndex(index)
    // Whatever goes by a point's number treats a new one like its parent.
    const dyed = new Uint8Array(source.count)
    for (const [from, to] of pattern.color) dyed.fill(1, from, to)
    after.forEach((parent, i) => {
      if (dyed[parent]) pattern.color.push([source.count + i, source.count + i + 1])
      layers.push(parent)
    })
  }
  // What takes a dye is marked by the sign of a number that is never negative.
  const relief = geo.getAttribute('relief') as T.BufferAttribute
  const mark = (v: number) => relief.setW(v, -Math.max(1 / 127, Math.abs(relief.getW(v))))
  for (const [from, to] of pattern.color) for (let v = from; v < to; v++) mark(v)
  // Her badges are all in the right half of the sheet, on plain white points.
  const { color, uv } = geo.attributes
  for (let v = 0; v < color.count; v++) if (uv.getX(v) >= 0.5 && color.getY(v) === 1) mark(v)
  indices.push(geo.index!)
  if (id === star) {
    // Plain paint, the way most of her cloth has it: one white point of the sheet.
    const { uv, color } = geo.attributes
    let plain: [number, number] = [0.75, 0.25]
    for (let v = 0; v < uv.count; v++)
      if (uv.getX(v) >= 0.5 && color.getY(v) === 1) {
        plain = [uv.getX(v), uv.getY(v)]
        break
      }
    const { count, index } = adorn(mesh, plain)
    for (let i = 0; i < count; i++) layers.push(0)
    for (const [i, { array }] of indices.entries()) {
      const more = new Uint16Array(array.length + index.length)
      more.set(array as Uint16Array)
      more.set(index, array.length)
      indices[i] = new T.BufferAttribute(more, 1)
    }
    geo.setIndex(indices[indices.length - 1])
  }
  const paints = Uint8Array.from((geo.getAttribute('color') as T.BufferAttribute).array)
  return rig(id, figure, material, indices, paints, layers, await faces)
}
// Which points belong to which layer of the outfit, and which take a dye.
type Pattern = { base: number; coat: number; color: number[][] }
function rig(
  id: Who,
  figure: T.Group,
  material: T.MeshBasicNodeMaterial,
  indices: T.BufferAttribute[],
  ink: Uint8Array,
  layers: number[],
  sheet: T.Texture | null,
): Actor {
  const body = figure.getObjectByName('Weave') as T.SkinnedMesh
  const bones = Object.fromEntries(body.skeleton.bones.map((b) => [b.name, b]))
  const geo = body.geometry
  body.material = material
  const face = sheet && mask(id, sheet)
  const veiled = id === star
  const tint = uniform(new T.Vector4())
  const rigged = skin(body, material, face, tint, veiled)
  const ground = shadow(body, rigged, material.map!, rim)
  const mirrored = reflection(body, rigged, material.map!, rim, tint, veiled)
  for (const { mesh } of [ground, mirrored]) {
    for (const [key, value] of Object.entries(geo.attributes)) mesh.geometry.setAttribute(key, value)
    // Both follow the body exactly, so they can share its place in the world.
    mesh.matrixWorldAutoUpdate = mesh.matrixAutoUpdate = false
    mesh.matrixWorld = body.matrixWorld
  }
  body.frustumCulled = false
  body.renderOrder = -2
  figure.name = id
  figure.renderOrder = -2
  const pattern = body.userData.outfit as Pattern
  const cuts = new Map<number, T.BufferAttribute>()
  const shapes = new Map<number, Record<'whole' | 'shade' | 'legs', T.BufferAttribute>>()
  let selection = 0,
    dye = 0,
    level = 1
  const cut = (level: number) => {
    const key = selection * 3 + level
    let index = cuts.get(key)
    if (!index) {
      const all = indices[level]
      if (selection === 3) index = all
      else {
        const list = all.array
        const chosen: number[] = []
        for (let j = 0; j < list.length; j += 3) {
          const layer = layers[list[j]]
          if (layer < pattern.base || (layer < pattern.coat ? selection & 1 : selection & 2))
            chosen.push(list[j], list[j + 1], list[j + 2])
        }
        const Kind = list.constructor as new (from: number[]) => Uint16Array | Uint32Array
        index = new T.BufferAttribute(new Kind(chosen), 1)
      }
      cuts.set(key, index)
    }
    return index
  }
  const gloss = () => {
    const { whole, legs } = shapes.get(selection)!
    const index = bones.Hips.matrixWorld.elements[13] > 0.58 ? legs : whole
    const { geometry } = mirrored.mesh
    if (geometry.index !== index) geometry.setIndex(index)
  }
  const detail = (value: number) => {
    level = value
    const index = cut(level)
    if (geo.index !== index) geo.setIndex(index)
    let shape = shapes.get(selection)
    if (!shape) {
      const whole = cut(0)
      shapes.set(selection, (shape = { whole, shade: outline(geo, whole), legs: legs(body, whole) }))
    }
    ground.mesh.geometry.setIndex(shape.shade)
    gloss()
  }
  // What the floor shows of this fighter: where her light stops, and, on a
  // good graphics tier, her reflection.
  const stand = (floor: T.Texture | null, polished: boolean) => {
    const on = figure.visible && !!floor
    ground.mesh.visible = on
    mirrored.mesh.visible = on && polished
    if (!on) return
    gloss()
    ground.map.value = floor
    const hips = bones.Hips.matrixWorld.elements
    ground.centre.value.set(
      hips[12] + light.cast.value.x * hips[13],
      hips[14] + light.cast.value.y * hips[13],
    )
  }
  const outfit = (look: Look) => {
    selection = (look.coat ? 1 : 0) + (look.charm ? 2 : 0)
    detail(level)
    if (dye === look.dye) return
    dye = look.dye
    const paint = geo.getAttribute('color') as T.BufferAttribute
    const bytes = paint.array as Uint8Array
    // Dye only cloth and enamel. Leave the face, eyes, hair and skin alone.
    // Painting happens on selection, never in the render loop.
    const which = id === 'veyra' && dye === 2 ? 4 : id === 'tara' && dye === 3 ? 5 : dye
    const accent = [
      [1, 1, 1],
      [0.15, 1, 0.79],
      [0.843, 0.394, 1],
      [1, 0.718, 0.139],
      [1, 0.16, 0.25],
      [0.31, 0.72, 1],
    ][which]
    const base = [
      [1, 1, 1],
      [0.51, 1.18, 1.09],
      [1.31, 0.72, 1.25],
      [1.33, 1.01, 0.73],
      [1.42, 0.66, 0.72],
      [0.74, 0.98, 1.36],
    ][which]
    tint.value.set(accent[0], accent[1], accent[2], dye ? 1 : 0)
    for (const [a, b] of pattern.color)
      for (let j = a * 4; j < b * 4; j += 4) {
        const r = ink[j],
          g = ink[j + 1],
          b = ink[j + 2]
        const high = Math.max(r, g, b),
          low = Math.min(r, g, b)
        for (let channel = 0; channel < 3; channel++) {
          const sample = ink[j + channel]
          const dyed =
            high - low > high * 0.42 && high > 62
              ? low * 0.68 + (high - low * 0.68) * accent[channel]
              : sample * (1 + (base[channel] - 1) * (1 - high / 339))
          bytes[j + channel] = dye ? Math.min(255, Math.round(dyed)) : sample
        }
      }
    paint.needsUpdate = true
  }
  detail(1)
  // A mirror bout needs independent animation, clothing and tint. Share
  // the immutable geometry streams and atlas, including all three index sets.
  function mirror(): Actor {
    const other = clone(figure) as T.Group
    const mesh = other.getObjectByName('Weave') as T.SkinnedMesh
    mesh.skeleton.pose()
    const g = new T.BufferGeometry()
    for (const [key, value] of Object.entries(geo.attributes)) g.setAttribute(key, value)
    g.setAttribute('color', new T.Uint8BufferAttribute(ink, 4, true))
    mesh.geometry = g
    return rig(id, other, material.clone(), indices, ink, layers, sheet)
  }
  return {
    id,
    figure,
    bones,
    body,
    material,
    floor: [mirrored.mesh, ground.mesh],
    paints: sheet ? [material.map!, sheet] : [material.map!],
    wear: (look: Expression) => face?.wear(look),
    stand,
    detail,
    outfit,
    mirror,
  }
}
export type Actor = {
  id: Who
  figure: T.Group
  body: T.SkinnedMesh
  bones: Record<string, T.Bone>
  material: T.MeshBasicNodeMaterial
  floor: T.Mesh[]
  // What the graphics card holds for her.
  paints: T.Texture[]
  wear: (look: Expression) => void
  stand: (floor: T.Texture | null, polished: boolean) => void
  detail: (level: number) => void
  outfit: (look: Look) => void
  mirror: () => Actor
}
