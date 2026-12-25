import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Controls, binding } from '../src/controls.ts'
import { idle } from '../src/sim/fight.ts'

function setup(t) {
  const nav = []
  const element = {
    style: {},
    querySelector: () => element,
    querySelectorAll: () => [],
    addEventListener() {},
  }
  const pads = []
  const replace = (k, v) => {
    const initial = Object.getOwnPropertyDescriptor(globalThis, k)
    Object.defineProperty(globalThis, k, { configurable: true, value: v })
    t.after(() => {
      if (initial) Object.defineProperty(globalThis, k, initial)
      else delete globalThis[k]
    })
  }
  replace('document', element)
  replace('navigator', { getGamepads: () => pads })
  const ctl = new Controls((e) => nav.push(e))
  ctl.live = true
  return { ctl, pads, nav }
}
const pad = (index, pressed = [], axes = [0, 0]) => ({
  index,
  connected: true,
  mapping: 'standard',
  buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: pressed.includes(i) })),
  axes,
})
test('keyboard binding respects duel ownership and queues only new presses', (t) => {
  const { ctl } = setup(t)
  assert.deepEqual(binding('ArrowRight', 'versus'), { side: 0, cmd: 'forward' })
  assert.deepEqual(binding('ArrowRight', 'duel'), { side: 1, cmd: 'forward' })
  ctl.mode = 'duel'
  for (const key of ['KeyD', 'KeyJ', 'KeyJ', 'KeyK', 'Digit3', 'Digit6', 'ArrowDown']) ctl.down(key)
  assert.deepEqual(ctl.take(0), { ...idle(), x: 1, buttons: ['A', 'B'] })
  assert.deepEqual(ctl.take(1), { ...idle(), block: true, z: -1, buttons: ['X'] })
  assert.deepEqual(ctl.take(0), { ...idle(), x: 1 })
  ctl.release('KeyJ')
  ctl.down('KeyJ')
  assert.deepEqual(ctl.take(0).buttons, ['A'])
  ctl.clear()
  assert.deepEqual(ctl.take(0), idle())
  assert.deepEqual(ctl.take(1), idle())
})
test('one gamepad controls the guest, two pads control both, removing a pad releases guard', (t) => {
  const { ctl, pads } = setup(t)
  ctl.mode = 'duel'
  pads.push(null, pad(1, [2, 6], [0, 1]))
  ctl.poll()
  assert.deepEqual(ctl.take(0), idle())
  assert.deepEqual(ctl.take(1), { ...idle(), block: true, buttons: ['A'], z: -1 })
  pads.push(pad(2, [5, 7], [1, 0]))
  pads[1] = pad(1, [1], [-1, 0])
  ctl.poll()
  assert.deepEqual(ctl.take(0), { ...idle(), x: -1, buttons: ['D'] })
  assert.deepEqual(ctl.take(1), { ...idle(), x: 1, buttons: ['X'], dash: true })
  pads[1] = pad(1, [6])
  ctl.poll()
  assert.ok(ctl.take(0).block)
  pads.pop()
  ctl.poll()
  assert.deepEqual(ctl.take(0), idle())
  pads.length = 0
  ctl.poll()
  assert.deepEqual(ctl.take(1), idle())
  assert.equal(ctl.padActivity, false)
})
test('controller menus trigger once, axis noise stays in the deadzone, held attacks stay held', (t) => {
  const { ctl, pads, nav } = setup(t)
  ctl.live = false
  pads.push(pad(0, [0], [0.12, -0.13]))
  ctl.poll()
  ctl.poll()
  assert.deepEqual(nav, ['ok'])
  ctl.live = true
  ctl.poll()
  assert.deepEqual(ctl.take(0), idle())
  pads[0] = pad(0, [9])
  ctl.poll()
  ctl.poll()
  assert.deepEqual(nav, ['ok', 'pause'])
})

test('jump is edge triggered on two keyboards and on D-pad up, independent of sidestep', (t) => {
  const { ctl, pads } = setup(t)
  ctl.mode = 'duel'
  ctl.down('KeyW')
  ctl.down('KeyE')
  ctl.down('Digit8')
  assert.deepEqual(ctl.take(0), { ...idle(), z: 1, jump: true })
  assert.deepEqual(ctl.take(1), { ...idle(), jump: true })
  assert.deepEqual(ctl.take(0), { ...idle(), z: 1 })
  ctl.clear()
  pads.push(pad(0, [12]))
  ctl.poll()
  assert.deepEqual(ctl.take(1), { ...idle(), jump: true })
  ctl.poll()
  assert.deepEqual(ctl.take(1), idle())
})

test('stick up is one jump per lift for analog pads, even with jitter', (t) => {
  const { ctl, pads } = setup(t)
  const read = (x, y, buttons = []) => {
    pads[0] = pad(0, buttons, [x, y])
    ctl.poll()
    return ctl.take(0)
  }
  assert.deepEqual(read(0, -0.65), { ...idle(), jump: true })
  for (const y of [-1, -0.52, -0.91, -0.4, -0.82]) assert.deepEqual(read(0, y), idle())
  assert.deepEqual(read(0, 0), idle())
  assert.deepEqual(read(-0.67, -0.69), { ...idle(), x: -1, jump: true })
  assert.deepEqual(read(0, 0, [4]), { ...idle(), z: 1 })
  assert.deepEqual(read(0, -1, [6]), { ...idle(), block: true })
  assert.deepEqual(read(0, 1, [6]), { ...idle(), block: true, z: -1 })
})
test('a menu navigation that holds up across start never jumps on its own', (t) => {
  const { ctl, pads, nav } = setup(t)
  ctl.live = false
  pads.push(pad(0, [], [0, -1]))
  ctl.poll()
  assert.deepEqual(nav, ['up'])
  ctl.live = true
  ctl.poll()
  assert.deepEqual(ctl.take(0), idle())
})

test('a short Guard tap survives between samples and double-tapping low guard never rolls', (t) => {
  const { ctl } = setup(t)
  ctl.down('Space')
  ctl.release('Space')
  assert.deepEqual(ctl.take(0), { ...idle(), block: true })
  assert.deepEqual(ctl.take(0), idle())
  ctl.down('Space')
  for (let n = 0; n < 2; n++) {
    ctl.down('KeyS')
    assert.deepEqual(ctl.take(0), { ...idle(), block: true, z: -1 })
    ctl.release('KeyS')
    ctl.take(0)
  }
  ctl.down('ShiftLeft')
  assert.deepEqual(ctl.take(0), { ...idle(), block: true, dash: true })
})
