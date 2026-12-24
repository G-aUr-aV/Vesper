import { skin } from './skin'
import type { Look } from '../progress'
import { art } from '../assets'
import * as T from 'three/webgpu'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { MeshoptDecoder as portableDecoder } from 'meshopt-js'
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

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
export async function loadRole(id: Who) {
  const loader = new GLTFLoader().setMeshoptDecoder(await decoder)
  const gltf = await loader.loadAsync(art(id + '.glb'))
  const figure = gltf.scene
  const body = figure.getObjectByName('Weave') as T.SkinnedMesh

  const map = (body.material as T.MeshBasicNodeMaterial).map!
  // The whole stage uses display-encoded paint, with no linear-light math.
  // Pack the linear RGB from the glTF once. Four bytes per vertex are cheaper
  // to fetch than three floats and avoid a per-pixel output conversion.
  map.colorSpace = T.NoColorSpace
  const geo = body.geometry
  const source = geo.getAttribute('color')
  const ink = new Uint8Array(4 * source.count)
  for (let i = 0; i < source.count; i++) {
    for (let c = 0; c < 3; c++)
      ink[i * 4 + c] = Math.round(255 * Math.pow(source.getComponent(i, c), 1 / 2.2))
    ink[i * 4 + 3] = 255
  }
  geo.setAttribute('color', new T.Uint8BufferAttribute(ink, 4, true))
  const material = new T.MeshBasicNodeMaterial({
    map,
    vertexColors: true,
    side: T.DoubleSide,
    toneMapped: false,
  })
  const info = body.userData.detail as { start: number; count: number; view?: number }[]
  const indices = await Promise.all(
    info.map(async ({ start, count, view }) => {
      const bytes = await gltf.parser.getDependency(view == null ? 'buffer' : 'bufferView', view ?? 0)
      return new T.BufferAttribute(new Uint16Array(bytes, view == null ? start : 0, count), 1)
    }),
  )
  indices.push(geo.index!)
  return rig(id, figure, material, indices, ink)
}
function rig(
  id: Who,
  figure: T.Group,
  material: T.MeshBasicNodeMaterial,
  indices: T.BufferAttribute[],
  ink: Uint8Array,
): Actor {
  const body = figure.getObjectByName('Weave') as T.SkinnedMesh
  const bones = Object.fromEntries(body.skeleton.bones.map((b) => [b.name, b]))
  const geo = body.geometry
  body.material = material
  const palette = skin(body, material)
  body.frustumCulled = false
  body.renderOrder = -2
  figure.name = id
  figure.renderOrder = -2
  const pattern = body.userData.outfit as { base: number; coat: number; color: number[][] }
  const cuts = new Map<number, T.BufferAttribute>()
  let selection = 0,
    dye = 0,
    level = 1
  const detail = (value: number) => {
    level = value
    const key = selection * 3 + level
    let index = cuts.get(key)
    if (!index) {
      const all = indices[level]
      if (selection === 3) index = all
      else {
        const list = all.array
        const chosen: number[] = []
        for (let j = 0; j < list.length; j += 3) {
          const vertex = list[j]
          if (vertex < pattern.base || (vertex < pattern.coat ? selection & 1 : selection & 2))
            chosen.push(vertex, list[j + 1], list[j + 2])
        }
        index = new T.Uint16BufferAttribute(chosen, 1)
      }
      cuts.set(key, index)
    }
    if (geo.index !== index) geo.setIndex(index)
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
    const accent = [
      [1, 1, 1],
      [0.15, 1, 0.79],
      [0.843, 0.394, 1],
      [1, 0.718, 0.139],
    ][dye]
    const base = [
      [1, 1, 1],
      [0.51, 1.18, 1.09],
      [1.31, 0.72, 1.25],
      [1.33, 1.01, 0.73],
    ][dye]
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
    return rig(id, other, material.clone(), indices, ink)
  }
  return { id, figure, bones, body, material, palette, detail, outfit, mirror }
}
export type Actor = {
  id: Who
  figure: T.Group
  body: T.SkinnedMesh
  bones: Record<string, T.Bone>
  material: T.MeshBasicNodeMaterial
  palette: ReturnType<typeof skin>
  detail: (level: number) => void
  outfit: (look: Look) => void
  mirror: () => Actor
}
