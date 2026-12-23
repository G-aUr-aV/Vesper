import { art } from '../assets'
import * as T from 'three/webgpu'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'

export type Who = 'kaia' | 'elara'
export async function loadRole(id: Who) {
  const gltf = await new GLTFLoader().loadAsync(art(id + '.glb'))
  const figure = gltf.scene
  const body = figure.getObjectByName('Weave') as T.SkinnedMesh
  const bones = Object.fromEntries(body.skeleton.bones.map((b) => [b.name, b]))
  const map = (body.material as T.MeshBasicMaterial).map!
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
  const material = new T.MeshBasicMaterial({
    map,
    vertexColors: true,
    side: T.DoubleSide,
    toneMapped: false,
  })
  const binary = (await gltf.parser.getDependency('buffer', 0)) as ArrayBuffer
  const info = body.userData.detail as { start: number; count: number }[]
  const indices = info.map(
    ({ start, count }) => new T.BufferAttribute(new Uint16Array(binary, start, count), 1),
  )
  indices.push(geo.index!)
  body.material = material
  body.frustumCulled = false
  body.renderOrder = -2
  figure.name = id
  figure.renderOrder = -2
  const detail = (value: number) => {
    const index = indices[value]
    if (geo.index !== index) geo.setIndex(index)
  }
  return { id, figure, bones, body, material, detail }
}
export type Actor = Awaited<ReturnType<typeof loadRole>>
