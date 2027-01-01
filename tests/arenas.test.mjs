import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import sharp from 'sharp'
import { arenas } from '../src/arenas.ts'
import { sectorOf, sectors, sheetSize, sheets, trimmings } from '../src/render/trimmings.ts'

const file = (name) => 'public/art/' + name + '.webp'
const size = async (name) => {
  const { width, height } = await sharp(file(name)).metadata()
  return [width, height]
}
for (const venue of Object.keys(arenas))
  test(arenas[venue].name + ' has its painting, its floor and a map of what moves in it', async () => {
    assert.ok(existsSync(file(venue === 'panorama' ? 'mat' : venue + '-mat')))
    const [w, h] = await size(venue)
    const [x, y] = await size(venue + '-life')
    // The map lies over the painting, so both must be the same shape.
    assert.ok(Math.abs(w / h / (x / y) - 1) < 0.01, `${w}x${h} and ${x}x${y}`)
  })
test('the map marks lights, air and water or leaves, and never everything at once', async () => {
  for (const venue of Object.keys(arenas)) {
    const { data, info } = await sharp(file(venue + '-life'))
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    const sum = [0, 0, 0]
    for (let i = 0; i < data.length; i += 3) for (let k = 0; k < 3; k++) sum[k] += data[i + k] / 255
    const part = sum.map((v) => v / (info.width * info.height))
    assert.ok(part[0] > 0.05, venue + ' has air that drifts')
    assert.ok(part[2] < 0.2, venue + ' is not all lamps')
  }
})

// Inside this radius somebody could be standing.
const rim = 6.36
for (const venue of Object.keys(arenas))
  test(
    arenas[venue].name + ' hangs its own things around the ring, out of reach of a fighter',
    async () => {
      assert.deepEqual(await size(venue + '-trim'), [sheetSize, sheetSize])
      for (const [name, [x, y, w, h]] of Object.entries(sheets[venue]))
        assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= sheetSize && y + h <= sheetSize, name)
      const { pivot, reach, uv, mood, index } = trimmings(venue)
      const count = pivot.length / 3
      assert.equal(reach.length, count * 4)
      assert.equal(uv.length, count * 2)
      assert.equal(mood.length, count * 4)
      assert.ok([...pivot, ...reach, ...uv, ...mood].every(Number.isFinite))
      assert.ok(index.every((i) => i >= 0 && i < count))
      assert.ok(index.length / 3 <= 1200, index.length / 3 + ' triangles')
      // A halo is no picture. It is measured from its middle instead.
      for (let i = 0; i < count; i++)
        for (const v of [uv[i * 2], uv[i * 2 + 1]])
          assert.ok(v >= (mood[i * 4 + 3] >= 2 ? -1 : 0) && v <= 1)
      for (let i = 0; i < pivot.length; i += 3)
        assert.ok(Math.hypot(pivot[i], pivot[i + 2]) > rim, 'nothing hangs over the mat')
    },
  )
test('the ring is cut into equal parts that go once around', () => {
  const met = Array.from({ length: 360 }, (_, i) => {
    const a = ((i + 0.5) * Math.PI) / 180
    return sectorOf(Math.sin(a), -Math.cos(a))
  })
  assert.deepEqual(
    met,
    met.toSorted((a, b) => a - b),
  )
  for (let i = 0; i < sectors; i++)
    assert.ok(Math.abs(met.filter((m) => m === i).length - 360 / sectors) <= 1)
})
