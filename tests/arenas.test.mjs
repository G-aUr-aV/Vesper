import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import sharp from 'sharp'
import { arenas } from '../src/arenas.ts'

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
