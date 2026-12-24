import type { Vector3 as V } from 'three/webgpu'
const { min, max, sin, PI } = Math
export const clamp = (x: number, a = 0, b = 1) => min(max(x, a), b)
export const ramp = (a: number, b: number, t: number) => {
  const r = clamp((t - a) / (b - a))
  return r * r * (3 - 2 * r)
}
export const bell = (a: number, b: number, t: number) => sin(PI * clamp((t - a) / (b - a))) ** 2

export function move(p: V, a: number, x: number, y: number, z: number) {
  p.x += (x - p.x) * a
  p.y += (y - p.y) * a
  p.z += (z - p.z) * a
}
export function add(p: V, a: number, x: number, y: number, z: number) {
  p.x += x * a
  p.y += y * a
  p.z += z * a
}
