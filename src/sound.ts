import { art } from './assets.ts'
import { moves, legs, star, type Identity, type Playable } from './sim/moves.ts'
import type { Cue, Fight } from './sim/fight.ts'
import type { Arena } from './arenas.ts'
import { bed, type Bed } from './ambience.ts'

const bank = [
  'round1',
  'fight',
  'knuckle',
  'boot',
  'parry',
  'step',
  'air',
  'burst',
  'bell',
  'land',
  'swerve',
  'shatter',
  'chime',
  'slam',
  'surge',
  'round2',
  'finalround',
  'perfect',
  'knockout',
  'victory',
  'defeat',
] as const
// Every arena has its own theme. The five newer files repeat their opening
// second at the end, so the loop can sit inside the music and never land on
// the silence an MP3 decoder may leave at either edge.
export const themes: Record<Arena, { clip: string; from: number; loop: number }> = {
  panorama: { clip: 'midnight', from: 0, loop: 45 },
  shrine: { clip: 'shrine', from: 0.2, loop: 80 * (60 / 92) },
  neon: { clip: 'neon', from: 0.2, loop: 112 * (60 / 140) },
  summit: { clip: 'summit', from: 0.2, loop: 96 * (60 / 112) },
  tide: { clip: 'tide', from: 0.2, loop: 96 * (60 / 116) },
  evenfall: { clip: 'evenfall', from: 0.2, loop: 128 * (60 / 132) },
}
// The evening star does not speak aloud. Her breath is Veyra's, a page that was
// always hers, brought low and carried on a chord. Her words come as captions.
// Where each of them speaks, in hertz. Elara and Tara sit low, Zuri high.
const pitches: Record<Identity, number> = {
  kaia: 294,
  elara: 233,
  rumi: 349,
  zuri: 392,
  veyra: 262,
  tara: 208,
  vesper: 440,
}
const throat = (id: Identity) => (id === star ? 'veyra' : id)
const lines = ['art', 'intro', 'attack', 'hurt', 'ult', 'win'] as const
type Clip = (typeof bank)[number] | `${Playable}-${(typeof lines)[number]}`
export class AudioDesk {
  ctx?: AudioContext
  bus?: GainNode
  score?: GainNode
  tone?: BiquadFilterNode
  assets: Partial<Record<Clip, AudioBuffer>> = {}
  running = false
  enabled = true
  music = true
  voices = true
  speaking?: AudioBufferSourceNode
  // The line in the air: whose it is, and when it began.
  private line?: { side: number; since: number; wave: Float32Array; rate: number }
  request?: { name: Clip; expires: number; volume: number; side?: number }
  lastCry = -1000
  localSide = 0
  network = false
  /** How fast time is passing in a replay. Everything in it sinks with it. */
  pace = 1
  private out?: AudioNode
  state: 'menu' | 'match' | 'pause' = 'menu'
  blocked = false
  venue: Arena = 'panorama'
  private playing?: { venue: Arena; source: AudioBufferSourceNode; gain: GainNode }
  private loading?: Arena
  private absent = new Set<Arena>()
  // The place itself, under the music: one bed for the arena, and its train.
  private place?: GainNode
  private beds = new Map<Bed, { source: AudioBufferSourceNode; gain: GainNode }>()
  private brewing?: Arena
  private air = { wind: 0, train: 0, pace: 1 }
  private pair: Identity[] = []
  private pending = new Set<Clip>()
  cast(first: Identity, second: Identity) {
    this.pair = first === second ? [first] : [first, second]
    this.loadCast()
  }
  private loadCast() {
    if (!this.ctx || !this.enabled) return
    for (const line of lines)
      for (const role of this.pair) {
        if (line !== 'art' && !this.voices) continue
        if (role === star && (line === 'intro' || line === 'ult' || line === 'win')) continue
        const name = `${throat(role)}-${line}` as const
        if (this.assets[name] || this.pending.has(name)) continue
        this.pending.add(name)
        void this.decode(this.ctx, name).finally(() => this.pending.delete(name))
      }
  }
  unlock() {
    if (!this.enabled || !window.AudioContext) return
    try {
      if (!this.ctx) {
        const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }))
        this.bus = ctx.createGain()
        this.bus.gain.value = 0.69
        const comp = ctx.createDynamicsCompressor()
        comp.threshold.value = -8
        comp.knee.value = 9
        comp.ratio.value = 5
        comp.release.value = 0.15
        this.bus.connect(comp)
        comp.connect(ctx.destination)
        this.out = comp
        this.score = ctx.createGain()
        // A pause closes a door on the music. A knockout does too, for a moment.
        this.tone = ctx.createBiquadFilter()
        this.tone.type = 'lowpass'
        this.tone.Q.value = 0.4
        this.score.connect(this.tone)
        this.tone.connect(this.bus)
        this.place = ctx.createGain()
        this.place.gain.value = 0
        this.place.connect(this.tone)
        this.volume()
        // Fetch the small foley first. Missing sound files never block combat.
        this.loadCast()
        for (const name of bank) void this.decode(ctx, name)
        void this.theme()
        void this.surround()
      }
      if (this.ctx.state !== 'running')
        void this.ctx.resume().catch(() => {
          this.blocked = true
        })
    } catch {
      this.blocked = true
    }
  }
  /** Everything that can be heard, for a recording. Call the second half to let go. */
  tap(): [MediaStream, () => void] | undefined {
    const { ctx, out } = this
    if (!ctx?.createMediaStreamDestination || !out) return
    const jar = ctx.createMediaStreamDestination()
    out.connect(jar)
    return [jar.stream, () => out.disconnect(jar)]
  }
  async read(name: string) {
    const file = await fetch(art(name + '.mp3'))
    if (!file.ok) throw new Error('No sound ' + name)
    return file.arrayBuffer()
  }
  async decode(ctx: AudioContext, name: Clip) {
    try {
      const buf = await ctx.decodeAudioData(await this.read(name))
      this.assets[name] = buf
      if (this.request?.name === name && performance.now() < this.request.expires)
        this.voice(name, this.request.volume, this.request.side)
    } catch {
      this.blocked = true
    }
  }
  // Follow the fight to another arena. Only the theme that plays stays in
  // memory, since a minute of decoded music takes about 20 MB.
  travel(venue: Arena) {
    if (this.venue === venue) return
    this.venue = venue
    void this.theme()
    void this.surround()
  }
  // Lay the sound of the place under the fight. It is worked out in short slices,
  // so that not even the first one costs a frame.
  private async surround() {
    const { ctx, place } = this
    if (!ctx || !place || !this.enabled || this.brewing === this.venue || this.beds.has(this.venue)) return
    const venue = (this.brewing = this.venue)
    const made: [Bed, AudioBuffer][] = []
    for (const name of venue === 'neon' ? ([venue, 'train'] as const) : [venue]) {
      const work = bed(name, 24000)
      while (!work.fill(3000)) {
        await new Promise((next) => setTimeout(next, 8))
        if (this.venue !== venue) break
      }
      if (this.venue !== venue) break
      const buffer = ctx.createBuffer(2, work.size, 24000)
      for (const side of [0, 1]) buffer.getChannelData(side).set(work.channels[side])
      made.push([name, buffer])
    }
    if (this.brewing === venue) this.brewing = undefined
    if (this.venue !== venue) return
    const t = ctx.currentTime
    for (const { source, gain } of this.beds.values()) {
      gain.gain.cancelScheduledValues(t)
      gain.gain.setTargetAtTime(0, t, 0.25)
      source.stop(t + 1.5)
      source.onended = () => gain.disconnect()
    }
    this.beds.clear()
    for (const [name, buffer] of made) {
      const source = ctx.createBufferSource(),
        gain = ctx.createGain()
      source.buffer = buffer
      source.loop = true
      gain.gain.setValueAtTime(0, t)
      if (name !== 'train') gain.gain.setTargetAtTime(1, t, 0.6)
      source.connect(gain)
      gain.connect(place)
      source.start(t)
      this.beds.set(name, { source, gain })
    }
    this.air = { wind: 0, train: 0, pace: 1 }
  }
  /** What the scenery is doing: how hard a blow has the air moving, and how near
   * the train is. Both from 0 up. */
  breathe(wind: number, train: number) {
    const { ctx, air } = this
    if (!ctx || !this.beds.size) return
    const t = ctx.currentTime,
      pace = this.pace < 1 ? Math.max(0.38, this.pace ** 0.55) : 1
    // Only what can be heard to change is worth a line in the schedule.
    if (Math.abs(wind - air.wind) > 0.05 || (wind < 0.05 && air.wind >= 0.05)) {
      air.wind = wind < 0.05 ? 0 : wind
      this.beds.get(this.venue)?.gain.gain.setTargetAtTime(1 + 0.9 * air.wind, t, 0.05)
    }
    if (Math.abs(train - air.train) > 0.02 || (train === 0 && air.train > 0)) {
      air.train = train
      this.beds.get('train')?.gain.gain.setTargetAtTime(2.6 * train ** 1.5, t, 0.08)
    }
    if (pace !== air.pace) {
      air.pace = pace
      for (const { source } of this.beds.values()) source.playbackRate.setTargetAtTime(pace, t, 0.04)
    }
  }
  // A small hosted build carries the rooftop theme alone. It plays everywhere.
  private tune(): Arena {
    return this.absent.has(this.venue) ? 'panorama' : this.venue
  }
  private async theme() {
    const ctx = this.ctx,
      venue = this.tune()
    if (!ctx || !this.music || !this.enabled) return
    if (this.playing?.venue === venue || this.loading === venue) return
    this.loading = venue
    const { clip, from, loop } = themes[venue]
    try {
      const buffer = await ctx.decodeAudioData(await this.read(clip))
      // The player may have moved on, or come back, while this one was loading.
      if (this.tune() !== venue || this.playing?.venue === venue) return
      const source = ctx.createBufferSource(),
        gain = ctx.createGain(),
        t = ctx.currentTime
      source.buffer = buffer
      source.loop = true
      source.loopStart = from
      source.loopEnd = Math.min(buffer.duration, from + loop)
      source.connect(gain)
      gain.connect(this.score!)
      const last = this.playing
      if (last) {
        last.gain.gain.cancelScheduledValues(t)
        last.gain.gain.setTargetAtTime(0, t, 0.21)
        last.source.stop(t + 1.3)
        last.source.onended = () => last.gain.disconnect()
        gain.gain.setValueAtTime(0.0001, t)
        gain.gain.setTargetAtTime(1, t + 0.16, 0.24)
      }
      source.start(t, from)
      this.playing = { venue, source, gain }
      this.running = true
    } catch {
      if (venue === 'panorama') this.blocked = true
      else this.absent.add(venue)
    } finally {
      if (this.loading === venue) this.loading = undefined
    }
    if (this.absent.has(venue)) void this.theme()
  }
  volume() {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.bus!.gain.setTargetAtTime(this.enabled ? 0.74 : 0, t, 0.023)
    this.score!.gain.cancelScheduledValues(t)
    this.score!.gain.setTargetAtTime(this.music ? this.level : 0, t, 0.11)
    this.place!.gain.cancelScheduledValues(t)
    this.place!.gain.setTargetAtTime(this.state === 'match' ? 0.2 : 0.09, t, 0.3)
    this.tone!.frequency.cancelScheduledValues(t)
    this.tone!.frequency.setTargetAtTime(this.state === 'pause' ? 640 : 20000, t, 0.09)
    void this.theme()
    void this.surround()
  }
  set(state: AudioDesk['state']) {
    if (state !== 'match') this.silence()
    this.state = state
    this.volume()
  }
  sample(name: Clip, vol = 0.63, rate = 1, pan = 0, delay = 0) {
    const ctx = this.ctx,
      buf = this.assets[name]
    if (!buf || !ctx || !this.enabled) return
    const s = ctx.createBufferSource(),
      g = ctx.createGain()
    s.buffer = buf
    g.gain.value = vol
    s.playbackRate.value = this.pace < 1 ? rate * Math.max(0.38, this.pace ** 0.55) : rate
    s.connect(g)
    if (ctx.createStereoPanner && pan !== 0) {
      const f = ctx.createStereoPanner()
      f.pan.value = pan
      g.connect(f)
      f.connect(this.bus!)
    } else g.connect(this.bus!)
    s.start(ctx.currentTime + delay)
    return s
  }
  silence() {
    this.speaking?.stop()
    this.speaking = undefined
    this.request = undefined
    this.line = undefined
  }
  // How loud a fighter's own voice is right now, from 0 to 1. Her lips follow.
  loudness(side: number) {
    if (!this.ctx || this.line?.side !== side) return 0
    const { since, wave, rate } = this.line
    const from = Math.floor((this.ctx.currentTime - since) * rate)
    if (from < 0 || from >= wave.length) return 0
    let sum = 0,
      n = 0
    for (let i = from; i < Math.min(wave.length, from + rate * 0.04); i += 12, n++) sum += wave[i] ** 2
    return Math.min(1, 4.2 * Math.sqrt(sum / n))
  }
  voice(name: Clip, volume = 1, side?: number) {
    this.silence()
    // Nobody can say anything at half speed.
    if (!this.voices || !this.enabled || this.pace < 0.9) return
    if (!this.assets[name] && this.ctx) {
      this.request = { name, expires: performance.now() + 460, volume, side }
      return
    }
    this.speaking = this.sample(name, volume)
    if (this.speaking && side !== undefined) {
      const sound = this.assets[name]!
      this.line = {
        side,
        since: this.ctx!.currentTime,
        wave: sound.getChannelData(0),
        rate: sound.sampleRate,
      }
    }
  }
  beep(f = 573, hz = 992, vol = 0.109, delay = 0) {
    const ctx = this.ctx
    if (!this.enabled || !ctx) return
    const t = ctx.currentTime + delay
    const o = ctx.createOscillator(),
      g = ctx.createGain()
    o.type = 'triangle'
    o.frequency.setValueAtTime(f, t)
    o.frequency.exponentialRampToValueAtTime(hz, t + 0.042)
    g.gain.setValueAtTime(0.00001, t)
    g.gain.linearRampToValueAtTime(vol, t + 0.003)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16)
    o.connect(g)
    g.connect(this.bus!)
    o.start(t)
    o.stop(t + 0.18)
  }
  // A letter of somebody's line, as a soft note near her own pitch.
  murmur(id: Identity, letter: string) {
    const ctx = this.ctx
    if (!this.enabled || !this.voices || !ctx) return
    const t = ctx.currentTime,
      o = ctx.createOscillator(),
      g = ctx.createGain()
    const f = pitches[id] * 2 ** (((letter.charCodeAt(0) * 7) % 6) / 12)
    o.type = 'triangle'
    o.frequency.setValueAtTime(f, t)
    o.frequency.exponentialRampToValueAtTime(f * 0.94, t + 0.05)
    g.gain.setValueAtTime(0.00001, t)
    g.gain.linearRampToValueAtTime(0.034, t + 0.006)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.065)
    o.connect(g)
    g.connect(this.bus!)
    o.start(t)
    o.stop(t + 0.07)
  }
  // Glass bells in open fifths, one after another, each ringing into the next.
  starlight(vol = 0.1, spread = 0.11, root = 293.66, length = 2.4) {
    const ctx = this.ctx
    if (!this.enabled || !ctx) return
    for (const [i, ratio] of [1, 1.5, 2, 3, 4.5, 6].entries()) {
      const t = ctx.currentTime + i * spread
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.00001, t)
      g.gain.linearRampToValueAtTime(vol / (1 + 0.42 * i), t + 0.02 + 0.05 * (5 - i) * spread)
      g.gain.exponentialRampToValueAtTime(0.0001, t + length * (1 - 0.07 * i))
      g.connect(this.bus!)
      // Two voices a hair apart, so that the light shimmers.
      for (const drift of [0.9985, 1.0021]) {
        const o = ctx.createOscillator()
        o.type = i < 2 ? 'triangle' : 'sine'
        o.frequency.value = root * ratio * drift
        o.connect(g)
        o.start(t)
        o.stop(t + length)
      }
    }
  }
  // A line from a fighter with a voice, and a chord from the one without.
  private speak(id: Identity, line: 'intro' | 'ult' | 'win', volume: number, side: number) {
    if (id !== star) this.voice(`${id}-${line}`, volume, side)
    else if (line === 'ult') this.starlight(0.13, 0.05, 220, 2.9)
    else this.starlight(0.1, 0.14, line === 'win' ? 261.63 : 293.66)
  }
  private cry(id: Identity, line: 'attack' | 'hurt' | 'art', volume: number, pitch: number, pan: number) {
    this.sample(`${throat(id)}-${line}`, volume, id === star ? pitch * 0.83 : pitch, pan)
    if (id === star && line === 'attack') this.sample('chime', 0.15, 0.5 * pitch, pan)
  }
  // A chest hit under the sample. Short, low and falling, so a heavy blow has
  // a body and a jab stays a jab.
  thump(force: number, pan = 0, delay = 0) {
    const ctx = this.ctx
    if (!this.enabled || !ctx || force <= 0) return
    const t = ctx.currentTime + delay,
      length = 0.11 + 0.17 * force
    const o = ctx.createOscillator(),
      g = ctx.createGain()
    o.type = 'sine'
    o.frequency.setValueAtTime(148 - 31 * force, t)
    o.frequency.exponentialRampToValueAtTime(39, t + length * 0.8)
    g.gain.setValueAtTime(0.00001, t)
    g.gain.linearRampToValueAtTime(0.19 + 0.44 * force, t + 0.004)
    g.gain.exponentialRampToValueAtTime(0.0001, t + length)
    o.connect(g)
    if (ctx.createStereoPanner && pan !== 0) {
      const f = ctx.createStereoPanner()
      f.pan.value = pan * 0.5
      g.connect(f)
      f.connect(this.bus!)
    } else g.connect(this.bus!)
    o.start(t)
    o.stop(t + length + 0.02)
  }
  // Pull the music back for a moment. The silence sells the blow.
  duck(depth: number, hold = 0.09) {
    if (!this.ctx || !this.score || !this.music) return
    const t = this.ctx.currentTime,
      level = this.level
    this.score.gain.cancelScheduledValues(t)
    this.score.gain.setTargetAtTime(level * (1 - depth), t, 0.007)
    this.score.gain.setTargetAtTime(level, t + hold, 0.16)
  }
  // Close the music and the place down to their bass for the length of a knockout.
  muffle(hold: number) {
    if (!this.ctx || !this.tone) return
    const t = this.ctx.currentTime
    this.tone.frequency.cancelScheduledValues(t)
    this.tone.frequency.setTargetAtTime(310, t, 0.02)
    this.tone.frequency.setTargetAtTime(20000, t + hold, 0.42)
  }
  private get level() {
    return this.state === 'pause' ? 0.16 : this.state === 'menu' ? 0.27 : 0.435
  }
  choose() {
    this.beep(353, 713, 0.11)
    this.beep(540, 1080, 0.088, 0.042)
  }
  /** The door. No sample has been fetched yet, so this one is made by hand: the
   * air goes, something very large lands, and a chord is left ringing. */
  open() {
    const ctx = this.ctx
    if (!this.enabled || !ctx) return
    this.rush(0.3, 260, 5200, 0.34)
    this.thump(1, 0, 0.02)
    this.starlight(0.13, 0.045, 146.83, 3.4)
    this.rush(0.24, 4200, 320, 0.3, 0.62)
    this.thump(0.8, 0, 0.72)
  }
  // Air, pushed from one pitch to another.
  private hiss?: AudioBuffer
  rush(vol: number, from: number, to: number, length: number, delay = 0, pan = 0) {
    const ctx = this.ctx
    if (!this.enabled || !ctx) return
    if (!this.hiss) {
      this.hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate)
      const data = this.hiss.getChannelData(0)
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    }
    const t = ctx.currentTime + delay
    const s = ctx.createBufferSource(),
      f = ctx.createBiquadFilter(),
      g = ctx.createGain()
    s.buffer = this.hiss
    f.type = 'bandpass'
    f.Q.value = 0.9
    f.frequency.setValueAtTime(from, t)
    f.frequency.exponentialRampToValueAtTime(to, t + length)
    g.gain.setValueAtTime(0.00001, t)
    g.gain.exponentialRampToValueAtTime(vol, t + length * 0.55)
    g.gain.exponentialRampToValueAtTime(0.0001, t + length)
    s.connect(f)
    f.connect(g)
    if (ctx.createStereoPanner && pan !== 0) {
      const p = ctx.createStereoPanner()
      p.pan.value = pan
      g.connect(p)
      p.connect(this.bus!)
    } else g.connect(this.bus!)
    s.start(t, Math.random() * 0.4)
    s.stop(t + length + 0.02)
  }
  /** The card before a match: two halves come together, and the cut lights up. */
  versus() {
    this.silence()
    this.sample('swerve', 0.5, 0.62)
    this.sample('swerve', 0.42, 0.84, 0.3, 0.1)
    this.sample('slam', 0.9, 0.86, 0, 0.3)
    this.sample('burst', 0.62, 0.8, 0, 0.32)
    this.sample('chime', 0.3, 0.5, 0, 0.34)
    this.thump(1, 0, 0.3)
    this.duck(0.85, 0.5)
  }
  play(c: Cue, g: Fight) {
    const fighter = g.players[c.side],
      other = g.players[1 - c.side]
    const m = c.move ? moves[c.move] : null
    const kick = c.move && (legs as readonly string[]).includes(c.move)
    const pan = c.side === 0 ? -0.198 : 0.198
    const pitch = (c.side === 0 ? 1 : 0.963) * (0.956 + Math.random() * 0.094)
    switch (c.event) {
      case 'entrance':
        this.speak(fighter.id, 'intro', 0.93, c.side)
        break
      case 'announce':
        this.voice(g.round === 1 ? 'round1' : g.round === 2 ? 'round2' : 'finalround')
        break
      case 'salute':
        if (g.matchOver) this.speak(fighter.id, 'win', 0.91, c.side)
        break
      case 'tech':
      case 'perfect':
      case 'parry':
        this.sample('chime', 0.84, c.event === 'parry' ? 0.86 : 1, pan)
        break
      case 'shatter':
        this.sample('shatter', 0.95, 1, pan)
        break
      case 'grab':
        this.sample('knuckle', 0.42, 0.73, pan)
        break
      case 'ultimate':
        this.sample('surge', 0.74)
        this.speak(fighter.id, 'ult', 1.04, c.side)
        break
      case 'bell':
        this.lastCry = -1000
        this.sample('bell', 0.6, 1.16)
        break
      case 'fight':
        this.voice('fight')
        this.sample('burst', 0.52, 1.12)
        break
      case 'jump':
        this.sample('swerve', 0.315, 1.21 * pitch, pan)
        this.sample('step', 0.31, 0.95, pan)
        break
      case 'land':
        this.sample('step', 0.53, 0.81 * pitch, pan)
        this.sample('boot', 0.182, 0.658, pan)
        break
      case 'roll':
        this.sample('swerve', 0.5, 0.78, pan)
        this.sample('land', 0.42, 1.3, pan, 0.18)
        break
      case 'dash':
        this.sample('swerve', 0.264, 1.1, pan)
        break
      case 'foot':
        this.sample('step', 0.186, pitch * 1.13, pan)
        break
      case 'strike':
        if (
          this.voices &&
          m &&
          m.power >= 90 &&
          !g.sequence &&
          !fighter.armed &&
          g.beat - this.lastCry > 42
        ) {
          this.cry(fighter.id, 'attack', 0.47, pitch, pan)
          this.lastCry = g.beat
        }
        if (m?.special) {
          this.sample('swerve', 0.42, 0.66, pan)
          this.cry(fighter.id, 'art', g.sequence?.kind === 'ultimate' ? 0.44 : 0.67, 1, pan)
        }
        break
      case 'miss':
        this.sample('air', kick ? 0.293 : 0.203, kick ? 0.92 : 1.29, pan)
        break
      case 'evade':
        this.sample('swerve', 0.255, 1.15, pan)
        break
      case 'hit':
        if (c.move === 'clinch') this.sample('slam', 1, 1, -pan)
        if (this.voices && !g.sequence && c.amount && c.amount > 71 && g.beat - this.lastCry > 23) {
          this.cry(other.id, 'hurt', 0.48, pitch, -pan)
          this.lastCry = g.beat
        }
        this.sample(
          kick ? 'boot' : 'knuckle',
          m?.special ? 1 : 0.84,
          pitch * (m && m.power > 104 ? 0.908 : 1.13),
          pan,
        )
        if (m?.special || c.counter) this.sample('burst', m?.special ? 0.9 : 0.37, m?.special ? 0.93 : 1.16)
        // The same damage number that moves the health bar sets the weight.
        this.thump(Math.min(1, Math.max(0, ((c.amount ?? 0) - 38) / 118)), pan)
        if (c.counter || m?.special) this.duck(m?.special ? 0.72 : 0.5)
        break
      case 'surge':
        this.sample('swerve', 0.56, 1.42, pan)
        this.sample('surge', 0.27, 1.55, pan)
        this.beep(410, 1230, 0.085)
        break
      case 'burst':
        this.sample('air', 0.52, 0.62, pan)
        this.sample('burst', 0.74, 1.24, pan, 0.075)
        this.sample('chime', 0.31, 0.64, pan, 0.075)
        this.thump(0.62, pan, 0.075)
        this.duck(0.6, 0.16)
        break
      case 'crumple':
        this.sample('boot', 0.9, 0.62, pan)
        this.sample('land', 0.47, 0.71, -pan, 0.31)
        this.thump(1, pan)
        this.duck(0.84, 0.34)
        break
      case 'rim':
        this.sample('slam', 0.83, 1.17, pan * 2)
        this.sample('shatter', 0.34, 1.46, pan * 2)
        this.beep(1460, 620, 0.07, 0.02)
        this.thump(0.84, pan)
        this.duck(0.62, 0.17)
        break
      case 'armor':
        this.sample('parry', 0.81, 0.61, pan)
        this.sample('boot', 0.36, 0.74, -pan)
        this.thump(0.43, pan)
        break
      case 'trait':
        // Earned quietly, spent out loud.
        if (c.move) this.sample('chime', 0.43, 1.52, pan)
        else this.beep(840, 1260, 0.042)
        break
      case 'dusk':
        // The music closes to its bass while the light runs off the deck.
        this.silence()
        this.starlight(0.17, 0.07, 146.83, 3.6)
        this.sample('surge', 0.72, 0.6, pan)
        this.sample('bell', 0.5, 0.5, 0, 0.05)
        this.thump(1)
        this.duck(0.94, 0.6)
        this.muffle(1.1)
        break
      case 'echo':
        this.sample('chime', 0.38, 0.75, -pan)
        this.sample('knuckle', 0.4, 0.66 * pitch, -pan)
        this.beep(1174.66, 880, 0.05)
        this.thump(0.34, -pan)
        break
      case 'clash':
        this.sample('parry', 0.71, pitch, pan)
        break
      case 'ko':
        this.voice(fighter.health === 1000 ? 'perfect' : 'knockout')
        this.sample('burst', 0.98, 0.69)
        this.sample('bell', 0.269, 0.592, 0, 0.1)
        this.thump(1)
        this.duck(0.9, 0.7)
        this.muffle(1.5)
        break
      case 'fall':
        this.sample('land', 0.75, pitch, pan)
        this.thump(0.38, pan)
        break
      case 'empty':
        this.beep(182, 102)
        break
      case 'end':
      case 'tied':
        this.sample('bell', 0.523, 0.846)
        break
      case 'victory':
        this.voice(
          c.side === this.localSide || (g.options.mode === 'duel' && !this.network) ? 'victory' : 'defeat',
        )
        this.sample('bell', 0.57, 1.42)
        this.sample('burst', 0.56)
        break
    }
  }
  async suspend() {
    if (this.ctx?.state === 'running') await this.ctx.suspend().catch(() => {})
  }
}
