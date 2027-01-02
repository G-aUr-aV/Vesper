import * as T from 'three/webgpu'

// What the evening star puts on over a borrowed body, so that nobody takes her
// for the one it was borrowed from: rays behind her head, a split mantle of sky
// that reaches for the floor, and hair half as long again. All of it is built
// here from numbers and joins her own mesh, so it takes her light, her shadow
// and her reflection without a second draw.
type Point = [number, number, number]
const gold = 255
// A chain of five points down each side of the mantle, measured from the floor.
const fall: Point[] = [
  [0.112, 1.408, -0.058],
  [0.196, 1.2, -0.222],
  [0.262, 0.92, -0.35],
  [0.322, 0.62, -0.45],
  [0.392, 0.27, -0.6],
]
export const folds = ['Mantle0', 'Mantle1', 'Mantle2', 'Mantle3']

class Sheet {
  position: number[] = []
  relief: number[] = []
  veil: number[] = []
  color: number[] = []
  skinIndex: number[] = []
  skinWeight: number[] = []
  index: number[] = []
  get size() {
    return this.position.length / 3
  }
  point(at: T.Vector3, facing: T.Vector3, metal: number, shade: number, held: [number, number][]) {
    this.position.push(at.x, at.y, at.z)
    this.relief.push(facing.x, facing.y, facing.z, 0)
    this.veil.push(255, 0, metal, 190)
    this.color.push(255, 255, 255, Math.round(255 * shade))
    for (let i = 0; i < 4; i++) {
      this.skinIndex.push(held[i]?.[0] ?? 0)
      this.skinWeight.push(held[i]?.[1] ?? 0)
    }
    return this.size - 1
  }
  // A flat face with its own four corners.
  face(
    a: T.Vector3,
    b: T.Vector3,
    c: T.Vector3,
    d: T.Vector3 | null,
    metal: number,
    bone: number,
    shade = 1,
  ) {
    const n = new T.Vector3().subVectors(b, a).cross(new T.Vector3().subVectors(c, a)).normalize()
    const corners = [a, b, c, ...(d ? [d] : [])].map((p) => this.point(p, n, metal, shade, [[bone, 1]]))
    this.index.push(corners[0], corners[1], corners[2])
    if (d) this.index.push(corners[0], corners[2], corners[3])
  }
}

// Rays that open behind her head like the last light of a day, the longest one
// carrying the star she is named after.
const brow = new T.Vector3(0, 1.615, -0.088)
function crown(sheet: Sheet, head: number) {
  const centre = brow
  const lean = new T.Quaternion().setFromEuler(new T.Euler(-0.2, 0, 0))
  const at = (x: number, y: number, z = 0) => new T.Vector3(x, y, z).applyQuaternion(lean).add(centre)
  const on = (angle: number, r: number, z = 0) => at(Math.sin(angle) * r, Math.cos(angle) * r, z)
  // A blade: a diamond across, and nothing at its tip.
  const blade = (angle: number, from: number, to: number, wide: number) => {
    const half = wide / from,
      waist = from + (to - from) * 0.3
    const tail = on(angle, from),
      tip = on(angle, to)
    const sides = [on(angle + half * 0.9, waist), on(angle, waist, 0.011), on(angle - half * 0.9, waist)]
    const back = on(angle, waist, -0.011)
    const ring = [sides[0], sides[1], sides[2], back]
    for (let i = 0; i < 4; i++) {
      const a = ring[i],
        b = ring[(i + 1) % 4]
      sheet.face(a, tip, b, null, gold, head)
      sheet.face(b, tail, a, null, gold, head)
    }
  }
  const rays = 13
  for (let i = 0; i < rays; i++) {
    const t = (i / (rays - 1)) * 2 - 1,
      angle = t * 1.92
    const long = i % 2 === 0
    const reach = (long ? 0.375 : 0.292) - 0.07 * Math.abs(t) ** 1.6
    blade(angle, 0.186, reach, long ? 0.0125 : 0.0085)
  }
  // The hoop they stand on, and a finer one outside it.
  for (const [r, thick, deep, open] of [
    [0.187, 0.0085, 0.0075, 2.06],
    [0.236, 0.0034, 0.004, 1.9],
  ]) {
    const n = 44
    for (let i = 0; i < n; i++) {
      const a = -open + (2 * open * i) / n,
        b = -open + (2 * open * (i + 1)) / n
      const cross = (angle: number) => [
        on(angle, r + thick),
        on(angle, r, deep),
        on(angle, r - thick),
        on(angle, r, -deep),
      ]
      const [p, q] = [cross(a), cross(b)]
      for (let k = 0; k < 4; k++) sheet.face(p[k], q[k], q[(k + 1) % 4], p[(k + 1) % 4], gold, head)
    }
  }
  // Four long points and four short ones, at the top of the tallest ray.
  const star = at(0, 0.384),
    points = 8
  const arm = (i: number, r: number, z = 0) => {
    const angle = (i * Math.PI) / points
    return at(Math.sin(angle) * r, 0.384 + Math.cos(angle) * r, z)
  }
  for (let i = 0; i < points; i++) {
    const long = i % 2 ? 0.027 : i % 4 ? 0.05 : 0.074
    for (const side of [1, -1]) {
      const middle = star.clone().add(new T.Vector3(0, 0, 0.016 * side).applyQuaternion(lean))
      const [l, r] = [arm(i * 2 - 1, 0.0175), arm(i * 2 + 1, 0.0175)]
      const tip = arm(i * 2, long)
      sheet.face(middle, side > 0 ? l : tip, side > 0 ? tip : l, null, gold, head)
      sheet.face(middle, side > 0 ? tip : r, side > 0 ? r : tip, null, gold, head)
    }
  }
}

