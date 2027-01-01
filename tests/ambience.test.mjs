import test from 'node:test'
import assert from 'node:assert/strict'
import { bed, beds } from '../src/ambience.ts'

const rate = 12000
for (const name of Object.keys(beds))
  test('the sound of ' + name + ' loops without a click and is never loud', () => {
    const work = bed(name, rate)
    while (!work.fill(5000));
    const [left, right] = work.channels
    assert.equal(left.length, Math.round(beds[name] * rate))
    for (const side of [left, right]) {
      let sum = 0,
        peak = 0,
        step = 0
      for (let i = 0; i < side.length; i++) {
        sum += side[i] ** 2
        peak = Math.max(peak, Math.abs(side[i]))
        if (i) step = Math.max(step, Math.abs(side[i] - side[i - 1]))
      }
      const rms = Math.sqrt(sum / side.length)
      assert.ok(rms > 0.05 && rms < 0.13, 'rms ' + rms.toFixed(3))
      assert.ok(peak <= 0.901, 'peak ' + peak.toFixed(2))
      assert.ok(Math.abs(side[0] - side.at(-1)) <= step, 'the seam is no bigger a step than any other')
    }
    // Both ears hear the same place, but not the same signal.
    assert.ok(left.some((v, i) => Math.abs(v - right[i]) > 0.02))
  })
test('a bed is the same however it is sliced', () => {
  const [a, b] = [700, 90000].map((slice) => {
    const work = bed('train', rate)
    while (!work.fill(slice));
    return work.channels
  })
  assert.deepEqual(a, b)
})
