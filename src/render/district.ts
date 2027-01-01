import * as T from 'three/webgpu'
import {
  Fn,
  If,
  materialColor,
  mix,
  positionGeometry,
  positionWorld,
  smoothstep,
  step,
  uniform,
  uv,
  varying,
  vec2,
  vec4,
  vertexColor,
} from 'three/tsl'
import { follow, illuminate, light } from './light'
import { beacon, evening, nightfall, trails } from './evening'
import { weather } from './weather'
import { art } from '../assets'
import { arenas, crown } from '../arenas'
import type { Arena } from '../arenas'
import type { Actor } from './model'

// Where the printed floor ends and the drop begins.
export const rim = 6.36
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

// Where the star stands over each place on the way, across from where a fight
// opens and up from the foot of the painting. At Moon Gate it is in the water.
const omens: Partial<Record<Arena, readonly [number, number]>> = {
  tide: [0.026, 0.84],
  summit: [-0.03, 0.83],
  neon: [0.024, 0.85],
  shrine: [-0.05, 0.27],
  panorama: [-0.018, 0.77],
}

// The mat and its outer skirt share a texture and a draw. The printed trusses
// around the rim stop the platform looking paper-thin from tall camera angles.
function roof(map: T.Texture) {
  const n = 72,
    r = rim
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
  const material = new T.MeshBasicNodeMaterial({ map })
  const top = varying(step(-0.001, positionGeometry.y))
  material.colorNode = Fn(() => {
    const paint = materialColor.rgb.mul(vertexColor().rgb).toVar()
    If(light.night.greaterThan(0), () => {
      paint.assign(mix(paint, nightfall(paint), light.night.mul(0.8)))
    })
    // A heavy blow throws its light across the boards as well.
    const gap = light.flash.sub(positionWorld)
    const glow = light.flashColor.div(gap.dot(gap).mul(2.6).add(1))
    const lit = paint.mul(light.dim).mul(glow.mul(0.85).add(1)).add(glow.mul(0.07))
    return vec4(lit, light.gloss.mul(step(0.5, top)))
  })()
  // The mirrored bodies are already drawn underneath. Let the floor add them
  // by its gloss, which costs no extra pass and no second buffer.
  material.blending = T.CustomBlending
  material.blendSrc = T.OneFactor
  material.blendDst = T.SrcAlphaFactor
  const deck = new T.Mesh(geo, material)
  deck.renderOrder = -1
  return deck
}

