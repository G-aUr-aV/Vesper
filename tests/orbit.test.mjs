import test from 'node:test'
import assert from 'node:assert/strict'
import { Orbit, between, direct, tempo, throwOf } from '../src/orbit.ts'

const shot = { x: 0.4, z: -0.2, bearing: 0.3, height: 2.6, center: 1.05, elevation: 0.9 }
const mid = { x: 0.1, z: 0 }
const near = (a, b, what) => {
  for (const k of Object.keys(b))
    assert.ok(Math.abs(a[k] - b[k]) < 1e-9, `${what ?? ''} ${k} ${a[k]} ${b[k]}`)
}
// Where a lens stands for a picture, as the stage works it out.
const stand = (s) => {
  const f = throwOf * s.height
  return [s.x - f * Math.sin(s.bearing), s.center + s.elevation, s.z + f * Math.cos(s.bearing)]
}
const rest = (orbit) => {
  for (let i = 0; i < 400 && orbit.moving; i++) orbit.settle(1 / 60)
  return orbit.shot(mid)
}

test('taking the camera leaves it exactly where it was', () => {
  near(new Orbit(shot, mid).shot(mid), shot)
})

test('the near side follows the finger', () => {
  const orbit = new Orbit(shot, mid)
  const [x, y, z] = stand(orbit.shot(mid))
  orbit.swing(0.02, 0.1)
  const now = stand(rest(orbit))
  // Dragging right takes the lens to the left, and dragging down lifts it.
  const right = (now[0] - x) * Math.cos(shot.bearing) + (now[2] - z) * Math.sin(shot.bearing)
  assert.ok(right < -0.1, right)
  assert.ok(now[1] > y + 0.1)
})

test('no hand can push the lens through the floor or over the top', () => {
  for (const size of [0.1, 1, 3, 40])
    for (const down of [-9, -0.2, 0.3, 9])
      for (const up of [-9, 0, 9]) {
        const orbit = new Orbit(shot, mid)
        orbit.zoom(1 / size)
        orbit.slide(0.2, up)
        orbit.swing(0.4, down)
        const s = rest(orbit)
        assert.ok(stand(s)[1] > 0.06, `${size} ${down} ${up}`)
        assert.ok(s.height > 0 && Object.values(s).every(Number.isFinite))
      }
})

test('the way back goes round the shorter side', () => {
  const far = { ...shot, bearing: shot.bearing + 6 * Math.PI + 3.4 }
  near(between(shot, far, 0), shot)
  const half = between(shot, far, 0.5)
  assert.ok(Math.abs(half.bearing - shot.bearing) < Math.PI / 2)
})

test('the reel slows down for the blow and gives the time back', () => {
  const g = { freeze: 0, rate: 1 }
  for (const beat of ['art', 'combo', 'turn', 'counter']) {
    const take = { from: 100, to: 260, peak: 180, side: 0, beat, name: '' }
    for (let at = 100; at <= 260; at++) {
      const t = tempo(take, at, g)
      assert.ok(t > 0.25 && t <= 1)
      if (Math.abs(at - 180) > 40) assert.equal(t, 1)
    }
    assert.ok(tempo(take, 180, g) < 0.4)
  }
  const last = { from: 100, to: 400, peak: 180, side: 0, beat: 'ko', name: '' }
  assert.equal(tempo(last, 181, { freeze: 0, rate: 0.33 }), 1)
})

test('the director keeps both of them in the picture', () => {
  const scene = { x: 0, z: 0, bearing: 0, rise: 0 }
  for (const aspect of [0.46, 1, 1.78, 2.16])
    for (const span of [0.7, 1.6, 4])
      for (let n = 0; n < 6; n++)
        for (const at of [100, 170, 180, 220]) {
          const take = { from: 100, to: 260, peak: 180, side: 0, beat: 'art', name: '' }
          const s = direct(take, n, at, { ...scene, span }, aspect)
          assert.ok(s.height * aspect > span * Math.cos(s.bearing) + 0.9, `${aspect} ${span} ${n} ${at}`)
          assert.ok(s.center + s.height / 2 > 1.72, 'heads')
          assert.ok(stand(s)[1] > 0.2)
        }
  assert.equal(direct({ beat: 'ko' }, 0, 0, scene, 1), null)
})
