import * as T from 'three/webgpu'
import { uniform } from 'three/tsl'
import type { Arena } from '../arenas'

// Where the light of each painted sky comes from. `u` is the spot on the
// panorama, so the rim on a shoulder follows the sun as the camera circles.
type Source = { u: number; height: number; color: number; power: number }
type Mood = {
  // The brightest thing in the sky, and whatever glows on the far side of it.
  sun: Source
  glow: Source
  // The cast of the lit side, and what the unlit side of a body falls to.
  day: [number, number, number]
  shade: number
  // How much of a fighter a polished floor gives back.
  gloss: number
}
const moods: Record<Arena, Mood> = {
  panorama: {
    sun: { u: 0.2465, height: 0.34, color: 0xffb066, power: 1 },
    glow: { u: 0.755, height: 0.3, color: 0xd569ff, power: 0.74 },
    day: [1.08, 1.01, 0.98],
    shade: 0xa48fd2,
    gloss: 0.2,
  },
  shrine: {
    sun: { u: 0.498, height: 0.62, color: 0xdcd6ff, power: 0.95 },
    glow: { u: 0.02, height: 0.16, color: 0xffa36b, power: 0.62 },
    day: [1, 1, 1.07],
    shade: 0x8f86d6,
    gloss: 0.24,
  },
  neon: {
    sun: { u: 0.55, height: 0.4, color: 0x58e6ff, power: 0.92 },
    glow: { u: 0.22, height: 0.34, color: 0xff5ba6, power: 0.94 },
    day: [0.98, 1.03, 1.08],
    shade: 0x7f88d8,
    gloss: 0.34,
  },
  summit: {
    sun: { u: 0.62, height: 0.9, color: 0xfff3df, power: 0.84 },
    glow: { u: 0.12, height: 0.3, color: 0x8fd2ff, power: 0.66 },
    day: [1.05, 1.05, 1.05],
    shade: 0x9db4dd,
    gloss: 0.15,
  },
  tide: {
    sun: { u: 0.511, height: 0.3, color: 0xffcf6e, power: 1 },
    glow: { u: 0.01, height: 0.3, color: 0x6be6c4, power: 0.58 },
    day: [1.09, 1.03, 0.94],
    shade: 0xb794b0,
    gloss: 0.17,
  },
  evenfall: {
    sun: { u: 0.5, height: 0.36, color: 0xffc98a, power: 1 },
    glow: { u: 0.02, height: 0.4, color: 0x8f8cff, power: 0.8 },
    day: [1.07, 0.99, 1.02],
    shade: 0x9684dc,
    gloss: 0.3,
  },
}
// One set of uniforms lights both fighters. Everything here is display colour,
// like the paint it falls on.
export const light = {
  key: uniform(new T.Vector3(0, 1, 0)),
  day: uniform(new T.Color(1, 1, 1)),
  shade: uniform(new T.Color(0xa48fd2)),
  sun: uniform(new T.Vector3(0, 0.3, -1)),
  sunColor: uniform(new T.Color(0xffb066)),
  glow: uniform(new T.Vector3(0, 0.3, 1)),
  glowColor: uniform(new T.Color(0xd569ff)),
  // A blow lights the bodies around it for a few frames.
  flash: uniform(new T.Vector3()),
  flashColor: uniform(new T.Color(0, 0, 0)),
  // Where shadows fall, as metres along the floor for each metre of height.
  cast: uniform(new T.Vector2()),
  // Which way round the printed floor is laid, as a cosine and a sine.
  laid: uniform(new T.Vector2(1, 0)),
  gloss: uniform(0),
  // The sky and the boards go dark for the blows that decide a round, and the
  // fighters do not.
  dim: uniform(1),
  // How far above white the things that burn may go. Only a picture that is
  // developed afterwards has anywhere to put it.
  heat: uniform(0),
  // How far the sky has gone over to the evening star. At 1 the painting keeps
  // its shapes, loses its day, and star trails turn above it.
  night: uniform(0),
}
const right = new T.Vector3(),
  ahead = new T.Vector3()
function aim(out: T.Vector3, source: Source, origin: number) {
  const a = (source.u - origin) * 2 * Math.PI
  out.set(Math.sin(a), source.height, -Math.cos(a)).normalize()
}
// `origin` is the part of the panorama that the first camera faces.
export function illuminate(arena: Arena, origin: number) {
  const mood = moods[arena]
  aim(light.sun.value, mood.sun, origin)
  aim(light.glow.value, mood.glow, origin)
  light.sunColor.value.setHex(mood.sun.color, T.NoColorSpace).multiplyScalar(mood.sun.power)
  light.glowColor.value.setHex(mood.glow.color, T.NoColorSpace).multiplyScalar(mood.glow.power)
  light.shade.value.setHex(mood.shade, T.NoColorSpace)
  light.day.value.setRGB(...mood.day)
  light.gloss.value = mood.gloss
  const { x, z } = light.sun.value,
    flat = Math.hypot(x, z) || 1
  light.cast.value.set((-x / flat) * 0.74, (-z / flat) * 0.74)
}
// The key light rides over the camera's left shoulder, so a face is never
// lost to the dark side whichever way the ring has turned.
export function follow(camera: T.Camera) {
  camera.getWorldDirection(ahead)
  right.set(1, 0, 0).applyQuaternion(camera.quaternion)
  light.key.value.set(0, 0.72, 0).addScaledVector(right, -0.52).addScaledVector(ahead, -0.56).normalize()
}
