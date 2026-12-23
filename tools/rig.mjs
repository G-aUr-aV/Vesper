import fs from 'node:fs'
import { Bone, Group, Vector3 } from 'three/webgpu'
import { Animator, standing } from '../src/render/pose.ts'
import { moves } from '../src/sim/moves.ts'

export function rig(id) {
  const file = fs.readFileSync('public/art/' + id + '.glb')
  const gltf = JSON.parse(file.subarray(20, file.readUInt32LE(12) + 20))
  const objects = gltf.nodes.map((n) => {
    const bone = new Bone()
    if (n.translation) bone.position.fromArray(n.translation)
    bone.name = n.name
    return bone
  })
  const figure = new Group()
  for (let [i, n] of gltf.nodes.entries()) for (const c of n.children ?? []) objects[i].add(objects[c])
  figure.add(objects[0])
  const bones = Object.fromEntries(objects.map((o) => [o.name, o]))
  const actor = { figure, id, bones }
  return new Animator(actor)
}
export const point = (b, x = 0, y = 0, z = 0) => b.localToWorld(new Vector3(x, y, z))
export function reach(b) {
  return Math.max(
    point(b.LFoot, 0, -0.06, 0.172).z,
    point(b.RFoot, 0, -0.06, 0.172).z,
    point(b.LHand, 0.11).z,
    point(b.RHand, -0.11).z,
    point(b.LLowerLeg).z,
    point(b.RLowerLeg).z,
  )
}
export function sole(b) {
  let low = 5
  for (const x of [-0.043, 0, 0.043])
    for (const z of [-0.04, 0.15, 0.198]) low = Math.min(low, point(b, x, -0.094, z).y)
  return low
}
if (import.meta.main) {
  for (const id of ['kaia', 'elara']) {
    const a = rig(id)
    for (const [key, m] of Object.entries({ ready: { end: 60 }, walk: { end: 60 }, ...moves })) {
      let loss = 0,
        high = 0,
        hit = 0,
        contact = 0,
        drop = 2
      for (let t = 0; t < m.end; t++) {
        const state = {
          ...standing(t / 60),
          ...(key === 'walk' ? { forward: 1.66, walk: (t / 60) * 1.66 } : { action: key }),
          tick: t,
        }
        a.actor.figure.rotation.set(0, 0, 0)
        a.apply(state, 1 / 60, true)
        const { bones: b } = a.actor
        const y = Math.min(sole(b.LFoot), sole(b.RFoot))
        if (y < loss) loss = y
        if (y > high) high = y
        if (t === m.start) {
          hit = reach(b)
          contact = hit - m.range
          drop = y
        }
      }
      console.log(
        id,
        key,
        Math.round(loss * 1000),
        Math.round(high * 1000),
        Math.round(drop * 1000),
        Math.round(hit * 1000),
        Math.round(contact * 1000),
      )
    }
  }
}
