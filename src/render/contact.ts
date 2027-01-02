import { Vector3 } from 'three/webgpu'
import type { Actor } from './model.ts'
import { hand } from './limbs.ts'
import type { Reaction, Strike } from '../sim/moves.ts'

// The end of each striking limb, from its own bone, and how thick it is there.
const ends: Record<string, readonly [number, number, number, number]> = {
  LHand: [0.07, 0, 0, 0.05],
  RHand: [-0.07, 0, 0, 0.05],
  LFoot: [0, -0.042, 0.06, 0.05],
  RFoot: [0, -0.042, 0.06, 0.05],
  RLowerArm: [0, 0, 0, 0.05],
  RUpperArm: [0, 0, 0, 0.08],
  RLowerLeg: [0.02, -0.023, 0.044, 0.04],
  Head: [0, 0.119, 0.083, 0],
}
// What a blow can land on: a point on a bone, and how much of her is round it.
const marks: Record<'high' | 'mid' | 'low', readonly (readonly [string, number, number])[]> = {
  high: [['Head', 0.1, 0.105]],
  mid: [
    ['UpperChest', 0.03, 0.105],
    ['Chest', 0.03, 0.1],
    ['Spine', 0, 0.1],
    ['Hips', 0, 0.11],
  ],
  low: [
    ['LLowerLeg', -0.2, 0.06],
    ['RLowerLeg', -0.2, 0.06],
    ['LFoot', 0, 0.06],
    ['RFoot', 0, 0.06],
  ],
}
const tip = new Vector3(),
  at = new Vector3(),
  way = new Vector3()
/** How far along the ground between them a blow stops short of what it hit, in
 * metres. Below zero it has gone in. */
export function short(by: Actor, her: Actor, move: Strike, reaction: Reaction) {
  const limb = hand[move]
  const [x, y, z, thick] = ends[limb]
  by.bones[limb].localToWorld(tip.set(x, y, z))
  way.subVectors(her.figure.position, by.figure.position).setY(0).normalize()
  let least = Infinity
  for (const [bone, up, round] of marks[reaction === 'legs' ? 'low' : reaction === 'body' ? 'mid' : 'high'])
    least = Math.min(
      least,
      her.bones[bone]
        .localToWorld(at.set(0, up, 0))
        .sub(tip)
        .dot(way) - round,
    )
  return least - thick
}
