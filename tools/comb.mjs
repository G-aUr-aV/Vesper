// Comb long hair flat against the head it grows from.
//
// The sculptor hangs the whole sheet of hair on its first loose bone, roots and
// all, so a hard turn lifted it off her like a lid and showed the scalp under
// it. This gives the roots back to the head and leaves the rest to swing. It
// writes shares in place, so the detail levels and the shading still hold, and
// running it twice gives the same model as running it once.
//
//   node tools/comb.mjs
import fs from 'node:fs'
import assert from 'node:assert/strict'

// Above `top` a point belongs to the head, and below `loose` to the hair.
const combs = { veyra: { top: 1.6, loose: 1.44 }, rumi: { top: 1.6, loose: 1.47 } }

for (const [id, { top, loose }] of Object.entries(combs)) {
  const file = `public/art/${id}.glb`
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
    weights = start('WEIGHTS_0')
  const bone = (name) => model.skins[0].joints.findIndex((n) => model.nodes[n].name === name)
  const head = bone('Head'),
    tails = new Set([0, 1, 2, 3, 4].map((n) => bone('Tail' + n)))
  assert.ok(head >= 0 && !tails.has(-1), id)
  let combed = 0
  for (let i = 0; i < model.accessors[attributes.POSITION].count; i++) {
    const y = data.readFloatLE(place + i * 12 + 4)
    if (y <= loose) continue
    const slots = [0, 1, 2, 3].map((k) => ({
      joint: data[joints + i * 4 + k],
      share: data.readUInt16LE(weights + i * 8 + k * 2),
    }))
    const hung = slots.filter((s) => s.share && tails.has(s.joint))
    // A point that shares itself with the head already has been combed.
    if (!hung.length || slots.some((s) => s.share && s.joint === head)) continue
    const t = Math.min(1, (y - loose) / (top - loose))
    const hold = t * t * (3 - 2 * t)
    const sum = hung.reduce((n, s) => n + s.share, 0)
    const kept = hung
      .sort((p, q) => q.share - p.share)
      .slice(0, 3)
      .map((s) => ({ joint: s.joint, share: Math.round(s.share * (1 - hold)) }))
      .filter((s) => s.share)
    const own = kept.reduce((n, s) => n + s.share, 0)
    if (own === sum) continue
    const next = [{ joint: head, share: sum - own }, ...kept]
    for (let k = 0; k < 4; k++) {
      const s = next[k] ?? { joint: 0, share: 0 }
      data[joints + i * 4 + k] = s.joint
      data.writeUInt16LE(s.share, weights + i * 8 + k * 2)
    }
    combed++
  }
  fs.writeFileSync(file, data)
  console.log(id, combed, 'roots combed')
}
