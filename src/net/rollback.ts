import { Fight } from '../sim/fight.ts'
import type { Combatant, Cue, Input, Side } from '../sim/fight.ts'
import { counterpart } from '../sim/moves.ts'
import type { Button, Identity } from '../sim/moves.ts'

const buttons = ' ABCDX'
const GUARD = 1 << 14
const axis = (v: number) => Math.max(-63, Math.min(63, Math.round(v * 63))) & 127
export function encode(i: Input) {
  let bits =
    axis(i.x) | (axis(i.z) << 7) | (i.block ? GUARD : 0) | (i.dash ? 1 << 15 : 0) | (i.jump ? 1 << 16 : 0)
  for (let j = 0; j < Math.min(3, i.buttons.length); j++)
    bits |= buttons.indexOf(i.buttons[j]) << (17 + 3 * j)
  return bits
}
const signed = (v: number) => ((v << 25) >> 25) / 63
export function decode(bits: number): Input {
  const keys: Button[] = []
  for (let i = 0; i < 3; i++) {
    const k = (bits >> (17 + i * 3)) & 7
    if (k > 0 && k <= 5) keys.push(buttons[k] as Button)
  }
  return {
    x: signed(bits),
    z: signed(bits >> 7),
    block: !!(bits & GUARD),
    dash: !!(bits & 32768),
    jump: !!(bits & 65536),
    buttons: keys,
  }
}
export function validWord(w: unknown): w is number {
  if (typeof w !== 'number' || !Number.isInteger(w) || w < 0 || w >= 67108864) return false
  // Axes never encode -64 and a button sequence has no empty slots in the middle.
  if ((w & 127) === 64 || ((w >> 7) & 127) === 64) return false
  for (let keys = w >> 17; keys; keys >>= 3) if (!(keys & 7) || (keys & 7) > 5) return false
  return true
}
export const MAX_FRAMES = 14400
export type Packet = { start: number; inputs: number[]; ack: number }
export const validPacket = (p?: Packet): p is Packet =>
  !!p &&
  Number.isInteger(p.start) &&
  Number.isInteger(p.ack) &&
  p.start >= 0 &&
  p.ack >= 0 &&
  p.ack <= MAX_FRAMES &&
  Array.isArray(p.inputs) &&
  p.inputs.length <= 96 &&
  p.start + p.inputs.length <= MAX_FRAMES &&
  p.inputs.every(validWord)
