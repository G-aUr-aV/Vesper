import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { validateBytes } from 'gltf-validator'
import assert from 'node:assert/strict'
import { identities } from '../src/sim/moves.ts'
for (const id of identities) {
  test(id + ' is a valid, self-contained glTF with one unlit skinned illustration', async () => {
    const src = readFileSync('public/art/' + id + '.glb')
    const report = await validateBytes(new Uint8Array(src), { uri: id + '.glb' })
    assert.equal(report.issues.numErrors, 0, JSON.stringify(report.issues.messages.slice(0, 2)))
    assert.equal(report.issues.numWarnings, 0)
    const gltf = JSON.parse(src.subarray(20, src.readUInt32LE(12) + 20))
    assert.ok(gltf.images.every((image) => image.bufferView !== undefined && !image.uri))
    assert.ok(gltf.buffers.every((buffer) => !buffer.uri))
    const pieces = gltf.nodes.filter((n) => n.skin === 0)
    assert.deepEqual(
      pieces.map((m) => m.name),
      ['Weave'],
    )
    assert.equal(gltf.meshes.length, 1)
    assert.equal(gltf.meshes[0].primitives.length, 1)
    assert.ok(!gltf.meshes[0].primitives[0].targets)
    assert.ok(gltf.materials[0].extensions.KHR_materials_unlit)
    // The optional alternate index lists share full-resolution vertex data.
    // Validate the actual ranges consumed by WebGL and WebGPU.
    const offset = 28 + src.readUInt32LE(12)
    for (const mesh of gltf.meshes) {
      const pri = mesh.primitives[0]
      const high = gltf.accessors[pri.indices].count
      const max = gltf.accessors[pri.attributes.POSITION].count
      const detail = mesh.extras.detail
      assert.equal(detail.length, 2)
      assert.ok(0 < detail[0].count && detail[0].count < detail[1].count && detail[1].count < high)
      for (const level of detail) {
        assert.equal(level.count % 3, 0)
        assert.ok(
          level.start >= gltf.extras.sourceSize &&
            level.start + 2 * level.count <= gltf.buffers[0].byteLength,
        )
        const indices = new Uint16Array(src.buffer, src.byteOffset + offset + level.start, level.count)
        assert.ok(indices.every((i) => i < max))
      }
    }
    const joints = gltf.skins[0].joints.map((j) => gltf.nodes[j].name)
    for (const name of ['Head', 'LFoot', 'RFoot', 'LHand', 'RHand', 'Tail4', 'LTassel', 'RTassel'])
      assert.ok(joints.includes(name))
  })
}
