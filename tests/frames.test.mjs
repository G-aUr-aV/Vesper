import { FrameRun } from '../src/render/frames.ts'
import test from 'node:test'
import assert from 'node:assert/strict'

test('the device test measures elapsed presentation time, including missed frames', () => {
  const probe = new FrameRun()
  for (const dt of [0, -1, NaN, Infinity]) probe.frame(dt, 'ignored')
  assert.equal(probe.summary(), null)
  for (let i = 0; i < 119; i++) probe.frame(1 / 60, '1180 × 684')
  probe.frame(0.5, '1180 × 684')
  const s = probe.summary()
  assert.equal(s.frames, 120)
  assert.equal(s.slow, 1)
  assert.ok(Math.abs(s.p95 - 1000 / 60) < 0.00001)
  assert.ok(Math.abs(s.fps - 120 / (119 / 60 + 0.5)) < 0.00001)
  assert.equal(s.resized, false)
})
test('high refresh rates, changing resolution and 95th percentile are visible in results', () => {
  const sample = new FrameRun()
  for (let i = 0; i < 94; i++) sample.frame(1 / 120, '1770 × 892')
  for (let i = 0; i < 6; i++) sample.frame(1 / 30, '1280 × 656')
  const s = sample.summary()
  assert.ok(s.fps > 100)
  assert.equal(s.slow, 6)
  assert.equal(s.p95, 1000 / 30)
  assert.ok(s.resized)
  assert.equal(s.first, '1770 × 892')
  assert.equal(s.last, '1280 × 656')
})