export function onlineFight(hero: Identity, rival: Identity = counterpart(hero)) {
  return new Fight({ mode: 'duel', difficulty: 'rival', hero, rival, seed: 819, entrance: false })
}
const copyFighter = (p: Combatant) => ({
  ...p,
  prev: { ...p.prev },
  buffer: p.buffer.map((b) => ({ ...b })),
})
// Online duels never run the CPU. Only state writable by Fight.step belongs
// in a checkpoint. Keep rendering resources, audio and the network outside.
function snapshot(g: Fight) {
  const {
    players,
    phase,
    beat,
    elapsed,
    combatClock,
    round,
    result,
    freeze,
    seed,
    sequence,
    finishKO,
    best,
    scored,
    limit,
    previousBearing,
    bearing,
    log,
  } = g
  return {
    a: copyFighter(players[0]),
    b: copyFighter(players[1]),
    state: {
      phase,
      beat,
      elapsed,
      combatClock,
      round,
      result,
      freeze,
      seed,
      sequence: sequence && { ...sequence },
      finishKO,
      best,
      scored: scored.slice(),
      limit,
      previousBearing,
      bearing,
      log: log.slice(),
    },
  }
}
function restore(g: Fight, s: ReturnType<typeof snapshot>) {
  Object.assign(g, s.state)
  Object.assign(g.players[0], s.a)
  Object.assign(g.players[1], s.b)
  g.cues.length = 0
}
// Quantize only network physics after each frame to suppress last-bit math
// differences between JS engines without reducing ordinary analogue accuracy.
export function netStep(g: Fight, a: number, b: number) {
  g.step(decode(a), decode(b))
  for (const p of g.players)
    for (const key of [
      'x',
      'z',
      'yaw',
      'forward',
      'lateral',
      'pushX',
      'pushZ',
      'airForward',
      'airSide',
      'dashX',
      'dashZ',
      'queuedX',
      'queuedZ',
    ] as const)
      p[key] = Math.round(p[key] * 1e7) / 1e7
}
export type Verdict = { winner: Side; frames: number; score: number[] }
export function verifyTape(
  hero: Identity,
  one: number[],
  two: number[],
  rival: Identity = counterpart(hero),
): Verdict | null {
  if (!Array.isArray(one) || !Array.isArray(two) || Math.max(one.length, two.length) > MAX_FRAMES)
    return null
  const fight = onlineFight(hero, rival)
  for (let i = 0; i < Math.min(one.length, two.length); i++) {
    if (!validWord(one[i]) || !validWord(two[i])) return null
    netStep(fight, one[i], two[i])
    fight.cues.length = 0
    if (fight.phase === 'result' && fight.result !== null)
      return { winner: fight.result, score: fight.players.map((p) => p.wins), frames: i + 1 }
  }
  return null
}
// Keep ring indices stable if a live Direct match has to switch to Relay.
const RELAY_WINDOW = 22
type Entry = { frame: number; save?: ReturnType<typeof snapshot>; prediction: number; events: Cue[] }
export class Rollback {
  game: Fight
  side: Side
  head = 0
  received = 0
  peerAck = 0
  rollbacks = 0
  replayed = 0
  deepest = 0
  late = 0
  waiting = false
  delay: number
  window: number
  local: number[] = []
  remote: number[] = []
  private ring: Entry[] = []
  private played = 0
  private dirty = MAX_FRAMES
  private events: Cue[] = []
  constructor(hero: Identity, seat: Side, relay = false, rival: Identity = counterpart(hero), delay = 1) {
    this.game = onlineFight(hero, rival)
    this.side = seat
    this.delay = relay ? 5 : delay
    this.window = relay ? RELAY_WINDOW : 12
    this.events = this.game.cues.splice(0)
    for (let i = 0; i < this.delay; i++) this.local.push(0)
  }
  // Never rewrite or skip a sampled input. When adding buffer, carry only
  // held axes and guard through the gap, never a jump, dash or attack.
  // On a reduction, drain the previously sent sample in advance() before
  // consuming the controller queue again. No duplicated or rewritten edges.
  adapt(delay: number) {
    if (this.window === RELAY_WINDOW || !Number.isInteger(delay) || delay < 0 || delay > 5) return
    if (delay < this.delay) this.delay--
    else this.pad(delay)
  }
  bufferFor(delay: 2 | 5) {
    if (delay === 5) this.window = RELAY_WINDOW
    this.pad(delay)
  }
  private pad(delay: number) {
    if (delay <= this.delay) return
    const held = (this.local.at(-1) ?? 0) & 32767
    while (this.local.length < Math.min(MAX_FRAMES, this.head + delay)) this.local.push(held)
    this.delay = delay
  }
  get lag() {
    return Math.max(0, this.head - this.received)
  }
  get done() {
    return this.game.phase === 'result' && this.received >= this.head && this.dirty >= this.head
  }
  get expired() {
    return this.head >= MAX_FRAMES && !this.done
  }
  get ahead() {
    return this.head - this.received
  }
  get inputs() {
    return this.local.slice(0, this.head)
  }
  packet(): Packet {
    // Overlapping packets recover dropped frames without head-of-line stalls.
    // A direct datagram goes out every tick. Retain every unacknowledged
    // input, but only repeat three confirmed ticks on the fast path.
    const overlap = this.window === RELAY_WINDOW ? 12 : 3
    const start = Math.max(0, Math.min(this.peerAck, this.local.length - overlap))
    return { start, inputs: this.local.slice(start, start + 96), ack: this.received }
  }
  receive(msg: Packet) {
    if (!validPacket(msg) || msg.start > this.head + 96 || msg.start + msg.inputs.length > this.head + 192)
      return false
    this.peerAck = Math.max(this.peerAck, Math.min(this.local.length, msg.ack))
    for (let j = 0; j < msg.inputs.length; j++) {
      const i = msg.start + j,
        v = msg.inputs[j]
      if (this.remote[i] !== undefined) continue
      this.remote[i] = v
      if (i < this.head) this.late++
      const row = this.ring[i % RELAY_WINDOW]
      if (i < this.head && row?.frame === i && row.prediction !== v) this.dirty = Math.min(this.dirty, i)
    }
    while (this.remote[this.received] !== undefined) this.received++
    return true
  }
  private simulate() {
    const i = this.head++
    let old = i - 1
    while (old >= 0 && this.remote[old] === undefined && i - old < this.window) old--
    // Stop predicting movement after six ticks. Preserve an existing guard
    // and its height until confirmation or a stall, never a fresh button edge.
    const held = (this.remote[old] ?? 0) & 32767
    const remote = this.remote[i] ?? (i - old <= 6 || held & GUARD ? held : 0)
    // A confirmed prefix can never be rewound. Reuse the slot and its
    // event list even when replaying the same frame several times.
    const slot = i % RELAY_WINDOW
    const row = (this.ring[slot] ??= { frame: i, prediction: 0, events: [] })
    row.frame = i
    row.prediction = remote
    row.save = i >= this.received ? snapshot(this.game) : undefined
    const local = this.local[i] ?? 0
    netStep(this.game, this.side ? remote : local, this.side ? local : remote)
    row.events.length = 0
    for (const cue of this.game.cues) row.events.push(cue)
    this.game.cues.length = 0
  }
  private reconcile() {
    if (this.dirty >= this.head) return
    const end = this.head,
      row = this.ring[this.dirty % RELAY_WINDOW]
    if (!row?.save || row.frame !== this.dirty) throw Error('Late input outside rollback window')
    this.head = this.dirty
    this.dirty = MAX_FRAMES
    restore(this.game, row.save)
    this.rollbacks++
    this.deepest = Math.max(this.deepest, end - this.head)
    this.replayed += end - this.head
    while (this.head < end && this.game.phase !== 'result') this.simulate()
  }
  advance(read: () => Input) {
    this.reconcile()
    // Present effects once, and only after both players supplied the inputs.
    // Release confirmed slots before their ring positions are reused.
    while (this.played < Math.min(this.head, this.received)) {
      this.events.push(...this.ring[this.played % RELAY_WINDOW].events)
      this.played++
    }
    this.waiting = this.lag >= this.window || (this.game.phase === 'result' && !this.done)
    if (this.waiting || this.expired || this.done) return false
    const index = this.head + this.delay
    if (index < MAX_FRAMES && index >= this.local.length) this.local[index] = encode(read())
    this.simulate()
    return true
  }
  takeCues() {
    return this.events.splice(0)
  }
}
