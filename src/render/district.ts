import * as T from 'three/webgpu'
import {
  cameraPosition,
  float,
  Fn,
  If,
  materialColor,
  mix,
  positionWorld,
  smoothstep,
  uniform,
  uv,
  vec2,
  vec3,
  vec4,
  vertexColor,
} from 'three/tsl'
import { follow, illuminate, light } from './light'
import { beacon, evening, nightfall, trails } from './evening'
import { living, lifeOf } from './living'
import { skyrail } from './skyrail'
import { trim } from './trim'
import { weather } from './weather'
import { finish, lensing } from './finish'
import type { Finish } from './finish'
import { focus } from './focus'
import { mirror } from './mirror'
import { graphic } from './graphic'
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
      // The wall goes down into the dark, and leaves no line where its art ends.
      color.push(1, 1, 1, 0.05, 0.045, 0.08, 0.05, 0.05, 0.08)
      if (i < 3) ix.push(p, p + 1, p + 4, p, p + 4, p + 3, p + 1, p + 2, p + 5, p + 1, p + 5, p + 4)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  geo.setIndex(ix)
  const material = new T.MeshBasicNodeMaterial({ map })
  // Only the boards are polished. The wall under them loses it on the way down.
  const top = smoothstep(-1.1, 0, positionWorld.y)
  material.colorNode = Fn(() => {
    const paint = materialColor.rgb.mul(vertexColor().rgb).toVar()
    If(light.night.greaterThan(0), () => {
      paint.assign(mix(paint, nightfall(paint), light.night.mul(0.8)))
    })
    // A heavy blow throws its light across the boards as well.
    const gap = light.flash.sub(positionWorld)
    const glow = light.flashColor.div(gap.dot(gap).mul(2.6).add(1))
    const lit = paint.mul(light.dim).mul(glow.mul(0.85).add(1)).add(glow.mul(0.07))
    // Lacquer gives back little underfoot and nearly everything far away, and
    // its dark boards more than the paint on them.
    const sight = cameraPosition.sub(positionWorld).normalize().y
    const graze = float(1).sub(sight.clamp(0, 1)).pow(5)
    const dark = smoothstep(0.75, 0.15, paint.dot(vec3(0.3, 0.5, 0.2)))
      .mul(0.55)
      .add(0.45)
    const sheen = light.gloss.mul(graze.mul(2.1).add(0.42)).mul(dark).min(0.9).mul(top.mul(top)).toVar()
    return vec4(lit.mul(float(1).sub(sheen.mul(0.72))), sheen)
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
  const props = trim()
  let [skyline, floor, life, pieces] = await Promise.all([
    load.loadAsync(art('panorama.webp')),
    load.loadAsync(art('mat.webp')),
    lifeOf('panorama'),
    props.load('panorama'),
  ])
  props.choose('panorama', pieces)
  skyline.wrapS = T.RepeatWrapping
  const scenery = living(skyline, life)
  scenery.choose('panorama', skyline, life)
  // One panorama on a camera-aligned quad. Its window slides with arena
  // bearing, so a full orbit can pass through dusk and back without a cut.
  const sky = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicNodeMaterial({ depthWrite: false }))
  // The window: where its corner is on the panorama, and how much it shows.
  const offset = new T.Vector2(),
    repeat = new T.Vector2(1, 1)
  // The part of the panorama in view, measured from the pole of the night sky.
  const pane = {
    span: uniform(new T.Vector2(1, 1)),
    from: uniform(new T.Vector2()),
    low: uniform(-0.5),
    // Where the one star is, measured the same way.
    star: uniform(new T.Vector2()),
  }
  sky.material.colorNode = Fn(() => {
    const paint = scenery.color().toVar()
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
  const under = mirror(scenery.blur, scenery.pane)
  const train = skyrail(scenery.pane, scenery.near)
  sky.add(train.mesh)
  const deck = roof(floor)
  // Hold only one arena on the GPU. Browser caching makes revisits cheap.
  // Commit its textures together so a slow previous selection cannot win.
  let current: Arena = 'panorama'
  let request = 0
  async function choose(venue: Arena) {
    const token = ++request
    if (venue === current) return
    const [view, mat, map, sheet, cars] = await Promise.all([
      load.loadAsync(art(venue + '.webp')),
      load.loadAsync(art(venue === 'panorama' ? 'mat.webp' : venue + '-mat.webp')),
      lifeOf(venue),
      props.load(venue),
      venue === 'neon' ? train.load() : null,
    ])
    if (request !== token) {
      for (const late of [view, mat, map, sheet, cars]) late?.dispose()
      return
    }
    view.wrapS = T.RepeatWrapping
    view.wrapT = T.MirroredRepeatWrapping
    current = venue
    for (const old of [skyline, floor, life]) old.dispose()
    skyline = view
    life = map
    scenery.choose(venue, view, map)
    develop()
    train.choose(cars)
    props.choose(venue, sheet)
    deck.material.map = floor = mat
    illuminate(venue, arenas[venue].u)
    air.choose(venue)
  }
  // The last steps between the stage and the glass, on hardware that has room.
  let gpu: T.WebGPURenderer | null = null,
    film: Finish | null = null
  const lens = focus()
  function develop() {
    film?.mood(current)
    if (!gpu || !film) return
    const [fight, close] = lens.shoot(gpu, skyline as T.Texture<HTMLImageElement>)
    scenery.focus(fight, close)
    // Both lenses have seen it. The card needn't keep the painting as well.
    skyline.dispose()
  }
  function equip(gl: T.WebGPURenderer, samples: number, steps: number) {
    gpu = gl
    film = finish(samples, steps)
    light.heat.value = 1
    develop()
  }
  illuminate(current, arenas[current].u)
  const air = weather()
  air.choose(current)
  const contacts = marks()
  // Everything that makes up the place, and the drawing that can stand in for it.
  const place = new T.Group()
  place.add(sky, deck, contacts.group, props.mesh, air.mesh, under.mesh)
  const drawing = graphic()
  scene.add(place, drawing.group)
  const forward = new T.Vector3()
  // Who is in the picture, and how close to them the lens is focused.
  let crowd: Actor[] = []
  const gap = new T.Vector3()
  function pull(camera: T.PerspectiveCamera) {
    let least = 9
    for (const { figure, bones } of crowd) {
      if (!figure.visible) continue
      const { elements: e } = bones.Head.matrixWorld
      const away = gap.set(e[12], e[13], e[14]).sub(camera.position).dot(forward)
      if (away > 0.2) least = Math.min(least, away)
    }
    // How many metres tall the picture is, where she stands.
    const tall = 2 * least * Math.tan((camera.fov * Math.PI) / 360)
    const k = Math.max(0, Math.min(1, (2.25 - tall) / 1.25))
    scenery.near.value = k * k * (3 - 2 * k)
  }
  function update(actors: Actor[], tier: number, dt: number, still: boolean) {
    crowd = actors
    air.update(dt, tier, still)
    scenery.update(dt, tier > 0 && !still)
    train.update(still)
    // The streamers on that side snap when the train goes by.
    if (train.near > 0) props.draught(-2, 2, train.near * 0.9)
    props.update(dt, !still, deck.visible, scenery.wind)
    under.mesh.visible = deck.visible && tier > 1
    if (film) {
      film.bleed.value = tier > 0 ? 1 : 0
      film.steady.value = tier > 0 && film.alone ? 1 : 0
    }
    const boards = deck.visible && !drawing.shown
    for (const actor of actors) actor.stand(boards && tier > 0 ? floor : null, tier > 1)
    light.laid.value.set(Math.cos(deck.rotation.y), Math.sin(deck.rotation.y))
    contacts.group.visible = deck.visible
    if (deck.visible) contacts.update(actors)
  }
  function render(gl: T.WebGPURenderer, camera: T.PerspectiveCamera) {
    place.visible = !drawing.shown
    camera.getWorldDirection(forward)
    follow(camera)
    pull(camera)
    props.view(camera)
    const a = Math.atan2(forward.x, -forward.z)
    const side = camera.position.x * Math.cos(a) + camera.position.z * Math.sin(a)
    const h = 160 * Math.tan((camera.fov * Math.PI) / 360)
    sky.quaternion.copy(camera.quaternion)
    sky.position.copy(camera.position).addScaledVector(forward, 80)
    sky.scale.set(h * camera.aspect * 1.002, h * 1.002, 1)
    const roof = current === 'panorama',
      origin = arenas[current]
    // Over the edge of the ring, two of them look a little further down.
    const foot = deck.visible && 'low' in origin ? origin.low : origin.v
    const height = roof ? 0.85 : 0.93,
      w = (height * camera.aspect * skyline.image.height) / skyline.image.width
    repeat.set(w, height)
    offset.set(
      origin.u + a / (2 * Math.PI) + side * 0.006 - w * 0.5,
      roof
        ? 0.418 +
            Math.max(-0.087, Math.min(0.11, forward.y * 0.95)) -
            (deck.visible ? 0.085 : 0) -
            height * 0.5
        : Math.max(Math.min(0, foot), Math.min(1 - height, foot + 0.21 * (forward.y + 0.045))),
    )
    scenery.pane.value.set(offset.x, offset.y, repeat.x, repeat.y)
    if (evening.omen.value > 0) {
      const wide = skyline.image.width / skyline.image.height
      const [x, y] = omens[current] ?? [0, 0]
      const near = offset.x - origin.u - x
      pane.span.value.set(w * wide, height)
      pane.star.value.set(-(near - Math.round(near + w * 0.5)) * wide, y - offset.y)
    }
    if (light.night.value > 0) {
      // The pole hangs high over the place that the fight opens on. At Evenfall
      // it is the star itself.
      const own = current === crown
      const wide = skyline.image.width / skyline.image.height
      const near = offset.x - origin.u - (own ? 0 : 0.045)
      pane.span.value.set(w * wide, height)
      pane.from.value.set((near - Math.round(near + w * 0.5)) * wide, offset.y - (own ? 0.67 : 0.86))
      pane.low.value = own ? -0.25 : -0.5
    }
    if (under.mesh.visible) under.aim(camera, forward.y)
    if (film) film.render(gl, scene, camera)
    else gl.render(scene, camera)
  }
  // A blow at this spot of the ring, seen from where the camera stands.
  const spot = new T.Vector3()
  function stir(x: number, y: number, z: number, power: number, camera: T.Camera) {
    props.stir(x, z, power)
    spot.set(x, y, z).project(camera)
    lensing.centre.value.set(spot.x * 0.5 + 0.5, 0.5 - spot.y * 0.5)
    scenery.stir(
      offset.x + (spot.x * 0.5 + 0.5) * repeat.x,
      offset.y + (spot.y * 0.5 + 0.5) * repeat.y,
      power,
    )
  }
  return {
    update,
    equip,
    render,
    stir,
    frame: props.frame,
    drawing,
    deck,
    sky,
    choose,
    get current() {
      return current
    },
    /** How hard a blow has the air moving. */
    get wind() {
      return scenery.wind
    },
    /** How near the train is, up to 1 behind the ring. */
    get passing() {
      return train.near
    },
  }
}
export type District = Awaited<ReturnType<typeof district>>
