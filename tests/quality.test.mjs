import { Scaler } from '../src/render/quality.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
const feed = (s, hz, seconds) => {
  let changes = 0
  for (let i = 0; i < hz * seconds; i++) if (s.sample(1 / hz)) changes++
  return changes
}
test('automatic quality reduces load after sustained slow frames then waits for recovery', () => {
  const q = new Scaler()
  q.start(false, false)
  assert.ok(q.level === 3)
  assert.equal(feed(q, 60, 3), 0)
  q.sample(0.115)
  assert.equal(feed(q, 60, 3), 0)
  assert.ok(feed(q, 30, 3) >= 1)
  const low = q.level
  assert.equal(feed(q, 120, 4), 0)
  assert.ok(feed(q, 120, 10) >= 1)
  assert.ok(q.level > low)
})
test('manual settings stay fixed and cap the drawing buffer independently of CSS', () => {
  const q = new Scaler()
  q.set('ultra')
  assert.equal(feed(q, 28, 20), 0)
  const x = q.fit(1536, 1024, 2)
  assert.equal(x.width, 3072)
  assert.equal(x.height, 2048)
  assert.deepEqual(Object.keys(x), ['width', 'height'])
  q.set('speed')
  const y = q.fit(1536, 1024, 2)
  assert.ok(y.width * y.height < 462000)
  assert.equal(feed(q, 120, 60), 0)
})

test('a light title scene cannot raise quality and an expensive upgrade is backed off', () => {
  const q = new Scaler()
  q.start(false, true)
  for (let i = 0; i < 120 * 45; i++) q.sample(1 / 120, false)
  assert.equal(q.level, 2)
  feed(q, 60, 11)
  assert.equal(q.level, 3)
  feed(q, 30, 3)
  assert.equal(q.level, 2)
  assert.equal(feed(q, 60, 50), 0)
  assert.equal(feed(q, 60, 20), 1)
  assert.equal(q.level, 3)
})

test('a software renderer does not spend its entire match probing a second tier', () => {
  const s = new Scaler()
  s.start(true, true)
  assert.equal(feed(s, 60, 55), 0)
  assert.equal(s.level, 0)
  s.set('balanced')
  assert.equal(s.tier, 2)
})
test('auto responds to recurring missed frames even when the average is above 55 FPS', () => {
  const s = new Scaler()
  s.start(false, true)
  feed(s, 60, 2)
  for (let i = 0; i < 170; i++) s.sample((i % 14 === 0 ? 2 : 1) / 60)
  assert.equal(s.level, 1)
})

test('online Auto reduces cost during play and defers upgrades to a break', () => {
  const s = new Scaler()
  s.start(false, true)
  s.beginOnline()
  for (let i = 0; i < 39; i++) s.sample(1 / 30, false, true)
  assert.equal(s.level, 1)
  for (let i = 0; i < 900; i++) s.sample(1 / 60, false, true)
  assert.equal(s.level, 1)
  for (let i = 0; i < 50; i++) s.sample(1 / 60, true, true)
  assert.equal(s.level, 2)
  s.set('ultra')
  s.beginOnline()
  for (let i = 0; i < 200; i++) s.sample(1 / 30, false, true)
  assert.equal(s.tier, 5)
})
