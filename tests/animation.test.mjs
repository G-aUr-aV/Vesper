import assert from 'node:assert/strict'
import test from 'node:test'
import { rig, sole, reach, point } from '../tools/rig.mjs'
import { standing } from '../src/render/pose.ts'
import { moves, inFlight } from '../src/sim/moves.ts'

for (const id of ['kaia', 'elara']) {
  test(
    id + ' keeps the support foot planted for grounded attacks and reaches the target at contact',
    () => {
      const a = rig(id)
      const b = a.actor.bones
      for (const [action, m] of Object.entries({ ...moves, ready: { end: 120 }, walk: { end: 180 } })) {
        for (let t = 0; t < m.end; t += 0.5) {
          const state = {
            ...standing(t / 60),
            ...(action === 'walk' ? { forward: 1.66, walk: (t / 60) * 1.66 } : { action }),
            tick: t,
          }
          a.actor.figure.rotation.set(0, 0, 0)
          a.apply(state, 1 / 120, true)
          const y = Math.min(sole(b.LFoot), sole(b.RFoot))
          assert.ok(y >= -0.007, action + ' intersects floor at ' + t + ' (' + y + 'm)')
          if (action !== 'wheel' && !inFlight(action))
            assert.ok(y < 0.017, action + ' floats at ' + t + ' (' + y + 'm)')
          if (t === m.start) {
            assert.ok(reach(b) > m.range - 0.26, action + ' disconnected from strike range')
            if (action === 'wheel') assert.ok(y > 0.22)
            if (inFlight(action)) assert.ok(y > 0.1)
          }
        }
      }
    },
  )
  test(id + ' guard and attacks use a continuous finite skeleton through interpolation', () => {
    const a = rig(id)
    const b = a.actor.bones
    let clock = 0
    for (const action of ['ready', 'guard', ...Object.keys(moves), 'hurt', 'fall', 'win']) {
      const count = moves[action]?.end ?? 50
      for (let i = 0; i < count * 2; i++) {
        a.actor.figure.rotation.set(0, 0, 0)
        a.apply({ ...standing(clock), action, tick: i * 0.5 }, 1 / 120)
        clock += 1 / 120
        for (const joint of [b.LFoot, b.RFoot, b.Head, b.LHand, b.RHand]) {
          assert.ok(point(joint).length() < 2.5, action + ' nonfinite IK')
        }
      }
    }
  })
}
test('during a forward or backward stride, the planted sole drifts less than 7 mm', () => {
  for (const id of ['kaia', 'elara'])
    for (const forward of [1.94, -1.59, 2.97, 2.68, -2.17, 3.89]) {
      const a = rig(id),
        b = a.actor.bones
      const track = []
      for (let i = 0; i <= 44; i++) {
        const walk = 0.268 + i * 0.01
        a.actor.figure.position.z = walk * 0.987 * Math.sign(forward)
        a.apply({ ...standing(i / 120), walk, forward }, 1 / 120)
        track.push(point(b.LFoot, 0, -0.094, 0.064).z)
      }
      assert.ok(Math.max(...track) - Math.min(...track) < 0.007, id + ' planted foot slides')
    }
})
test('changing guard height uses a blended crouch and the axe kick avoids the knee singularity', () => {
  for (const id of ['kaia', 'elara']) {
    const a = rig(id),
      { Head, LLowerLeg } = a.actor.bones
    for (const action of ['guard', 'axe']) {
      let prevY, prevQ
      for (let t = 0; t < 42; t++) {
        a.apply({ ...standing(t / 60), action, tick: t, guardLow: t > 12 && t < 28 }, 1 / 60)
        const current = point(Head).y,
          q = LLowerLeg.quaternion.clone()
        if (prevY !== undefined && action === 'guard') assert.ok(Math.abs(current - prevY) < 0.084)
        if (prevQ && action === 'axe') assert.ok(prevQ.angleTo(q) < 0.95)
        prevY = current
        prevQ = q
      }
    }
  }
})

test('the exhibition blends attack transitions and pre-impact frames at both 60 and 120 Hz', async () => {
  const { sampleMotion } = await import('../tools/continuity.mjs')
  for (const hz of [60, 120]) {
    const frames = [...sampleMotion(hz), ...sampleMotion(hz, true)]
    assert.ok(frames.length > 19000)
    for (const { speed, rate, id, now, action } of frames) {
      if (!(rate < 66 && speed < 29))
        assert.fail(`${id} ${action} at ${now} (${hz} Hz) jumped to ${speed} m/s, ${rate} rad/s`)
    }
  }
})

test('both mirrored stances plant the ball of the foot on diagonals, advances and lateral steps', async () => {
  const { skate } = await import('../tools/footwork.mjs')
  for (const hero of ['kaia', 'elara'])
    for (const side of [0, 1]) {
      for (const [x, z, magnitude] of [
        [1, 0, 1],
        [-1, 0, 1],
        [1, 1, 1],
        [-1, 1, 1],
        [0, 1, 1],
        [0, -1, 1],
        [0, 1, 0.42],
      ]) {
        const { n, max, min } = skate(hero, x, z, magnitude, side)
        assert.ok(
          n >= 28 && max < 1 && min >= -5,
          JSON.stringify({ hero, side, x, z, magnitude, n, max, min }),
        )
      }
    }
})

test('a dash or a new direction no longer snaps the foot through half a stride', async () => {
  const { sampleMotion } = await import('../tools/continuity.mjs')
  for (const hz of [60, 120]) {
    const frames = sampleMotion(hz)
    for (const action of ['ready', 'step']) {
      const feet = frames.filter((e) => e.action === action && e.id.endsWith('Foot'))
      assert.ok(feet.length > 60)
      const peak = Math.max(...feet.map((e) => e.speed))
      assert.ok(peak < 13, action + ' foot reached ' + peak + ' m/s at ' + hz + ' Hz')
    }
  }
})
