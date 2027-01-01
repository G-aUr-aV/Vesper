// Keep the editable GLBs self-contained. Only the distributable copies
// get standard EXT_meshopt_compression and EXT_texture_webp buffer views.
import { MeshoptEncoder as encoder, MeshoptDecoder as decoder } from 'meshoptimizer'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import sharp from 'sharp'
import { identities, star } from '../src/sim/moves.ts'

const ext = 'EXT_meshopt_compression'
const webp = 'EXT_texture_webp'
const pad = (n) => -n & 3
const number = (n) => {
  const b = Buffer.alloc(4)
  b.writeUInt32LE(n)
  return b
}
await Promise.all([encoder.ready, decoder.ready])
async function pack(id) {
  const raw = fs.readFileSync('public/art/' + id + '.glb')
  const end = 20 + raw.readUInt32LE(12)
  const doc = JSON.parse(raw.subarray(20, end))
  const bin = raw.subarray(end + 8)
  const mesh = doc.meshes[0]
  const primitive = mesh.primitives[0]
  const original = doc.bufferViews
  const pieces = []
  let size = 0,
    fallback = 0
  function store(bytes) {
    const byteOffset = size
    pieces.push(bytes, Buffer.alloc(pad(bytes.length)))
    size += bytes.length + pad(bytes.length)
    return { buffer: 0, byteOffset, byteLength: bytes.length }
  }
  function read(i) {
    const { byteOffset, byteLength } = original[i]
    return bin.subarray(byteOffset, byteOffset + byteLength)
  }
  function compressed(bytes, count, mode, position = false) {
    const byteStride = bytes.length / count
    const offset = fallback
    fallback += bytes.length + pad(bytes.length)
    const filter = position ? 'EXPONENTIAL' : 'NONE'
    const input = position
      ? encoder.encodeFilterExp(
          new Float32Array(bytes.buffer, bytes.byteOffset, count * 3),
          count,
          byteStride,
          17,
          'SharedComponent',
        )
      : bytes
    const encoded = encoder.encodeGltfBuffer(input, count, byteStride, mode, 0)
    // Verify every baked stream. Index compression may cyclically rotate
    // triangles. Winding, joint indices, weights, UVs and ink stay exact.
    const output = new Uint8Array(bytes.length)
    decoder.decodeGltfBuffer(output, count, byteStride, encoded, mode, filter)
    if (position) {
      const a = new Float32Array(output.buffer),
        b = new Float32Array(bytes.buffer, bytes.byteOffset, a.length)
      for (let i = 0; i < a.length; i++)
        assert.ok(Math.abs(a[i] - b[i]) <= 0.000016, 'position error > 16 microns')
    } else if (mode === 'TRIANGLES') {
      const a = new Uint16Array(output.buffer),
        b = new Uint16Array(bytes.buffer, bytes.byteOffset, a.length)
      for (let i = 0; i < a.length; i += 3) {
        let same = false
        for (let r = 0; r < 3; r++)
          if (a[i] === b[i + r] && a[i + 1] === b[i + ((r + 1) % 3)] && a[i + 2] === b[i + ((r + 2) % 3)])
            same = true
        assert.ok(same, 'triangle order changed')
      }
    } else assert.ok(bytes.equals(output), 'attribute changed')
    return {
      buffer: 1,
      byteOffset: offset,
      byteLength: bytes.length,
      extensions: { [ext]: { ...store(encoded), count, mode, byteStride, filter } },
    }
  }
  doc.bufferViews = []
  for (const [i, view] of original.entries()) {
    const a = doc.accessors.find((a) => a.bufferView === i)
    if (i === doc.images[0].bufferView) {
      const texture = await sharp(read(i)).webp({ quality: 93, effort: 5, smartSubsample: true }).toBuffer()
      doc.bufferViews.push(store(texture))
    } else if (view.target) {
      const mode = view.target === 34963 ? 'TRIANGLES' : 'ATTRIBUTES'
      doc.bufferViews.push({
        ...compressed(read(i), a.count, mode, a === doc.accessors[primitive.attributes.POSITION]),
        target: view.target,
      })
    } else doc.bufferViews.push(store(read(i)))
  }
  mesh.extras.detail = mesh.extras.detail.map(({ start, count }) => {
    const data = bin.subarray(start, start + 2 * count)
    const view = doc.bufferViews.push(compressed(data, count, 'TRIANGLES')) - 1
    return { view, count }
  })
  doc.images[0].mimeType = 'image/webp'
  doc.textures[0] = { extensions: { [webp]: { source: 0 } } }
  doc.buffers = [{ byteLength: size }, { byteLength: fallback, extensions: { [ext]: { fallback: true } } }]
  delete doc.extras
  doc.extensionsUsed.push(ext, webp)
  doc.extensionsRequired = [ext, webp]
  const json = Buffer.from(JSON.stringify(doc))
  const n = json.length + pad(json.length)
  const packed = Buffer.concat([
    raw.subarray(0, 8),
    number(28 + n + size),
    number(n),
    Buffer.from('JSON'),
    json,
    Buffer.alloc(n - json.length, 32),
    number(size),
    Buffer.from('BIN\0'),
    ...pieces,
  ])
  fs.writeFileSync('dist/art/' + id + '.glb', packed)
  await portrait(id)
  console.log(id, raw.length, '→', packed.length)
}
async function portrait(id) {
  const file = 'dist/art/' + id
  await sharp('public/art/' + id + '.png')
    .webp({ quality: 92, effort: 5, smartSubsample: true })
    .toFile(file + '.webp')
  fs.unlinkSync(file + '.png')
}
for (const id of identities) await pack(id)
// The evening star is dressed from the others' models and only needs a picture.
await portrait(star)
