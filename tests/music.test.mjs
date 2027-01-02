import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { beds } from '../src/ambience.ts'
import { AudioDesk, themes } from '../src/sound.ts'
import { venues } from '../src/arenas.ts'

// Just enough of Web Audio to see what starts, stops and stays connected.
function studio() {
  const sources = [],
    gains = []
  const param = () => ({
    value: 0,
    cancelScheduledValues() {},
    setTargetAtTime(v) {
      this.value = v
    },
    setValueAtTime(v) {
      this.value = v
    },
  })
  const node = () => ({ gain: param(), frequency: param(), Q: param(), connect() {}, disconnect() {} })
  class Context {
    currentTime = 0
    state = 'running'
    destination = {}
    createGain = () => {
      const gain = node()
      gains.push(gain)
      return gain
    }
    createBiquadFilter = node
    createDynamicsCompressor = () => ({
      threshold: param(),
      knee: param(),
      ratio: param(),
      release: param(),
      connect() {},
    })
    createBufferSource() {
      const s = {
        playbackRate: param(),
        starts: 0,
        stopped: false,
        connect() {},
        start: () => s.starts++,
        stop: () => (s.stopped = true),
      }
      sources.push(s)
      return s
    }
    createBuffer(channels, length, rate) {
      return { bed: length / rate, getChannelData: () => new Float32Array(length) }
    }
    async decodeAudioData(name) {
      return { name, duration: 60 }
    }
  }
  const desk = new AudioDesk()
  // The tests share one process, so the stand-in leaves as soon as it's used.
  const start = () => {
    globalThis.window = { AudioContext: Context }
    globalThis.AudioContext = Context
    desk.unlock()
    delete globalThis.window
    delete globalThis.AudioContext
  }
  const waits = {}
  desk.read = (name) =>
    Object.values(themes).some((t) => t.clip === name)
      ? new Promise((done) => (waits[name] = [...(waits[name] ?? []), () => done(name)]))
      : Promise.resolve(name)
  const arrive = async (name) => {
    for (const done of waits[name] ?? []) done()
    waits[name] = []
    await new Promise((r) => setTimeout(r, 1))
  }
  const playing = () => sources.filter((s) => s.loop && s.starts && !s.stopped).map((s) => s.buffer)
  const heard = () => playing().flatMap((b) => b.name ?? [])
  const around = () => playing().flatMap((b) => b.bed ?? [])
  return { desk, start, arrive, heard, around, sources, waits }
}

test('every arena has a theme long enough for its loop', () => {
  for (const venue of venues) {
    const { clip, from, loop } = themes[venue]
    const bytes = fs.statSync(`public/art/${clip}.mp3`).size
    // All themes are 128 kbit/s.
    const seconds = (bytes * 8) / 128000
    assert.ok(seconds > from + loop - 0.01, `${clip} lasts ${seconds.toFixed(2)} s`)
    assert.ok(seconds < from + loop + 1.2, `${clip} carries a spare ${seconds.toFixed(2)} s`)
  }
})

test('one theme plays at a time and follows the arena', async () => {
  const { desk, start, arrive, heard, sources } = studio()
  start()
  await arrive('midnight')
  assert.deepEqual(heard(), ['midnight'])
  desk.travel('neon')
  assert.deepEqual(heard(), ['midnight'], 'the old theme holds until the new one is ready')
  await arrive('neon')
  assert.deepEqual(heard(), ['neon'])
  const last = sources.findLast((s) => s.loop && s.buffer.name)
  assert.equal(last.loopEnd - last.loopStart, themes.neon.loop)
  desk.travel('neon')
  desk.volume()
  await arrive('neon')
  assert.deepEqual(heard(), ['neon'], 'asking again changes nothing')
})

test('a slow download never plays over a later choice', async () => {
  const { desk, start, arrive, heard } = studio()
  start()
  desk.travel('shrine')
  desk.travel('tide')
  desk.travel('shrine')
  await arrive('tide')
  await arrive('midnight')
  assert.deepEqual(heard(), [])
  await arrive('shrine')
  assert.deepEqual(heard(), ['shrine'])
})

test('music that is switched off is not downloaded, and a pause muffles it', async () => {
  const { desk, start, arrive, heard, waits } = studio()
  desk.music = false
  start()
  desk.travel('summit')
  assert.equal(Object.keys(waits).length, 0)
  desk.music = true
  desk.volume()
  await arrive('summit')
  assert.deepEqual(heard(), ['summit'])
  desk.set('match')
  const open = desk.tone.frequency.value
  desk.set('pause')
  assert.ok(desk.tone.frequency.value < open / 10)
})

test('the reduced Worker requests only its bundled theme across all arenas', async () => {
  const { desk, start, arrive, heard, waits } = studio()
  desk.rooftopOnly = true
  desk.travel('neon')
  start()
  await arrive('midnight')
  for (const venue of Object.keys(themes)) desk.travel(venue)
  assert.deepEqual(Object.keys(waits), ['midnight'])
  assert.deepEqual(heard(), ['midnight'])
})

test('an arena whose theme was left out of the build borrows the rooftop theme', async () => {
  const { desk, start, arrive, heard, sources } = studio()
  start()
  await arrive('midnight')
  const { read } = desk
  let asked = 0
  desk.read = (name) => (name === 'tide' ? (asked++, Promise.reject(new Error('404'))) : read(name))
  desk.travel('tide')
  await new Promise((r) => setTimeout(r, 1))
  assert.deepEqual(heard(), ['midnight'], 'the theme that was playing plays on')
  assert.equal(sources.filter((s) => s.loop && s.buffer.name).length, 1)
  desk.volume()
  desk.set('match')
  await new Promise((r) => setTimeout(r, 1))
  assert.equal(asked, 1, 'a missing file is asked for once')
  assert.equal(desk.blocked, false, 'and is no reason to say that sound is blocked')
  desk.travel('neon')
  await arrive('neon')
  assert.deepEqual(heard(), ['neon'])
  desk.travel('tide')
  await arrive('midnight')
  assert.deepEqual(heard(), ['midnight'])
})

test('the sound of a place follows the arena, with or without music', async () => {
  const { desk, start, around } = studio()
  desk.music = false
  start()
  const settle = async (count) => {
    for (let i = 0; i < 400 && around().length !== count; i++) await new Promise((r) => setTimeout(r, 10))
  }
  // Two quick changes of mind leave only the last place.
  desk.travel('tide')
  desk.travel('neon')
  await settle(2)
  assert.deepEqual(around(), [beds.neon, beds.train])
  const [rain, train] = ['neon', 'train'].map((name) => desk.beds.get(name))
  assert.equal(train.gain.gain.value, 0, 'the train is far away')
  desk.breathe(0, 1)
  assert.ok(train.gain.gain.value > 1)
  desk.breathe(1, 0)
  assert.equal(train.gain.gain.value, 0)
  assert.ok(rain.gain.gain.value > 1.5, 'a heavy blow stirs the rain')
  desk.pace = 0.25
  desk.breathe(0, 0)
  assert.ok(rain.source.playbackRate.value < 0.5, 'slow motion slows it')
  desk.travel('summit')
  await settle(1)
  assert.deepEqual(around(), [beds.summit])
})
