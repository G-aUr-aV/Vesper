// Bake index-only detail levels. All share the same UVs, vertex weights and skeleton. No mesh processing, WASM or runtime decoders on the phone.
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer'
import fs from 'node:fs'
import assert from 'node:assert/strict'
await Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready])
function u32(n) {
  const v = Buffer.alloc(4)
  v.writeUInt32LE(n)
  return v
}
function chunk(type, src, fill = 0) {
  const pad = Buffer.alloc(-src.length & 3, fill)
  return Buffer.concat([u32(src.length + pad.length), Buffer.from(type), src, pad])
}
function readNormals(id, name) {
  const buf = fs.readFileSync(`.temp/${id}-${name}.normals`)
  return new Float32Array(buf.buffer, buf.byteOffset, buf.byteLength / 4)
}
const selected = process.argv.slice(2)
for (const id of selected.length ? selected : ['kaia', 'elara', 'rumi', 'zuri', 'veyra', 'tara']) {
  const src = fs.readFileSync('public/art/' + id + '.glb')
  const length = src.readUInt32LE(12)
  const model = JSON.parse(src.subarray(20, 20 + length))
  const raw = src.subarray(
    28 + length,
    28 + length + (model.extras?.sourceSize || model.buffers[0].byteLength),
  )
  const pieces = [raw]
  let count = raw.length
  const data = (ix, n = 3) => {
    const a = model.accessors[ix],
      v = model.bufferViews[a.bufferView]
    const T = a.componentType === 5123 ? Uint16Array : Float32Array
    return new T(raw.buffer, raw.byteOffset + v.byteOffset, a.count * n)
  }
  for (const m of model.meshes) {
    const p = m.primitives[0]
    const pos = data(p.attributes.POSITION),
      normal = readNormals(id, m.name),
      uv = data(p.attributes.TEXCOORD_0, 2)
    assert.equal(normal.length, pos.length)
    assert.ok(model.accessors[p.attributes.TEXCOORD_0].normalized)
    const indices = new Uint32Array(data(p.indices, 1))
    const attrs = new Float32Array((pos.length / 3) * 5)
    for (let i = 0; i * 3 < pos.length; i++) {
      attrs.set(normal.subarray(i * 3, i * 3 + 3), i * 5)
      attrs[i * 5 + 3] = uv[i * 2] / 65535
      attrs[i * 5 + 4] = uv[i * 2 + 1] / 65535
    }
    const lod = []
    // Normals keep seams and facial contours intact. Use the largest error budget
    // on detail below a pixel, including the undersides of hair and stitching.
    for (const [target, err] of [
      [9200, 0.0105],
      [23800, 0.0043],
    ]) {
      const [simplified, deviation] = MeshoptSimplifier.simplifyWithAttributes(
        indices,
        pos,
        3,
        attrs,
        5,
        [0.002, 0.002, 0.002, 0.05, 0.05],
        null,
        target * 3,
        err,
        ['ErrorAbsolute', 'Prune'],
      )
      assert.ok(simplified.length && simplified.length < indices.length)
      // Reorder triangles for reuse of already transformed vertices. Preserve
      // the indices themselves, since the high quality skin owns all attributes.
      const [remap] = MeshoptEncoder.reorderMesh(simplified, true, false)
      const reverse = new Uint16Array(remap.length)
      for (let i = 0; i < remap.length; i++) if (remap[i] !== 0xffffffff) reverse[remap[i]] = i
      const ordered = Uint16Array.from(simplified, (i) => reverse[i])
      const bytes = Buffer.from(ordered.buffer)
      lod.push({ start: count, count: ordered.length })
      count += bytes.length
      pieces.push(bytes)
      console.log(
        id,
        m.name,
        indices.length / 3,
        'to',
        ordered.length / 3,
        (deviation * 1000).toFixed(2) + ' mm',
      )
    }
    m.extras = { ...m.extras, detail: lod }
  }
  const binary = Buffer.concat(pieces)
  model.buffers[0].byteLength = binary.length
  model.extras = { sourceSize: raw.length }
  const json = chunk('JSON', Buffer.from(JSON.stringify(model)), 32)
  const bin = chunk('BIN\0', binary)
  fs.writeFileSync(
    'public/art/' + id + '.glb',
    Buffer.concat([src.subarray(0, 8), u32(12 + bin.length + json.length), json, bin]),
  )
}
