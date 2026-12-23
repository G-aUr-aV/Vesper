import * as T from 'three/webgpu'
import { art } from '../assets'
import type { Actor } from './model'

// Six flat ellipses are printed under the players in one tiny batch.
// A fixed centre mark keeps a leap legible. Smaller ones follow each shoe.
function marks() {
  const geom = new T.BufferGeometry()
  const n = 18,
    stride = n + 1
  const points = new T.BufferAttribute(new Float32Array(stride * 6 * 3), 3).setUsage(T.DynamicDrawUsage)
  const colors = new T.BufferAttribute(new Float32Array(stride * 6 * 4), 4)
  const indices: number[] = []
  const rim = Array.from({ length: n }, (_, i) => {
    const a = (i * Math.PI * 2) / n
    return [Math.cos(a), Math.sin(a)]
  })
  for (let i = 0; i < 6; i++) {
    const p = i * stride
    colors.setXYZW(p, 0.095, 0.047, 0.17, i % 3 === 0 ? 0.64 : 0.87)
    for (let j = 0; j < n; j++) {
      colors.setXYZW(p + j + 1, 0.125, 0.066, 0.215, 0)
      indices.push(p, p + 1 + ((j + 1) % n), p + j + 1)
    }
  }
  geom.setIndex(indices)
  geom.setAttribute('position', points)
  geom.setAttribute('color', colors)
  const group = new T.Mesh(
    geom,
    new T.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }),
  )
  group.renderOrder = 1
  group.frustumCulled = false
  function stamp(i: number, x: number, z: number, w: number, h: number) {
    const base = i * stride
    points.setXYZ(base, x, 0.003, z)
    for (let j = 0; j < n; j++) points.setXYZ(base + j + 1, x + rim[j][0] * w, 0.003, z + rim[j][1] * h)
  }
  const v = new T.Vector3()
  const update = (actors: Actor[]) => {
    for (let i = 0; i < 2; i++) {
      const { figure, bones } = actors[i]
      if (!figure.visible) {
        for (let j = 0; j < 3; j++) stamp(i * 3 + j, 0, 0, 0, 0)
        continue
      }
      const { x, z } = figure.position
      stamp(i * 3, x, z, 0.56, 0.4)
      for (let j = 0; j < 2; j++) {
        const foot = j ? bones.RFoot : bones.LFoot
        v.set(0, -0.041, 0.047).applyMatrix4(foot.matrixWorld)
        const scale = Math.max(0, Math.min(1, 1.2 - 4.8 * v.y))
        stamp(i * 3 + j + 1, v.x, v.z, 0.196 * scale, 0.134 * scale)
      }
    }
    points.needsUpdate = true
  }
  return { group, update }
}

// The mat and its outer skirt share a texture and a draw. The printed trusses
// around the rim stop the platform looking paper-thin from tall camera angles.
function roof(map: T.Texture) {
  const n = 72,
    r = 6.36
  const pos = [0, 0, 0],
    uv = [0.5, 0.5],
    color = [1, 1, 1],
    ix: number[] = []
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n,
      s = Math.sin(a),
      c = Math.cos(a)
    pos.push(r * s, 0, r * c)
    uv.push(0.5 + 0.5 * s, 0.5 - 0.5 * c)
    color.push(1, 1, 1)
    ix.push(0, i + 1, ((i + 1) % n) + 1)
  }
  // Map each trio of edge segments to one illustrated wall panel.
  for (let j = 0; j < n; j += 3) {
    for (let i = 0; i <= 3; i++) {
      const a = ((j + i) * 2 * Math.PI) / n
      const x = r * Math.sin(a),
        z = r * Math.cos(a)
      const p = pos.length / 3,
        u = (9 + (254 * i) / 3) / 2048
      pos.push(x, 0, z, x, -1.62, z, x, -11, z)
      uv.push(u, 1 - 9 / 2048, u, 1 - 255 / 2048, u, 1 - 258 / 2048)
      color.push(1, 1, 1, 1, 1, 1, 0.29, 0.29, 0.39)
      if (i < 3) ix.push(p, p + 1, p + 4, p, p + 4, p + 3, p + 1, p + 2, p + 5, p + 1, p + 5, p + 4)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  geo.setIndex(ix)
  const deck = new T.Mesh(geo, new T.MeshBasicMaterial({ map, vertexColors: true }))
  deck.renderOrder = -1
  return deck
}

export async function district(scene: T.Scene) {
  const load = new T.TextureLoader()
  const [skyline, floor] = await Promise.all(
    ['panorama', 'mat'].map((id) => load.loadAsync(art(id + '.webp'))),
  )
  skyline.wrapS = T.RepeatWrapping
  // One panorama on a camera-aligned quad. Its window slides with arena
  // bearing, so a full orbit can pass through dusk and back without a cut.
  const sky = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicMaterial({ map: skyline, depthWrite: false }),
  )
  sky.renderOrder = 5
  sky.frustumCulled = false
  const deck = roof(floor)
  const contacts = marks()
  deck.add(contacts.group)
  scene.add(sky, deck)
  const forward = new T.Vector3()
  function update(actors: Actor[]) {
    if (deck.visible) contacts.update(actors)
  }
  function render(gl: T.WebGPURenderer, camera: T.PerspectiveCamera) {
    camera.getWorldDirection(forward)
    const a = Math.atan2(forward.x, -forward.z)
    const side = camera.position.x * Math.cos(a) + camera.position.z * Math.sin(a)
    const h = 160 * Math.tan((camera.fov * Math.PI) / 360)
    sky.quaternion.copy(camera.quaternion)
    sky.position.copy(camera.position).addScaledVector(forward, 80)
    sky.scale.set(h * camera.aspect * 1.002, h * 1.002, 1)
    const height = 0.85,
      w = (height * camera.aspect * 724) / 4096
    skyline.repeat.set(w, height)
    skyline.offset.set(
      0.2535 + a / (2 * Math.PI) + side * 0.006 - w * 0.5,
      0.418 +
        Math.max(-0.087, Math.min(0.11, forward.y * 0.95)) -
        (deck.visible ? 0.085 : 0) -
        height * 0.5,
    )
    gl.render(scene, camera)
  }
  return { update, render, deck, sky }
}
export type District = Awaited<ReturnType<typeof district>>
