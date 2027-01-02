// Open a finished fighter, change her points or her painting, and close her up.
//
// Saving drops the detail levels, so run tools/detail.mjs and tools/relief.mjs
// on her afterwards.
import fs from 'node:fs'

const u32 = (n) => {
  const b = Buffer.alloc(4)
  b.writeUInt32LE(n)
  return b
}
const chunk = (type, src, fill = 0) => {
  const pad = Buffer.alloc(-src.length & 3, fill)
  return Buffer.concat([u32(src.length + pad.length), Buffer.from(type), src, pad])
}

export function open(id) {
  const file = `public/art/${id}.glb`
  const src = fs.readFileSync(file)
  const length = src.readUInt32LE(12)
  const model = JSON.parse(src.subarray(20, 20 + length))
  const { attributes, indices } = model.meshes[0].primitives[0]
  const bytes = (v) => {
    const { byteOffset = 0, byteLength } = model.bufferViews[v]
    return Buffer.from(src.subarray(28 + length + byteOffset, 28 + length + byteOffset + byteLength))
  }
  const view = (name) => model.accessors[attributes[name]].bufferView
  const picture = model.images[0].bufferView,
    relief = view('_RELIEF'),
    order = model.accessors[indices].bufferView
  const views = Array.from({ length: picture + 1 }, (_, v) => bytes(v)),
    normal = bytes(relief)
  return {
    model,
    normal,
    /** The bytes of one attribute, to be written in place. */
    points: (name) => views[view(name)],
    get triangles() {
      const flat = new Uint16Array(Uint8Array.from(views[order]).buffer)
      return Array.from({ length: flat.length / 3 }, (_, i) => [...flat.subarray(i * 3, i * 3 + 3)])
    },
    set triangles(list) {
      views[order] = Buffer.from(Uint16Array.from(list.flat()).buffer)
      model.accessors[indices].count = list.length * 3
    },
    get picture() {
      return views[picture]
    },
    set picture(data) {
      views[picture] = data
    },
    save() {
      const pieces = []
      let size = 0
      const put = (ix, data) => {
        model.bufferViews[ix].byteOffset = size
        model.bufferViews[ix].byteLength = data.length
        const pad = Buffer.alloc(-data.length & 3)
        pieces.push(data, pad)
        size += data.length + pad.length
      }
      views.forEach((data, ix) => put(ix, data))
      model.extras = { sourceSize: size }
      put(relief, normal)
      const binary = Buffer.concat(pieces)
      model.buffers[0].byteLength = binary.length
      const json = chunk('JSON', Buffer.from(JSON.stringify(model)), 32),
        bin = chunk('BIN\0', binary)
      fs.writeFileSync(
        file,
        Buffer.concat([src.subarray(0, 8), u32(12 + json.length + bin.length), json, bin]),
      )
    },
  }
}
