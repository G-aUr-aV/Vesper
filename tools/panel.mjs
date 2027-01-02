// Set a violet panel in the back of Veyra's suit, from her belt to her
// shoulder blades. Black from collar to sash, her back was a hole in the
// picture whenever she stood on the left. It paints in place, so nothing else
// about the model moves, and running it twice gives the same as running it once.
//
//   node tools/panel.mjs
import fs from 'node:fs'
import assert from 'node:assert/strict'

const file = 'public/art/veyra.glb'
const suit = [0.008, 0.003, 0.022]
const silk = [0.115, 0.026, 0.4]
const ramp = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

const data = fs.readFileSync(file)
const length = data.readUInt32LE(12)
const model = JSON.parse(data.subarray(20, 20 + length))
const { attributes } = model.meshes[0].primitives[0]
const start = (name) => {
  const { bufferView, byteOffset = 0 } = model.accessors[attributes[name]]
  return 28 + length + (model.bufferViews[bufferView].byteOffset ?? 0) + byteOffset
}
const place = start('POSITION'),
  joints = start('JOINTS_0'),
  weights = start('WEIGHTS_0'),
  ink = start('COLOR_0')
const trunk = new Set(
  model.skins[0].joints.flatMap((n, i) => (/Hips|Spine|Chest/.test(model.nodes[n].name) ? [i] : [])),
)
let painted = 0
for (let i = 0; i < model.accessors[attributes.POSITION].count; i++) {
  const [x, y, z] = [0, 4, 8].map((at) => data.readFloatLE(place + i * 12 + at))
  if (y < 1 || y > 1.42 || z > 0.02 || Math.abs(x) > 0.2) continue
  const shares = [0, 1, 2, 3].map((k) => data.readUInt16LE(weights + i * 8 + k * 2))
  const most = shares.indexOf(Math.max(...shares))
  if (!trunk.has(data[joints + i * 4 + most])) continue
  const now = [0, 1, 2].map((c) => data.readUInt16LE(ink + i * 8 + c * 2) / 65535)
  // Only the suit itself, black or already violet. Not the belt or the braid.
  const done = Math.max(0, (now[2] - suit[2]) / (silk[2] - suit[2]))
  if (now.some((n, c) => Math.abs(n - suit[c] - (silk[c] - suit[c]) * done) > 0.018)) continue
  const edge = 0.018 + 0.125 * Math.min(1, Math.max(0, (y - 1.02) / 0.34)) ** 1.5
  const k = (1 - ramp(edge - 0.012, edge + 0.014, Math.abs(x))) * ramp(0.01, -0.03, z)
  if (k <= 0) continue
  for (let c = 0; c < 3; c++)
    data.writeUInt16LE(Math.round(65535 * (suit[c] + (silk[c] - suit[c]) * k)), ink + i * 8 + c * 2)
  painted++
}
assert.ok(painted > 200, `only ${painted}`)
fs.writeFileSync(file, data)
console.log(`veyra: ${painted} points of her back`)