// One half of the mantle. It leaves the shoulder narrow, opens over the back of
// the arm, and runs out to a point. `side` is 1 for her left.
function mantle(sheet: Sheet, side: number, bones: number[], chest: number) {
  const curve = new T.CatmullRomCurve3(fall.map(([x, y, z]) => new T.Vector3(x * side, y, z)))
  const rows = 22,
    lanes = [-1, -0.9, -0.9, -0.45, 0, 0.45, 0.9, 0.9, 1],
    metal = [1, 1, 0, 0, 0, 0, 0, 1, 1]
  // Turned a little outward, so that it shows an edge from every side.
  const across = new T.Vector3(0.86 * side, 0, 0.5).normalize()
  const grid: number[][] = []
  const at = (t: number, u: number) => {
    const p = curve.getPoint(t)
    const open = Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.62)) * 0.168
    const wide = open * Math.min(1, (1 - t) / 0.3) ** 0.72
    const along = across.clone().applyAxisAngle(new T.Vector3(0, 1, 0), side * (0.5 * t - 0.12))
    // A shallow fold down its length, deeper the further it has fallen.
    const fold = Math.cos(u * 4.4 + t * 2.2) * 0.022 * t + (1 - u * u) * 0.028 * (1 - t)
    return p
      .addScaledVector(along, u * wide)
      .addScaledVector(new T.Vector3(-0.28 * side, 0.1, -1).normalize(), fold)
  }
  for (let j = 0; j <= rows; j++) {
    const t = j / rows
    const row: number[] = []
    for (const [k, u] of lanes.entries()) {
      const p = at(t, u)
      const e = 0.004
      const facing = at(Math.min(1, t + e), u)
        .sub(at(Math.max(0, t - e), u))
        .cross(at(t, u + 0.02).sub(at(t, u - 0.02)))
      if (facing.lengthSq() < 1e-14) facing.set(0, 0.1, -1)
      facing.normalize()
      if (facing.z > 0) facing.negate()
      // Which folds carry this row. The first one starts on her shoulder.
      const s = t * bones.length,
        i = Math.min(bones.length - 1, Math.floor(s)),
        f = Math.min(1, s - i)
      const ease = f * f * (3 - 2 * f)
      const held: [number, number][] =
        i === 0
          ? [
              [bones[0], 0.35 + 0.65 * ease],
              [chest, 0.65 * (1 - ease)],
            ]
          : [
              [bones[i], 0.5 + 0.5 * ease],
              [bones[i - 1], 0.5 * (1 - ease)],
            ]
      row.push(sheet.point(p, facing, metal[k] * gold, 0.72 + 0.28 * Math.min(1, t * 3), held))
    }
    grid.push(row)
  }
  for (let j = 0; j < rows; j++)
    for (let k = 0; k < lanes.length - 1; k++) {
      if (lanes[k] === lanes[k + 1]) continue
      const [a, b, c, d] = [grid[j][k], grid[j][k + 1], grid[j + 1][k + 1], grid[j + 1][k]]
      sheet.index.push(a, b, c, a, c, d)
    }
}