export async function district(scene: T.Scene) {
  const load = new T.TextureLoader()
  let [skyline, floor] = await Promise.all(
    ['panorama', 'mat'].map((id) => load.loadAsync(art(id + '.webp'))),
  )
  skyline.wrapS = T.RepeatWrapping
  // One panorama on a camera-aligned quad. Its window slides with arena
  // bearing, so a full orbit can pass through dusk and back without a cut.
  const sky = new T.Mesh(
    new T.PlaneGeometry(1, 1),
    new T.MeshBasicNodeMaterial({ map: skyline, depthWrite: false }),
  )
  // The part of the panorama in view, measured from the pole of the night sky.
  const pane = {
    span: uniform(new T.Vector2(1, 1)),
    from: uniform(new T.Vector2()),
    low: uniform(-0.5),
    // Where the one star is, measured the same way.
    star: uniform(new T.Vector2()),
  }
  sky.material.colorNode = Fn(() => {
    const paint = materialColor.rgb.toVar()
    If(light.night.greaterThan(0), () => {
      const at = uv().mul(pane.span).add(pane.from).toVar()
      const open = smoothstep(pane.low, pane.low.add(0.34), at.y)
      paint.assign(mix(paint, nightfall(paint).add(trails(vec2(at)).mul(open)), light.night))
    })
    If(evening.omen.greaterThan(0), () => {
      const away = uv().mul(pane.span).sub(pane.star).toVar() as any
      paint.addAssign(beacon(away).mul(evening.omen))
    })
    return vec4(paint.mul(light.dim), 1)
  })()
  sky.renderOrder = 5
  sky.frustumCulled = false
  const deck = roof(floor)
  // Hold only one arena on the GPU. Browser caching makes revisits cheap.
  // Commit the two textures together so a slow previous selection cannot win.
  let current: Arena = 'panorama'
  let request = 0
  async function choose(venue: Arena) {
    const token = ++request
    if (venue === current) return
    const names = [venue, venue === 'panorama' ? 'mat' : venue + '-mat']
    const [view, mat] = await Promise.all(names.map((n) => load.loadAsync(art(n + '.webp'))))
    if (request !== token) {
      view.dispose()
      mat.dispose()
      return
    }
    view.wrapS = T.RepeatWrapping
    current = venue
    skyline.dispose()
    floor.dispose()
    sky.material.map = skyline = view
    deck.material.map = floor = mat
    illuminate(venue, arenas[venue].u)
    air.choose(venue)
  }
  illuminate(current, arenas[current].u)
  const air = weather()
  air.choose(current)
  const contacts = marks()
  deck.add(contacts.group)
  scene.add(sky, deck, air.mesh)
  const forward = new T.Vector3()
  function update(actors: Actor[], tier: number, dt: number, still: boolean) {
    air.update(dt, tier, still)
    for (const actor of actors) actor.stand(deck.visible && tier > 0 ? floor : null, tier > 1)
    if (deck.visible) contacts.update(actors)
  }
  function render(gl: T.WebGPURenderer, camera: T.PerspectiveCamera) {
    camera.getWorldDirection(forward)
    follow(camera)
    const a = Math.atan2(forward.x, -forward.z)
    const side = camera.position.x * Math.cos(a) + camera.position.z * Math.sin(a)
    const h = 160 * Math.tan((camera.fov * Math.PI) / 360)
    sky.quaternion.copy(camera.quaternion)
    sky.position.copy(camera.position).addScaledVector(forward, 80)
    sky.scale.set(h * camera.aspect * 1.002, h * 1.002, 1)
    const roof = current === 'panorama',
      origin = arenas[current]
    const height = roof ? 0.85 : 0.93,
      w = (height * camera.aspect * skyline.image.height) / skyline.image.width
    skyline.repeat.set(w, height)
    skyline.offset.set(
      origin.u + a / (2 * Math.PI) + side * 0.006 - w * 0.5,
      roof
        ? 0.418 +
            Math.max(-0.087, Math.min(0.11, forward.y * 0.95)) -
            (deck.visible ? 0.085 : 0) -
            height * 0.5
        : Math.max(0, Math.min(1 - height, origin.v + 0.21 * (forward.y + 0.045))),
    )
    if (evening.omen.value > 0) {
      const wide = skyline.image.width / skyline.image.height
      const [x, y] = omens[current] ?? [0, 0]
      const near = skyline.offset.x - origin.u - x
      pane.span.value.set(w * wide, height)
      pane.star.value.set(-(near - Math.round(near + w * 0.5)) * wide, y - skyline.offset.y)
    }
    if (light.night.value > 0) {
      // The pole hangs high over the place that the fight opens on. At Evenfall
      // it is the star itself.
      const own = current === crown
      const wide = skyline.image.width / skyline.image.height
      const near = skyline.offset.x - origin.u - (own ? 0 : 0.045)
      pane.span.value.set(w * wide, height)
      pane.from.value.set(
        (near - Math.round(near + w * 0.5)) * wide,
        skyline.offset.y - (own ? 0.67 : 0.86),
      )
      pane.low.value = own ? -0.25 : -0.5
    }
    gl.render(scene, camera)
  }
  return {
    update,
    render,
    deck,
    sky,
    choose,
    get current() {
      return current
    },
  }
}
export type District = Awaited<ReturnType<typeof district>>