// Adds the new points to every stream of the mesh and returns what each of its
// index sets has to gain.
export function adorn(mesh: T.SkinnedMesh, plain: [number, number]) {
  const { skeleton, geometry: geo } = mesh
  const named = (name: string) => skeleton.bones.findIndex((b) => b.name === name)
  // Longer hair first. The mesh stretches between the same bones.
  for (const name of ['Tail2', 'Tail3', 'Tail4']) skeleton.bones[named(name)].position.multiplyScalar(1.34)
  const chest = named('UpperChest'),
    top = skeleton.bones[chest]
  const home = (bone: number) =>
    new T.Vector3().setFromMatrixPosition(skeleton.boneInverses[bone].clone().invert())
  const join = (bone: T.Bone, name: string, at: T.Vector3) => {
    bone.name = name
    skeleton.bones.push(bone)
    skeleton.boneInverses.push(new T.Matrix4().makeTranslation(-at.x, -at.y, -at.z))
    return skeleton.bones.length - 1
  }
  const origin = home(chest),
    head = named('Head')
  const sheet = new Sheet()
  // The crown turns on a joint of its own.
  const mount = new T.Bone()
  mount.position.subVectors(brow, home(head))
  skeleton.bones[head].add(mount)
  crown(sheet, join(mount, 'Crown', brow))
  for (const side of [1, -1]) {
    const own: number[] = []
    let hang: T.Object3D = top
    const from = origin.clone()
    for (const [i, name] of folds.entries()) {
      const at = new T.Vector3(...fall[i])
      at.x *= side
      const bone = new T.Bone()
      bone.position.subVectors(at, from)
      hang.add(bone)
      hang = bone
      from.copy(at)
      own.push(join(bone, (side > 0 ? 'L' : 'R') + name, at))
    }
    mantle(sheet, side, own, chest)
  }
  skeleton.init()
  const first = geo.attributes.position.count
  const streams: Record<string, [number[], number]> = {
    position: [sheet.position, 1],
    relief: [sheet.relief, 127],
    veil: [sheet.veil, 1],
    color: [sheet.color, 1],
    skinIndex: [sheet.skinIndex, 1],
    skinWeight: [sheet.skinWeight, 65535],
    uv: [Array.from({ length: sheet.size }, () => plain).flat(), 65535],
  }
  for (const [name, [extra, scale]] of Object.entries(streams)) {
    const old = geo.attributes[name] as T.BufferAttribute
    const { itemSize, normalized, count } = old
    const source = (old as unknown as T.InterleavedBufferAttribute).data
    const Kind = old.array.constructor as new (n: number) => Uint8Array
    const all = new Kind((count + sheet.size) * itemSize)
    if (source) {
      const { offset } = old as unknown as T.InterleavedBufferAttribute
      for (let v = 0; v < count; v++)
        for (let k = 0; k < itemSize; k++)
          all[v * itemSize + k] = source.array[v * source.stride + offset + k]
    } else all.set(old.array as Uint8Array)
    for (let i = 0; i < extra.length; i++)
      all[count * itemSize + i] = scale > 1 ? Math.round(extra[i] * scale) : extra[i]
    geo.setAttribute(name, new T.BufferAttribute(all, itemSize, normalized))
  }
  return { first, count: sheet.size, index: sheet.index.map((i) => i + first) }
}

// A fight is seen from the side, and a crown seen from the side is a line. Hers
// comes round to meet the lens, the way a painter would have set it behind her.
const look = new T.Vector3(),
  turned = new T.Quaternion()
export function present(crown: T.Object3D | undefined, eye: T.Vector3, dt: number) {
  if (!crown?.parent) return
  const own = crown.userData as { side?: number; yaw?: number }
  crown.parent.getWorldQuaternion(turned).invert()
  look.copy(eye).applyQuaternion(turned)
  // The right-hand fighter is a mirror image, and her left is on the other side.
  if (crown.matrixWorld.determinant() < 0) look.x *= -1
  // Both faces are alike, so half a turn is no turn at all. Close to edge-on it
  // stays on the side it was, and doesn't flip with every step of the camera.
  let angle = Math.atan(look.x / (look.z || 1e-6))
  if (own.side && angle * own.side < 0 && Math.abs(angle) > 1.1) angle += own.side * Math.PI
  own.side = Math.sign(angle) || 1
  const want = Math.max(-0.98, Math.min(0.98, angle))
  own.yaw = own.yaw === undefined ? want : own.yaw + (want - own.yaw) * (1 - Math.exp(-9 * dt))
  crown.rotation.y = own.yaw
  crown.updateMatrixWorld(true)
}
