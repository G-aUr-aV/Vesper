import {
  counterpart,
  isAttack,
  intercept,
  moves,
  roster,
  legs,
  launches,
  inFlight,
  directional,
  finales,
  armored,
  EMPTY,
  guardStun,
  closes,
  crushes,
  fells,
  heavy,
  reaction,
  SLAM,
  fromLead,
  yields,
} from './moves.ts'
import type { Button, State, Strike, Identity, Reaction } from './moves.ts'
import { Corner } from './opponent.ts'
import type { Difficulty } from './levels.ts'

export type { Difficulty } from './levels.ts'
export type Mode = 'versus' | 'lab' | 'duel'
export type Bot = 'idle' | 'guard' | 'spar' | 'low'
export type Phase = 'intro' | 'fight' | 'finish' | 'result'
export type Side = 0 | 1
export type Input = {
  x: number
  z: number
  block: boolean
  dash: boolean
  jump?: boolean
  buttons: Button[]
}
export const idle = (): Input => ({ x: 0, z: 0, block: false, dash: false, buttons: [] })
// A round has to be long enough for somebody to lose the lead.
export const HP = 1600,
  // The ring is small enough that giving ground runs out.
  LIMIT = 3.9,
  // Out of reach of everything but a dash, so each round begins with a choice.
  START = 1.28,
  CLOCK = 60 * 60,
  STEP = 1 / 60
const GUARD_DANGER = 72
// Half a focus bar buys one answer: press an advantage or escape a beating.
export const HALF = 50
// When the shock of a break reaches out. Whoever cut her string short to guard
// by then keeps her feet.
const SHOCK = 8
export const TIP = 0.8
const PETAL = 34
// How long a grip can still be broken, a little over a quarter of a second.
const GRIP = 16
// Once the sky is out, a clean hit by the evening star comes back after this
// many ticks with a share of its weight. An echo alone never wins a round.
// The dark also hands her part of her gauge. Both follow the chosen level.
const ECHO = 16
const DUSK = {
  rookie: { power: 0, share: 0.2 },
  rival: { power: 80, share: 0.42 },
  veteran: { power: 100, share: 0.52 },
  ace: { power: 100, share: 0.64 },
}
const { sin, cos, hypot, PI, min, max, abs, atan2 } = Math
const clamp = (v: number, lo = 0, hi = 1) => max(lo, min(hi, v))
const smooth = (t: number) => {
  t = clamp(t)
  return t * t * (3 - 2 * t)
}
export const delta = (a: number, b: number) => atan2(sin(b - a), cos(b - a))
const approach = (p: number, x: number, k: number) => p + clamp(x - p, -k, k)
type Spot = { x: number; z: number }
const length = (p: Spot, q: Spot) => hypot(p.x - q.x, p.z - q.z)
const aim = (p: Spot, q: Spot) => atan2(q.x - p.x, q.z - p.z)
const nameOf = (id: Identity) => roster[id].name
export const opposite = (s: Side): Side => (s === 1 ? 0 : 1)
export const progress = (tick: number, start: number) => smooth((tick / start - 0.09) / 0.88)
const isKick = (a: Strike) => (legs as readonly string[]).includes(a)
export type Notice =
  | 'entrance'
  | 'announce'
  | 'salute'
  | 'bell'
  | 'fight'
  | 'wrongGuard'
  | 'opening'
  | 'perfect'
  | 'parry'
  | 'shatter'
  | 'tech'
  | 'grab'
  | 'roll'
  | 'ultimate'
  | 'punish'
  | 'dash'
  | 'jump'
  | 'land'
  | 'strike'
  | 'miss'
  | 'hit'
  | 'clash'
  | 'ko'
  | 'end'
  | 'fall'
  | 'foot'
  | 'empty'
  | 'tied'
  | 'evade'
  | 'surge'
  | 'burst'
  | 'crumple'
  | 'rim'
  | 'armor'
  | 'trait'
  | 'dusk'
  | 'echo'
  | 'victory'
export type Cue = {
  event: Notice
  side: Side
  move?: Strike
  amount?: number
  counter?: boolean
  chain?: string
  beat: number
}
export type Hit = {
  side: Side
  tick: number
  move: Strike
  damage: number
  chain: string
  counter: boolean
  blocked: boolean
  defense?: 'perfect' | 'parry' | 'shatter' | 'armor'
  punish?: boolean
}
export type Options = {
  hero: Identity
  rival?: Identity
  mode: Mode
  difficulty: Difficulty
  /** How far the opponent leans towards the next level, or the one below. */
  edge?: number
  seed?: number
  bot?: Bot
  rounds?: 1 | 2
  health?: number
  meter?: number
  entrance?: boolean
  style?: 'hunter' | 'sentinel' | 'trickster'
}
type BufferKey = {
  button: Button
  expiry: number
  /** When it went down, in samples, which also count through a hit pause. */
  at: number
  opener?: Strike
  guard: boolean
  low: boolean
}
export type Sequence = {
  kind: 'throw' | 'ultimate'
  side: Side
  tick: number
  stage: number
  pending: number
}
export class Combatant {
  id: Identity
  side: Side
  x = 0
  z = 0
  yaw = 0
  height = 0
  velocity = 0
  airTime = 0
  airForward = 0
  airSide = 0
  juggle = 0
  usedAirMove = false
  airContact = false
  jumpX = 0
  jumpZ = 0
  jumpBuffer = 0
  landingDelay = 0
  strain = 0
  guardAt = -1000
  guardEdge = -1000
  guardHeld = false
  // The last strike or dash, counted in samples, so a hit pause still counts.
  samples = 0
  pressedAt = -1000
  pressed: Button | 'dash' | '' = ''
  lastBlock = -1000
  wake = 0
  rollInput = false
  // The next press has its own direction while a step or roll is still moving.
  queuedX = 0
  queuedZ = 0
  armed = false
  directionMove = false
  lastJab = -1000
  prev = {
    x: 0,
    z: 0,
    height: 0,
    airTime: 0,
    yaw: 0,
    tick: 0,
    forward: 0,
    lateral: 0,
    walk: 0,
    action: 'ready' as State,
  }
  clockOffset = 0
  action: State = 'ready'
  tick = 0
  forward = 0
  lateral = 0
  walk = 0
  dashX = 0
  dashZ = 0
  dashWait = 0
  dashBuffer = 0
  sprint = 0
  pushX = 0
  pushZ = 0
  health = HP
  power = 0
  damage = 0
  lowHit = false
  variation = 0
  // How the last clean strike landed: where, how hard, and from which side.
  reaction: Reaction = 'head'
  impact = 0
  // A combo may fold a body once and hit the ring light once.
  folded = false
  walled = false
  // How many jumps have landed a strike on her in this combo, and the last.
  dived = 0
  divedAt = -1000
  slam = false
  // Blown off both feet by a signature. She lands flat and rises late.
  felled = false
  // Each school's signature trait. Flow counts embers, petals or a ready
  // edge. Spark marks the strike that carries it. See Fight.attune.
  flow = 0
  flowAt = -1000
  spark = false
  // Ticks until her last blow lands again, and what it will be worth.
  echo = 0
  echoed = 0
  surging = false
  surgedAt = -1000
  // One surge to a combo. Cleared by the next first hit.
  spent = false
  // Extra ticks a linked strike or a surge keeps this body reeling. Kept apart
  // from damage, which the renderer uses as the length of the reaction.
  hold = 0
  guardLow = false
  connected = false
  blocked = false
  chain = ''
  buffer: BufferKey[] = []
  hits = 0
  total = 0
  lastAt = -1000
  lastHurt = -1000
  lastAction = -1000
  leaptAt = -1000
  opener?: Strike
  previousOpener?: Strike
  openedAt = -1000
  repeats = 0
  // The string under way, the last whole one, and how often it has come since.
  tale = ''
  told = ''
  retold = 0
  toldAt = -1000
  count = 0
  wins = 0
  constructor(id: Identity, side: Side) {
    this.id = id
    this.side = side
    this.clockOffset = side * 1.38
    if (id === 'tara') this.flow = 1
  }
  snapshot() {
    const p = this.prev
    p.x = this.x
    p.height = this.height
    p.airTime = this.airTime
    p.z = this.z
    p.yaw = this.yaw
    p.action = this.action
    p.tick = this.tick
    p.forward = this.forward
    p.lateral = this.lateral
    p.walk = this.walk
  }
  enter(s: State) {
    this.action = s
    this.tick = this.hold = 0
    if (s !== 'guard' && s !== 'block') this.guardLow = false
    if (!isAttack(s)) this.chain = ''
    if (s !== 'step') this.surging = false
    if (s !== 'down') this.felled = false
    this.connected = false
    this.blocked = false
  }
  // Ticks left before this body can act again.
  get reeling() {
    return this.damage + this.hold - this.tick
  }
  get beaten() {
    return this.action === 'hurt' || this.action === 'tumble' || this.action === 'crumple'
  }
  /** On the floor, or on the way there with nothing left to say about it. */
  get floored() {
    return this.action === 'down' || this.action === 'fall'
  }
  get build() {
    return roster[this.id].build
  }
  get recovering() {
    if (this.action === 'parry') return this.tick > 8
    if (this.action === 'roll') return this.tick > 13
    return isAttack(this.action) && this.tick >= moves[this.action].start + moves[this.action].active
  }
  get airborne() {
    return this.height > 0
  }
  get ready() {
    return this.action === 'ready' || this.action === 'guard'
  }
  get facing() {
    return this.side === 0 ? 1 : -1
  }
  get guardAtRisk() {
    return this.strain >= GUARD_DANGER
  }
  get guarding() {
    return this.action === 'guard' || this.action === 'block'
  }
  get active() {
    if (!isAttack(this.action) || this.connected) return false
    const m = moves[this.action]
    return this.tick >= m.start && this.tick < m.start + m.active
  }
  get canChain() {
    return (
      isAttack(this.action) &&
      this.connected &&
      !inFlight(this.action) &&
      this.tick >= moves[this.action].start + (this.blocked ? 6 : 3)
    )
  }
  // A heavy blow that met a guard takes longer to follow up, so that whoever
  // guarded it gets her turn. Meter still buys it back.
  get canLink() {
    return (
      this.canChain &&
      !(
        this.blocked &&
        yields(this.action as Strike) &&
        this.tick < moves[this.action as Strike].start + 10
      )
    )
  }
  route(input: Button) {
    // A directional opener is a launcher, not the first cross of a ground string.
    if (this.directionMove || this.action === 'clinch') return
    const moveset = roster[this.id].chain as Partial<Record<string, Strike>>
    return moveset[this.chain + input]
  }
  constrain() {
    const q = LIMIT / max(LIMIT, hypot(this.x, this.z))
    this.x *= q
    this.z *= q
  }
}
// What a striker brought into the blow: her string, trait and last injury.
type Form = Pick<Combatant, 'hits' | 'total' | 'lastAt' | 'lastHurt' | 'flow' | 'spark'>
type Impact = {
  move: Strike
  counter: boolean
  blocked: boolean
  side: Side
  chain: string
  dir: number
  tip: boolean
}
// Long strings still pay, but each link pays less. A signature keeps more
// of its bite, so spending a full bar at the end of a route is worth it.
const falloff = [1, 1, 0.93, 0.85, 0.77, 0.68, 0.59, 0.5, 0.42, 0.35, 0.3, 0.25]
export const scaling = (count: number, special = false) =>
  max(special ? 0.5 : 0.25, falloff[min(count, falloff.length - 1)])
// The whole ring stops for a blow, for longer the more there is behind it.
// Nobody can act meanwhile, but everybody can press the next button.
export const holds = {
  light: 6,
  solid: 9,
  heavy: 12,
  special: 16,
  counter: 5,
  fold: 8,
  guard: { light: 4, solid: 5, heavy: 7, special: 9 },
  // Extra ticks a strike takes to recover when it hits nothing at all.
  miss: { light: 6, solid: 9, heavy: 12, special: 12 },
}
const heft = (m: { power: number; special?: boolean }) =>
  m.special ? 'special' : m.power >= 95 ? 'heavy' : m.power >= 60 ? 'solid' : 'light'

export class Fight {
  players: [Combatant, Combatant]
  options: Options
  phase: Phase = 'intro'
  beat = 0
  sequence: Sequence | null = null
  elapsed = 0
  combatClock = CLOCK
  round = 1
  result: Side | null = null
  freeze = 0
  private reach: (() => void)[] = []
  seed: number
  log: Hit[] = []
  cues: Cue[] = []
  bot: Bot
  cpu: Corner
  finishKO = false
  best = 0
  scored = [0, 0]
  limit = 0
  previousBearing = PI / 2
  bearing = PI / 2
  constructor(o: Options) {
    this.options = o
    this.bot = o.bot ?? 'idle'
    this.seed = o.seed ?? Math.floor(Math.random() * 4294967296)
    this.cpu = new Corner(o.difficulty, o.style, o.edge, o.hero)
    this.players = this.create()
    this.start()
  }
  create(): [Combatant, Combatant] {
    return [
      new Combatant(this.options.hero, 0),
      new Combatant(this.options.rival ?? counterpart(this.options.hero), 1),
    ]
  }
  start() {
    const old = this.players
    this.players = this.create()
    const lab = this.options.mode === 'lab'
    this.phase = lab ? 'fight' : 'intro'
    this.elapsed = 0
    this.sequence = null
    this.combatClock = CLOCK
    this.freeze = 0
    this.result = null
    this.previousBearing = this.bearing = PI / 2
    this.finishKO = false
    this.limit = lab ? 0 : this.round === 1 ? (this.options.entrance ? 176 : 79) : 61
    this.cpu.reset()
    this.players.forEach((p, i) => {
      p.wins = old[i].wins
      p.power = lab ? 100 : this.round === 1 ? 24 : min(74, old[i].power + 12)
      if (!lab && i === 0 && this.round === 1) {
        p.health = this.options.health ?? HP
        p.power = this.options.meter ?? p.power
      }
      p.x = -p.facing * (lab ? 0.523 : START)
      p.yaw = (p.facing * PI) / 2
      p.enter(lab ? 'ready' : 'intro')
      p.snapshot()
    })
    if (!lab) {
      this.cue('bell', 0)
      if (this.limit > 120) this.cue('entrance', 0)
      else this.cue('announce', 0)
    }
  }
  cue(event: Notice, side: Side, move?: Strike, amount?: number, counter?: boolean, chain?: string) {
    this.cues.push({ event, side, move, amount, counter, chain, beat: this.beat })
  }
  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }
  get distance() {
    return length(...this.players)
  }
  get matchOver() {
    return this.players.some((p) => p.wins >= (this.options.rounds ?? 2))
  }
  get seconds() {
    return Math.ceil(this.combatClock / 60)
  }
  get clock() {
    return this.beat * STEP
  }
  get rate() {
    // The blow hangs, and then the body leaves it and gathers speed.
    if (this.phase === 'finish' && this.finishKO && this.elapsed < 8)
      return this.freeze ? 0.3 : 0.44 + 0.07 * this.elapsed
    // Everybody gets to see whose ultimate this is going to be.
    if (this.sequence?.kind === 'ultimate' && this.sequence.stage < 0) return 0.5
    return 1
  }
  get title() {
    return this.result === null ? 'Draw' : nameOf(this.players[this.result].id) + ' wins'
  }
  get lab() {
    return this.options.mode === 'lab'
  }
  get cameraSpan() {
    return this.distance
  }
  skipIntro() {
    if (this.phase !== 'intro') return
    this.phase = 'fight'
    this.elapsed = 0
    for (const p of this.players) p.enter('ready')
    this.cue('fight', 0)
  }
  resetLab() {
    if (!this.lab) return
    this.start()
    this.log.length = 0
    this.cues.length = 0
    this.scored = [0, 0]
    this.best = 0
  }
  // Sample edge-triggered inputs even during impact hold. Only accepted
  // commands survive recovery; holding a button never repeats an attack.
  record(p: Combatant, input: Input, hand = true) {
    if (this.phase !== 'fight' && !(this.phase === 'intro' && this.limit - this.elapsed < 8)) return
    if (this.sequence) {
      if (this.sequence.kind === 'throw' && this.sequence.side !== p.side && input.buttons.includes('A'))
        p.lastJab = this.beat
      return
    }
    p.samples++
    if (input.block && !p.guardHeld) {
      // A new guard press supersedes stale inputs, including during hit stop.
      // The current action still recovers normally. Record fresh chords below.
      p.buffer.length = 0
      p.jumpBuffer = p.dashBuffer = 0
      if (hand) this.chord(p, input)
      // Tapping repeatedly cannot refresh the perfect guard window.
      if (p.ready && this.beat - p.guardEdge >= 15) p.guardAt = this.beat
      p.guardEdge = this.beat
    }
    p.guardHeld = input.block
    for (const button of input.buttons) {
      if (button === 'A') p.lastJab = this.beat
      p.pressed = button
      p.pressedAt = p.samples
      if (button === 'X' && p.power < 100) {
        this.cue('empty', p.side)
        continue
      }
      if (p.buffer.length >= 4) continue
      const ending = p.buffer[p.buffer.length - 1]?.expiry ?? 0
      const extension = isAttack(p.action) ? clamp(moves[p.action].start - p.tick + 7, 0, 23) : 0
      const expiry = max(this.beat + max(16, extension), ending + 19)
      const opener =
        input.block && button === 'A' ? 'clinch' : directional(p.id, button, input.x * p.facing)
      p.buffer.push({ button, expiry, at: p.samples, opener, guard: input.block, low: input.z < -0.29 })
    }
    if (input.dash) {
      p.pressed = 'dash'
      p.pressedAt = p.samples
      p.dashBuffer = 8
      p.rollInput = input.block || p.floored
      const mag = max(0.001, hypot(input.x, input.z))
      p.queuedX = mag < 0.21 ? (p.rollInput ? -1 : 1) : (p.facing * input.x) / mag
      p.queuedZ = mag < 0.21 ? 0 : input.z / mag
    }
    if (input.jump && !p.airborne && p.action !== 'jump') {
      // Resolve the direction at the moment of the press. A thumb can
      // already be off the stick when a hit pause releases the jump.
      p.jumpX = input.x
      p.jumpZ = input.z
      p.jumpBuffer = 10
    }
  }
  // Two thumbs never land on the same tick. When Guard follows a strike or a
  // dash this closely, both were one press, and the strike that had already
  // begun to move becomes what was meant: a throw, a parry, an ultimate, a
  // roll or a Break.
  private chord(p: Combatant, input: Input) {
    const age = p.samples - p.pressedAt
    const button = p.pressed
    if (!button || age > (button === 'dash' ? 4 : 3)) return
    p.pressed = ''
    const begun = p.tick <= age && !p.connected
    if (button === 'dash') {
      if (begun && p.action === 'step' && !p.surging) {
        p.enter('ready')
        p.dashWait = 0
      }
      p.dashBuffer = 8
      p.rollInput = true
      if (hypot(input.x, input.z) < 0.21) p.queuedX = -1
    } else if (button === 'X' || button === 'A' || button === 'B') {
      const fresh = begun && isAttack(p.action) && p.chain === button && !p.airborne
      if (fresh && button === 'X') {
        p.armed = true
        p.power = 0
        return
      }
      if (fresh) {
        p.enter('ready')
        p.openedAt = -1000
        if (p.spark) p.flow = 1
        p.spark = false
      }
      if (button === 'X' && p.power < 100) return
      p.buffer.push({
        button,
        expiry: this.beat + 16,
        at: p.samples,
        opener: button === 'A' ? 'clinch' : undefined,
        guard: true,
        low: input.z < -0.29,
      })
    }
  }
  step(first: Input, partner?: Input) {
    if (this.phase === 'result') return
    const [a, b] = this.players
    a.snapshot()
    b.snapshot()
    this.previousBearing = this.bearing
    this.record(a, first)
    // A Practice lesson can drive the partner with real controls.
    // Solo opponents still make their own decisions.
    const paired = this.options.mode === 'duel' || (this.lab && partner !== undefined)
    let second = partner ?? idle()
    if (paired) this.record(b, second)
    if (this.freeze > 0) {
      this.freeze--
      return
    }
    this.beat++
    this.elapsed++
    if (this.phase === 'intro') {
      if (this.limit > 120) {
        if (this.elapsed === 56) this.cue('entrance', 1)
        if (this.elapsed === 121) this.cue('announce', 0)
      }
      if (++a.tick >= this.limit) this.skipIntro()
      else b.tick = a.tick
      return
    }
    if (this.phase === 'finish') {
      this.closing()
      return
    }
    if (!paired) {
      second =
        this.lab && this.bot !== 'spar'
          ? { ...idle(), block: this.bot === 'guard' || this.bot === 'low', z: this.bot === 'low' ? -1 : 0 }
          : this.cpu.think(this)
      this.record(b, second, false)
    }
    if (this.sequence) {
      this.perform(this.sequence)
      if (!this.lab && (a.health <= 0 || b.health <= 0)) this.finish()
      return
    }
    if (!this.lab) this.combatClock--
    // Both sides move from where the other stood at the start of the tick, so
    // neither seat tracks a step sooner.
    this.act(a, b, first)
    this.act(b, a, second)
    // What one side does to the other waits until both have moved.
    this.carry()
    this.separate()
    this.updateBearing()
    // Detect both attacks from the same positions so a trade has no P1 bias.
    const aHit = this.detect(a, b),
      bHit = this.detect(b, a)
    if (aHit?.move === 'clinch' && bHit?.move === 'clinch') this.escape()
    else {
      // A clean hit stuffs a grab. If both strikes land, resolve a trade.
      // In a trade the second blow was thrown before the first one landed.
      const thrown = aHit && bHit ? { ...b } : b
      const one = aHit && (!bHit || aHit.move !== 'clinch'),
        two = bHit && (!aHit || bHit.move !== 'clinch')
      if (one) this.resolve(aHit, !!bHit)
      if (two) this.resolve(bHit, !!aHit, thrown)
      // Both start counting again from the same place.
      if (one && two && !aHit.blocked && !bHit.blocked) a.hits = b.hits = 1
    }
    this.carry()
    if (this.lab) {
      for (const p of this.players) {
        if (this.beat - p.lastHurt >= 115) p.health = HP
        if (this.beat - p.lastAction >= 60 && !isAttack(p.action)) p.power = 100
      }
    } else if (a.health <= 0 || b.health <= 0 || (!this.sequence && this.combatClock <= 0)) {
      this.finish()
    }
  }
  updateBearing() {
    const [a, b] = this.players
    this.bearing += delta(this.bearing, aim(a, b))
  }
  /** Nothing is left over for the next tick but what the fields say. */
  get settled() {
    return !this.reach.length
  }
  private carry() {
    if (this.reach.length) for (const land of this.reach.splice(0)) land()
  }
  startAttack(
    p: Combatant,
    q: Combatant,
    button: Button,
    route: Strike | undefined,
    opener?: Strike,
    armed = false,
  ) {
    const key = route ?? opener ?? roster[p.id].moves[button]
    if (button === 'X' && p.power < 100) return
    const chain = (route ? p.chain : '') + button
    if (p.buffer[0]) {
      const next = p.buffer[0]
      if (Object.hasOwn(roster[p.id].chain, chain + next.button))
        next.expiry = max(next.expiry, this.beat + moves[key].start + 10)
    }
    // A mixed string, getting hit or a pause ends the repetition. Keep
    // single-button links (like DD) together as one attempt.
    if (route) {
      if (button !== chain[0]) p.openedAt = -1000
      p.tale = chain
      // A named string is a promise. Once its next strike is on the way the
      // rival reels until it arrives, and only a Break gets her out. So is a
      // signature at the end of any string.
      const named =
        p.connected &&
        !p.blocked &&
        (button === 'X' || roster[p.id].routes.some(([, s]) => s.startsWith(chain)))
      if (named)
        this.reach.push(() => {
          if (q.action === 'hurt') q.hold += min(8, max(0, moves[key].start + 2 - q.reeling))
        })
    } else {
      p.retold = p.tale === p.told && p.lastHurt < p.toldAt ? p.retold + 1 : 0
      p.told = p.tale
      p.toldAt = this.beat
      p.tale = button
      const repeat = p.opener === key && this.beat - p.openedAt <= 60 && p.lastHurt < p.openedAt
      p.repeats = repeat ? p.repeats + 1 : 0
      p.previousOpener = p.opener
      p.opener = key
      p.openedAt = this.beat
    }
    p.enter(key)
    this.charge(p, key)
    p.armed = armed
    p.directionMove = !!opener && !route && !inFlight(key)
    p.wake = 0
    // A signature needs the whole bar and spends half of it. Only the ultimate
    // takes everything.
    if (moves[key].special) p.power = armed ? 0 : HALF
    p.yaw = aim(p, q.prev)
    p.chain = chain
    p.sprint = 0
    p.lastAction = this.beat
    p.forward *= 0.42
    p.lateral *= 0.36
    p.dashBuffer = 0
    p.jumpBuffer = 0
    p.count++
    this.cue('strike', p.side, key, undefined, false, chain)
  }
  jump(p: Combatant, q: Combatant) {
    p.enter('jump')
    p.jumpBuffer = p.dashBuffer = p.sprint = 0
    p.airTime = 0
    p.usedAirMove = p.airContact = false
    p.leaptAt = this.beat
    p.yaw = aim(p, q.prev)
    const m = max(1, hypot(p.jumpX, p.jumpZ))
    p.airForward = clamp(((p.jumpX * p.facing) / m) * 2.47 + p.forward * 0.24, -2.45, 3.25)
    p.airSide = clamp((p.jumpZ / m) * 1.8 + p.lateral * 0.28, -2.32, 2.32)
    p.forward = p.lateral = 0
    this.cue('jump', p.side)
  }
  // The six traits. Each rewards the way its school already wants to fight,
  // and each has a plain answer: hit Kaia, crowd Elara, go low on Rumi, hold
  // your strike against Zuri, throw Veyra, and rush Tara with a string.
  attune(p: Combatant, q: Combatant) {
    const age = this.beat - p.flowAt
    if (p.id === 'kaia') {
      if (p.flow && age > 150) p.flow = 0
    } else if (p.id === 'elara') {
      const gap = length(p, q.prev)
      p.flow = gap > 1.24 && gap < 1.46 ? 1 : 0
    } else if (p.id === 'rumi') {
      if (p.flow && age > 20) p.flow = 0
    } else if (p.id === 'zuri') {
      if (p.flow && age > 90) p.flow = 0
    } else if (p.id === 'tara' && !p.flow && age > 400) {
      p.flow = 1
      this.cue('trait', p.side)
    } else if (p.id === 'vesper') this.afterlight(p, q)
  }
  // The evening star fights the first half of a round with what she borrowed.
  // Then she breaks free of whatever is happening to her, and the sky goes out.
  private afterlight(p: Combatant, q: Combatant) {
    if (!p.flow && p.health > 0 && p.health <= HP / 2 && !p.floored) {
      p.flow = 1
      p.flowAt = this.beat
      const held = p.power
      p.power = 100
      this.burst(p)
      p.power = max(held, DUSK[this.options.difficulty].power)
      this.cue('dusk', p.side)
    }
    if (p.echo && !--p.echo) {
      const damage = min(p.echoed, q.health - 1)
      p.echoed = 0
      if (damage <= 0) return
      q.health -= damage
      q.lastHurt = this.beat
      this.scored[p.side] += damage
      this.cue('echo', p.side, undefined, damage)
    }
  }
  charge(p: Combatant, move: Strike) {
    p.spark = false
    if (!p.flow || (p.id !== 'rumi' && p.id !== 'zuri')) return
    if (p.id === 'rumi' && isKick(move)) return
    p.spark = move !== 'clinch'
    if (p.spark) p.flow = 0
  }
  // A miss has to be earned. Zuri only collects one that came close.
  dodge(p: Combatant) {
    if (p.id !== 'zuri' || p.flow) return
    p.flow = 1
    p.flowAt = this.beat
    this.cue('trait', p.side)
  }
  petal(p: Combatant) {
    if (p.id !== 'veyra') return
    p.flow = min(3, p.flow + 1)
    p.flowAt = this.beat
    this.cue('trait', p.side)
  }
  // Tara trades posture for ground. One high or mid blow cannot stop her.
  absorbs(q: Combatant, move: Strike) {
    if (q.id !== 'tara' || !q.flow || q.airborne || !isAttack(q.action) || !armored(q.action)) return false
    const m = moves[q.action]
    return (
      q.tick >= 7 &&
      q.tick < m.start + m.active &&
      moves[move].level !== 'low' &&
      !moves[move].special &&
      move !== 'clinch'
    )
  }
  // Cut a landed strike short and go again. Works on hit and on guard.
  surge(p: Combatant, q: Combatant) {
    p.power -= HALF
    p.surgedAt = this.beat
    p.spent = true
    p.enter('step')
    p.surging = true
    p.dashX = 1.12
    p.dashZ = 0
    p.dashBuffer = p.jumpBuffer = p.sprint = 0
    p.dashWait = 20
    p.openedAt = -1000
    p.yaw = aim(p, q.prev)
    this.reach.push(() => {
      if (q.action === 'hurt') q.hold += 11
      else if (q.action === 'block') q.hold += 3
      else if (q.action === 'tumble') q.velocity = max(q.velocity, 0.034)
      // The push is already spent, so the follow-up always has a target.
      q.pushX *= 0.35
      q.pushZ *= 0.35
    })
    this.freeze = max(this.freeze, 5)
    this.cue('surge', p.side)
  }
  burst(p: Combatant) {
    p.power -= HALF
    p.buffer.length = 0
    p.enter('burst')
    p.dashBuffer = p.jumpBuffer = p.pushX = p.pushZ = 0
    p.slam = false
    if (p.airborne) {
      p.usedAirMove = true
      p.velocity = 0.026
      p.airForward = p.airSide = 0
    }
    this.cue('burst', p.side)
  }
  // The shock itself. It deals no damage and a rival who saw it coming can
  // guard it, which leaves the spender open for a full punish.
  blast(p: Combatant, q: Combatant) {
    if (q.action === 'burst' || q.floored || length(p, q) > 1.75) return
    const dir = aim(p, q)
    if (q.guarding || q.action === 'roll') {
      if (q.guarding) {
        q.enter('block')
        q.damage = 5
        q.pushX = sin(dir) * 0.018
        q.pushZ = cos(dir) * 0.018
        this.cue('clash', p.side, undefined, 0)
      }
      p.connected = false
      p.blocked = true
      return
    }
    p.connected = true
    q.buffer.length = 0
    q.jumpBuffer = q.dashBuffer = 0
    q.hits = 0
    if (q.airborne) {
      q.enter('tumble')
      q.juggle = 3
      q.velocity = 0.045
      q.airForward = q.airSide = 0
    } else {
      q.enter('stagger')
      q.damage = 19
    }
    q.pushX = sin(dir) * 0.2
    q.pushZ = cos(dir) * 0.2
    this.freeze = max(this.freeze, 9)
  }
  // Velocity is in metres per tick. Keep the trajectory separate from the
  // current strike, so an interruption or time-out cannot reset the height.
  flight(p: Combatant, q: Combatant, end = false) {
    p.airTime++
    p.height = max(0, p.height + p.velocity)
    p.velocity -= 0.00565
    if (p.height === 0) {
      const knocked = p.action === 'tumble'
      p.juggle = p.airTime = p.velocity = 0
      p.airForward = p.airSide = 0
      if (!end) {
        // A kick that only met a guard lands heavily, and it's the other one's turn.
        p.landingDelay = !p.usedAirMove || (p.airContact && !p.blocked) ? 4 : p.blocked ? 11 : 7
        p.enter(knocked ? 'down' : 'landing')
      } else if (p.action === 'jump' || p.action === 'tumble') p.enter('ready')
      this.cue('land', p.side)
      return
    }
    if (end || p.action === 'tumble') return
    const move = p.airForward
    const dx = move * STEP * (move > 0 ? smooth((length(p, q.prev) - 0.875) / 0.27) : 1)
    const dz = p.airSide * STEP * p.facing
    p.x += sin(p.yaw) * dx + cos(p.yaw) * dz
    p.z += cos(p.yaw) * dx - sin(p.yaw) * dz
    p.yaw += delta(p.yaw, aim(p, q.prev)) * (p.action === 'jump' ? 0.34 : 0.06)
  }
  act(p: Combatant, q: Combatant, input: Input) {
    const was = p.action
    if (isAttack(was) && !p.connected && p.tick === moves[was].start + moves[was].active - 1)
      p.buffer.length = 0
    p.tick++
    this.attune(p, q)
    p.wake = max(0, p.wake - 1)
    if (this.beat - p.lastBlock > 40) p.strain = max(0, p.strain - (p.guarding ? 0.75 : 1.5))
    if (was === 'block' && input.block) p.guardLow = input.z < -0.29
    if (was === 'fall' && p.tick >= SLAM.fall) {
      // The end of an ultimate. She has met the floor, and lies where she fell.
      p.enter('down')
      p.felled = true
      p.tick = SLAM.down
      if (p.reaction === 'body') p.reaction = 'head'
      this.cue('fall', p.side)
    }
    if (was === 'down') {
      // Every landing has a safe recovery. Guard rises early, Dash rolls out.
      if (p.felled && p.tick === SLAM.down) this.cue('fall', p.side)
      const rest = p.felled ? 22 : 0
      if (p.tick >= 17 + rest || (p.tick >= 8 + rest && (input.block || p.dashBuffer))) {
        p.enter('ready')
        p.wake = 5
        if (p.dashBuffer) p.dashWait = 0
      }
    }
    if (was === 'crumple' && p.reeling <= 0) p.enter('down')
    if (p.beaten && p.dashBuffer && p.rollInput && p.power >= HALF && p.health > 0) {
      // In the last ticks of a stun the same press is simply a roll.
      if (was !== 'hurt' || p.reeling > 4) this.burst(p)
    }
    if (p.dashWait > 0) p.dashWait--
    p.dashBuffer = max(0, p.dashBuffer - 1)
    p.jumpBuffer = max(0, p.jumpBuffer - 1)
    if (
      isAttack(was)
        ? p.tick >= moves[was].end + (!p.connected ? holds.miss[heft(moves[was])] : 0)
        : was === 'roll'
          ? p.tick >= 23
          : was === 'parry'
            ? p.tick >= 25
            : was === 'burst'
              ? p.tick >= (p.blocked ? EMPTY : p.connected ? 22 : 30)
              : was === 'step'
                ? p.tick >= (p.surging ? 11 : 14)
                : was === 'landing'
                  ? p.tick >= p.landingDelay
                  : (was === 'hurt' || was === 'block' || was === 'stagger') && p.reeling <= 0
    )
      p.enter(p.airborne ? 'jump' : 'ready')
    // A press is an intention, and those go stale. One that carries a string on
    // waits for its turn. Any other is forgotten in well under half a second,
    // so letting go of the buttons lets go of the fight.
    while (
      p.buffer.length &&
      (p.buffer[0].expiry < this.beat ||
        (p.samples - p.buffer[0].at > 24 && !(isAttack(p.action) && p.route(p.buffer[0].button))))
    )
      p.buffer.shift()
    const pending = p.buffer[0]
    const route = pending && !pending.guard ? p.route(pending.button) : undefined
    // A surge holds an early press until it has carried the body back into
    // reach, so mashing the follow-up never turns into a whiff.
    const carried = p.tick >= 3 && (length(p, q.prev) < 1 || p.tick >= 9)
    const canExit =
      (p.action === 'step' && (p.surging ? carried : p.tick >= 7)) ||
      (p.action === 'landing' && p.landingDelay === 4 && p.tick >= 2)
    const follow = p.canChain && !p.blocked && launches(p.action)
    const control = p.ready || canExit
    // Dash, then D. The step's own momentum becomes the strike.
    const rush =
      p.action === 'step' &&
      p.dashX > 0.5 &&
      p.tick >= 3 &&
      p.tick <= 13 &&
      pending?.button === 'D' &&
      !pending.guard
    const press =
      p.canChain &&
      p.power >= HALF &&
      p.dashBuffer > 0 &&
      !p.rollInput &&
      p.queuedX > 0.4 &&
      !p.spent &&
      !moves[p.action as Strike].special
    if (press) this.surge(p, q)
    else if (p.dashBuffer && p.rollInput && !p.dashWait && control) {
      p.enter('roll')
      p.dashBuffer = p.jumpBuffer = p.sprint = 0
      p.dashWait = 38
      p.dashX = -Math.max(0.22, Math.abs(p.queuedX))
      p.dashZ = p.queuedZ
      p.yaw = aim(p, q.prev)
      this.cue('roll', p.side)
    } else if (pending?.guard && pending.button === 'B' && control) {
      p.buffer.shift()
      p.enter('parry')
      p.guardLow = pending.low
      p.dashBuffer = p.jumpBuffer = 0
    } else if (p.jumpBuffer && (control || follow)) this.jump(p, q)
    else if (pending && (control || rush || (p.canLink && route) || follow)) {
      p.buffer.shift()
      this.startAttack(
        p,
        q,
        pending.button,
        p.canLink ? route : undefined,
        rush ? roster[p.id].rush : !follow ? pending.opener : undefined,
        pending.guard && pending.button === 'X' && !follow,
      )
    } else if (p.ready || (canExit && input.block)) {
      if (input.block) {
        if (p.action !== 'guard') p.enter('guard')
        p.guardLow = input.z < -0.29
        p.dashBuffer = 0
      } else if (p.dashBuffer > 0 && !p.dashWait) {
        p.enter('step')
        p.dashX = p.queuedX
        p.dashZ = p.queuedZ
        p.dashBuffer = 0
        // Giving ground takes longer to gather for than taking it.
        p.dashWait = p.dashX < -0.2 ? 30 : 20
        p.sprint = 0
        if (p.id === 'rumi' && p.dashX > -0.4) {
          p.flow = 1
          p.flowAt = this.beat
        }
        this.cue('dash', p.side)
      } else if (p.action === 'guard') p.enter('ready')
    }
    if (p.action === 'jump' && !p.airborne && p.tick >= 2) p.velocity = p.build.jump
    if (p.airborne || p.velocity > 0) {
      this.flight(p, q)
      const link =
        p.action === 'hammer' &&
        p.airContact &&
        !p.blocked &&
        p.tick >= moves.hammer.start + 2 &&
        (pending?.button === 'C' || pending?.button === 'D')
      if (
        ((p.action === 'jump' && p.airTime >= 2 && !p.usedAirMove) || link) &&
        pending &&
        pending.button !== 'X'
      ) {
        const key = pending.button === 'A' || pending.button === 'B' ? 'hammer' : roster[p.id].airKick
        // A very late press should be the first grounded command on touchdown.
        if (p.velocity > 0 || p.height + p.velocity * moves[key].start > 0.002825 * moves[key].start ** 2) {
          p.buffer.shift()
          p.usedAirMove = true
          if (link) p.airForward = max(p.airForward, 2.18)
          this.startAttack(p, q, pending.button, undefined, key)
        }
      }
      if (isAttack(p.action) && p.tick === moves[p.action].start - 4) this.cue('miss', p.side, p.action)
      this.inertia(p)
      return
    }
    const action = p.action
    let dx = 0,
      dz = 0
    const face = aim(p, q.prev)
    const direction = delta(p.yaw, face)
    const lastWalk = p.walk
    if (action === 'ready') {
      p.yaw += direction * 0.63
      const u = input.x * p.facing,
        mag = max(1, hypot(u, input.z))
      p.sprint = u > 0.82 && length(p, q.prev) > 1.71 ? p.sprint + 1 : 0
      const pace = p.id === 'kaia' ? 1 + 0.035 * p.flow : 1
      const top =
        u < 0
          ? p.build.back
          : length(p, q.prev) <= 0.875
            ? 0
            : p.build.forward * pace + smooth((p.sprint - 5) / 8) * 1.21
      p.forward = approach(p.forward, (u * top) / mag, 0.715)
      p.lateral = approach(p.lateral, (input.z * p.build.side * pace) / mag, 0.66)
      dx = p.forward * STEP
      dz = p.lateral * STEP
      p.walk += hypot(dx, dz * 1.24) / 0.987
    } else if (action === 'roll') {
      const speed = smooth((p.tick + 1) / 20) - smooth(p.tick / 20)
      dx = p.dashX * speed * 1.19
      dz = p.dashZ * speed * 1.26
      p.forward = p.lateral = 0
      p.yaw += direction * 0.42
    } else if (action === 'step') {
      const speed = smooth((p.tick + 1) / 13) - smooth(p.tick / 13)
      dx = p.dashX * speed * (p.dashX >= 0 ? 1.075 * p.build.dash : 0.926 * p.build.retreat)
      if (p.surging) dx *= smooth((length(p, q.prev) - 0.86) / 0.2)
      dz = p.dashZ * speed * 0.957 * p.build.slip
      p.forward = dx * 22
      p.lateral = dz * 25
      p.walk += hypot(dx, dz) * 1.04
      p.yaw += direction * 0.48
    } else {
      p.sprint = 0
      p.forward *= 0.48
      p.lateral *= 0.48
      if (action === 'burst' && p.tick === SHOCK) this.reach.push(() => this.blast(p, q))
      if (isAttack(action)) {
        const m = moves[action]
        // The turn locks during commitment. Straight attacks can be
        // sidestepped, whereas sweeping attacks cover a wider angle.
        if (p.tick < m.start * 0.44) p.yaw += direction * 0.76
        if (p.tick === m.start - 5) this.cue('miss', p.side, action)
        const dist = max(0, progress(p.tick, m.start) - progress(p.tick - 1, m.start))
        const advance = length(p, q.prev)
        dx = m.travel * dist * smooth((advance - 0.846) / 0.23)
      } else p.yaw += direction * (p.guarding ? 0.74 : 0.21)
    }
    if (Math.floor(lastWalk * 2) !== Math.floor(p.walk * 2)) this.cue('foot', p.side)
    p.x += sin(p.yaw) * dx + cos(p.yaw) * dz * p.facing
    p.z += cos(p.yaw) * dx - sin(p.yaw) * dz * p.facing
    this.inertia(p)
  }
  inertia(p: Combatant) {
    p.x += p.pushX
    p.z += p.pushZ
    // A body thrown into the ring light hangs there, open, for a moment.
    if (p.slam && hypot(p.x, p.z) > LIMIT && p.action === 'hurt' && hypot(p.pushX, p.pushZ) > 0.012) {
      p.slam = false
      p.walled = true
      p.enter('stagger')
      p.damage = 33
      p.pushX = p.pushZ = 0
      this.freeze = max(this.freeze, 7)
      this.cue('rim', p.side)
    }
    // Nothing slows a falling body down until it meets the floor.
    const drag = p.action === 'fall' && p.tick < SLAM.fall ? 0.9 : 0.807
    p.pushX *= drag
    p.pushZ *= drag
    p.constrain()
  }
  separate() {
    const [a, b] = this.players
    const minDist = 0.86,
      far = 4.52
    for (let k = 0; k < 4; k++) {
      const dist = length(a, b)
      if (dist >= minDist && dist <= far) return
      const margin = clamp(dist, minDist, far) - dist
      const dx = (dist === 0 ? 1 : (b.x - a.x) / dist) * margin,
        dz = (dist === 0 ? 0 : (b.z - a.z) / dist) * margin
      const pressure = (p: Combatant) => p.forward > 0 || isAttack(p.action)
      const ratio = margin > 0 && pressure(a) !== pressure(b) ? (pressure(a) ? 0.93 : 0.07) : 0.5
      a.x -= dx * ratio
      a.z -= dz * ratio
      b.x += dx * (1 - ratio)
      b.z += dz * (1 - ratio)
      a.constrain()
      b.constrain()
    }
  }
  detect(p: Combatant, q: Combatant): Impact | undefined {
    if (!p.active || !isAttack(p.action) || q.floored || q.wake > 0) return
    if (
      p.action === 'clinch' &&
      (q.airborne ||
        q.action === 'block' ||
        q.action === 'hurt' ||
        q.action === 'crumple' ||
        q.action === 'jump')
    )
      return
    // Nothing touches a break while its shock is still opening.
    if (q.action === 'burst' && q.tick <= 14 && !q.blocked) return
    const m = moves[p.action]
    const dist = length(p, q),
      yaw = aim(p, q)
    const offAxis = abs(sin(yaw - p.yaw)) * dist
    // Each evasion only lasts for the visibly committed part of the move.
    const response = intercept(q.action, q.tick, p.action)
    const evade =
      response === 'slip' ||
      response === 'vault' ||
      (q.action === 'step' && abs(q.dashZ) > 0.57 && q.tick >= 2 && q.tick <= 10 && m.tracking < 0.39) ||
      // Rumi bobs as she steps. A high strike passes over her shoulder.
      (q.id === 'rumi' &&
        q.action === 'step' &&
        q.tick >= 2 &&
        q.tick <= 7 &&
        m.level === 'high' &&
        !m.special &&
        p.action !== 'clinch') ||
      (q.action === 'roll' && q.tick >= 2 && q.tick <= 13 && m.level !== 'low' && m.tracking <= 0.48)
    const over =
      q.airborne &&
      (q.juggle >= 3 ||
        (m.level === 'low' && q.height > 0.081) ||
        (m.level === 'mid' &&
          !inFlight(p.action) &&
          !launches(p.action) &&
          !m.special &&
          q.height > (q.action === 'tumble' ? 0.652 : 0.48)))
    const duck = q.guarding && q.guardLow && m.level === 'high'
    if (dist > m.range || abs(delta(p.yaw, yaw)) > 1.19 || offAxis > m.tracking || evade || over || duck) {
      const near = p.tick === m.start && !duck
      if (near && dist <= m.range + 0.06) this.cue('evade', q.side, p.action)
      // Swaying just out of reach counts. Standing and watching does not.
      const swaying =
        q.action === 'step' ||
        q.action === 'roll' ||
        q.airborne ||
        (q.action === 'ready' && hypot(q.forward, q.lateral) > 1)
      if (near && dist <= m.range + 0.28 && swaying) this.dodge(q)
      return
    }
    const blocked =
      p.action !== 'clinch' && q.guarding && (q.guardLow ? m.level === 'low' : m.level !== 'low')
    const counter = !q.airborne && isAttack(q.action) && q.tick < moves[q.action].start
    const tip = p.id === 'elara' && isKick(p.action) && !inFlight(p.action) && dist >= m.range * TIP
    return { side: p.side, move: p.action, dir: yaw, blocked, counter, chain: p.chain, tip }
  }
  resolve(hit: Impact, trade = false, form: Form = this.players[hit.side]) {
    const { side, move, dir, blocked, chain } = hit
    const p = this.players[side],
      q = this.players[opposite(side)],
      m = moves[move]
    // Ginga turns a dodge into a counter-hit, wherever the rival stands.
    const counter = hit.counter || (!blocked && form.spark && p.id === 'zuri' && !q.airborne)
    if (move === 'clinch') {
      this.sequence = { kind: 'throw', side, tick: 0, stage: 0, pending: 0 }
      p.enter('throw')
      q.enter('caught')
      for (const f of this.players) {
        f.yaw = aim(f, this.players[opposite(f.side)])
        f.buffer.length = 0
        f.jumpBuffer = f.dashBuffer = f.pushX = f.pushZ = 0
      }
      this.cue('grab', side, move)
      return
    }
    // A well-timed intercept arrests one blow and keeps Veyra's attack
    // advancing. Unlike a regular parry it cannot catch lows or other supers.
    if (intercept(q.action, q.tick, move) === 'parry') {
      p.enter('stagger')
      p.damage = 24
      p.buffer.length = 0
      p.hits = 0
      this.freeze = 7
      this.petal(q)
      this.cue('clash', side, move, 0)
      this.cue('parry', q.side, move)
      this.log.push({
        side,
        move,
        tick: this.beat,
        damage: 0,
        counter: false,
        blocked: true,
        chain,
        defense: 'parry',
      })
      if (this.log.length > 100) this.log.shift()
      return
    }
    const parried =
      q.action === 'parry' &&
      q.tick >= 2 &&
      q.tick <= 8 &&
      (q.guardLow ? m.level === 'low' : m.level !== 'low')
    if (!parried && !trade && this.absorbs(q, move)) {
      this.armor(p, q, move, chain)
      return
    }
    const repeated = p.repeats > 0 && chain.length === 1 && !m.special && !inFlight(move)
    // The same string for the third time running gives its last blow away.
    const recited =
      p.retold > 0 && chain === p.told && chain.length > 1 && !m.special && p.lastHurt < p.toldAt
    const opening = blocked && (repeated || recited)
    // Timing the block must never shorten a repeat's counter window.
    const stagger = opening ? max(22, m.end - m.start) : 15
    const sharp = q.id === 'veyra' ? 1 : 0
    const perfect = blocked && this.beat - q.guardAt <= 4 + sharp
    if (perfect || parried) {
      p.enter('stagger')
      p.damage = parried ? 29 : stagger
      p.buffer.length = 0
      q.enter('block')
      q.damage = parried ? 5 : 3
      q.strain = max(0, q.strain - (parried ? 56 : 30))
      q.guardAt = -1000
      q.power = min(100, q.power + (parried ? 24 : 12))
      p.hits = 0
      this.freeze = parried ? 9 : opening ? 6 : 4
      this.petal(q)
      const defense = parried ? 'parry' : 'perfect'
      this.cue('clash', side, move, 0)
      this.cue(defense, q.side, move)
      this.log.push({
        side,
        move,
        tick: this.beat,
        damage: 0,
        counter: false,
        blocked: true,
        chain,
        defense,
      })
      if (this.log.length > 100) this.log.shift()
      return
    }
    const wrongGuard = q.guarding && !blocked
    const punish = !trade && !blocked && (q.recovering || q.action === 'stagger')
    // Check the warning before adding this hit's pressure. Only Citadel
    // can break a fresh guard. All other signatures require a red bar.
    const broken = blocked && m.special && (q.guardAtRisk || move === 'sunder')
    if (blocked) {
      const strain = m.special ? 100 - GUARD_DANGER : Math.round(m.power / 10)
      // Halve each repeated opener down to zero. A heavy still builds
      // more pressure than a jab, but neither shatters a correct guard.
      const added = repeated ? Math.floor(strain / 2 ** min(4, p.repeats)) : strain
      q.strain = min(100, q.strain + added)
      q.lastBlock = this.beat
    }
    const cinema = !trade && !blocked && m.special && p.armed && !q.airborne
    // The counter only tells the truth: a rival who could have answered in
    // between starts it over.
    const caught = q.beaten || q.action === 'stagger'
    const chainable = caught && form.hits > 0 && this.beat - form.lastAt < 80 && form.lastHurt < form.lastAt
    const count = chainable ? form.hits + 1 : 1
    const tip = hit.tip && !q.airborne
    const petals = !blocked && p.id === 'veyra' && !q.airborne ? form.flow : 0
    const edge =
      (p.id === 'kaia' ? 1 + 0.1 * form.flow : 1) *
      (tip ? 1.25 : 1) *
      (form.spark && p.id === 'rumi' ? 1.3 : 1) *
      (form.spark && p.id === 'zuri' ? 1.25 : 1) *
      (punish && count === 1 && !counter ? 1.1 : 1)
    const raw =
      Math.round(
        m.power * (q.juggle ? 0.79 : 1) * (counter ? 1.21 : 1) * edge * scaling(count, m.special),
      ) +
      petals * PETAL
    const damage = blocked ? (m.special ? 25 : 0) : cinema ? min(52, q.health - 1) : raw
    const kick = isKick(move)
    // A surge has to pay for itself with the life bar. The rest of that combo
    // earns no focus, and nobody gets to surge twice in one.
    if (count === 1 || this.beat - p.surgedAt > 120) p.spent = false
    const earn = p.spent ? 0 : 1
    if (!m.special) p.power = min(100, p.power + Math.ceil(((blocked ? 0.06 : 0.13) * raw + 1) * earn))
    q.power = min(100, q.power + (blocked ? 4 : Math.ceil(0.075 * raw)))
    if (!blocked && (petals || tip || form.spark)) this.cue('trait', side, move, petals || 1)
    if (petals) {
      // In a trade both sides earn their focus before any of it is lost.
      this.reach.push(() => (q.power = max(0, q.power - petals * 7)))
      p.flow = 0
    }
    p.spark = false
    if (!blocked) {
      if (p.id === 'kaia' && !trade) {
        p.flow = min(3, p.flow + 1)
        p.flowAt = this.beat
      }
      if (q.id === 'kaia') q.flow = 0
      if (p.id === 'vesper' && p.flow && !trade && !m.special && raw >= 40) {
        p.echo = ECHO
        p.echoed = Math.round(raw * DUSK[this.options.difficulty].share)
      }
    }
    if (inFlight(move)) p.airContact = true
    if (p.action === move) {
      p.connected = true
      p.blocked = blocked
    }
    if (!blocked) {
      p.hits = count
      p.total = damage + (chainable ? form.total : 0)
      p.lastAt = this.beat
      q.lastHurt = this.beat
      q.hits = 0
      if (!side) this.best = max(this.best, p.hits)
    } else p.hits = 0
    this.scored[side] += damage
    q.health = max(this.lab ? 1 : 0, q.health - damage)
    q.lowHit = m.level === 'low'
    q.variation = fromLead(move) ? 0 : 1
    q.impact = clamp(raw / 125, 0.25, 1)
    if (!blocked) q.reaction = reaction(move)
    if (!blocked && count === 1) {
      q.folded = q.walled = false
      q.dived = 0
      q.divedAt = -1000
    }
    if (!blocked && inFlight(move) && p.leaptAt !== q.divedAt) {
      q.dived++
      q.divedAt = p.leaptAt
    }
    q.slam = !blocked && !q.walled && !q.airborne && !launches(move) && (heavy(move) || counter)
    q.damage = blocked ? guardStun(move) : m.stun + (counter ? 4 : 0) + (tip ? 2 : 0)
    if (opening) {
      // A predictable strike bounces off the guard. No string cancel.
      // Leave time to answer with any school's first strike at close range.
      p.enter('stagger')
      p.buffer.length = 0
      p.damage = stagger
      q.damage = 3
    }
    // The second jump to land in one combo takes her off her feet. Nobody keeps
    // a rival standing by leaping at her again and again.
    const toss = !blocked && (launches(move) || q.airborne || (inFlight(move) && q.dived > 1))
    const fold = !blocked && !toss && counter && !q.folded && crushes(move)
    if (fold) {
      q.enter('crumple')
      q.damage = 48
      q.folded = true
      q.slam = false
    } else if (toss) {
      q.enter('tumble')
      // Diminishing relaunches rule out infinite air loops, even near the rim.
      q.velocity = q.airborne ? [0.041, 0.028, 0.004][min(2, q.juggle)] : 0.081
      q.airTime = 0
      q.airSide = q.airForward = 0
      q.juggle++
    } else if (broken) {
      q.enter('stagger')
      q.strain = 0
      q.damage = 43
      q.buffer.length = 0
    } else if (!blocked && !cinema && fells(move)) {
      q.enter('down')
      q.felled = !!m.special
    } else q.enter(blocked ? 'block' : 'hurt')
    if (!blocked) q.buffer.length = 0
    q.jumpBuffer = q.dashBuffer = 0
    const pushBack = repeated && p.repeats >= 2 && !blocked && !toss
    // The last word of a string, or a heavy counter, sends a body sliding.
    // Mid-string links stay close enough for the next one to connect.
    const last = !blocked && !fold && !toss && (p.directionMove || closes(p.id, chain))
    const shove =
      (last && (heavy(move) || move === 'push' || move === 'ponteira') ? 0.86 : 0) +
      (last && heavy(move) && (counter || punish) ? 0.2 : 0)
    const force =
      (m.special
        ? 1.06
        : toss
          ? 0.107 + q.juggle * 0.014
          : fold
            ? 0.05
            : (kick ? 0.28 : 0.089 + raw * 0.00081) + shove) *
      // A signature that met a guard leaves her right there, still turning.
      (opening ? 0.24 : blocked ? (m.special ? 0.42 : 0.9) : pushBack ? 1.65 : 1)
    q.pushX = sin(dir) * force * 0.215
    q.pushZ = cos(dir) * force * 0.215
    // At the rim the defender cannot slide back. Transfer the extra
    // separation to the attacker, so a corner cannot sustain the loop.
    if (pushBack && hypot(q.x + sin(dir) * force, q.z + cos(dir) * force) > LIMIT) {
      p.pushX = -q.pushX * 0.4
      p.pushZ = -q.pushZ * 0.4
    }
    // Give both sides a longer input pause on a predictable block.
    const stop = blocked ? holds.guard[heft(m)] : holds[heft(m)]
    this.freeze = max(
      this.freeze,
      blocked ? max(stop, opening ? 7 : 0) : stop + (fold ? holds.fold : counter ? holds.counter : 0),
    )
    this.cue(blocked ? 'clash' : 'hit', side, move, damage, counter, chain)
    if (fold) this.cue('crumple', side, move)
    if (wrongGuard) this.cue('wrongGuard', q.side, move)
    if (opening) this.cue('opening', q.side, move)
    if (broken) this.cue('shatter', side, move)
    if (punish) this.cue('punish', side, move, damage)
    if (cinema) {
      this.sequence = { kind: 'ultimate', side, tick: 0, stage: -1, pending: 52 - damage }
      this.cue('ultimate', side, move)
      p.armed = false
      q.pushX = q.pushZ = 0
      for (const f of this.players) {
        f.buffer.length = 0
        f.jumpBuffer = f.dashBuffer = f.forward = f.lateral = 0
      }
    }
    this.log.push({
      side,
      move,
      tick: this.beat,
      damage,
      counter,
      blocked,
      chain,
      punish,
      defense: broken ? 'shatter' : undefined,
    })
    if (this.log.length > 100) this.log.shift()
  }
  armor(p: Combatant, q: Combatant, move: Strike, chain: string) {
    const damage = min(q.health - 1, Math.round(moves[move].power * 0.6))
    q.flow = 0
    q.flowAt = this.beat
    q.health -= damage
    q.power = min(100, q.power + 5)
    p.connected = true
    if (inFlight(move)) p.airContact = true
    p.blocked = true
    p.hits = 0
    p.power = min(100, p.power + 3)
    this.scored[p.side] += damage
    this.freeze = max(this.freeze, 6)
    this.cue('clash', p.side, move, 0)
    this.cue('armor', q.side, move, damage)
    this.log.push({
      side: p.side,
      move,
      tick: this.beat,
      damage,
      counter: false,
      blocked: true,
      chain,
      defense: 'armor',
    })
    if (this.log.length > 100) this.log.shift()
  }
  escape() {
    this.sequence = null
    for (const f of this.players) {
      const away = aim(this.players[opposite(f.side)], f)
      f.pushX = sin(away) * 0.073
      f.pushZ = cos(away) * 0.073
      f.enter('stagger')
      f.damage = 15
      f.buffer.length = 0
      f.hits = 0
    }
    this.freeze = 4
    this.cue('tech', 0, 'clinch')
  }
  // Both players share this short, tick-driven choreography. No browser
  // timers, random poses or damage from the renderer can affect a replay.
  perform(sequence: Sequence) {
    const { side, kind } = sequence
    const p = this.players[side],
      q = this.players[opposite(side)]
    const t = ++sequence.tick
    p.tick++
    q.tick++
    if (kind === 'throw') {
      if (t <= GRIP && this.beat - q.lastJab <= 5) {
        this.escape()
        return
      }
      if (t === 31) {
        this.sequenceHit(sequence, 'clinch', roster[p.id].grab, true)
        // Silk knot wrings a rival's focus out. Silk reaper buys space.
        if (p.id === 'veyra') q.power = max(0, q.power - 18)
        const carry = p.id === 'elara' ? 1.5 : p.id === 'tara' ? 0.7 : 1
        q.pushX *= carry
        q.pushZ *= carry
        p.enter('landing')
        p.landingDelay = 13
        p.power = min(100, p.power + 17)
      }
      return
    }
    const parts = finales[p.id]
    if (sequence.stage === -1 && t < 20) return
    if (sequence.stage === -1 || p.tick >= moves[p.action as Strike].start + 6) {
      const [key] = parts[++sequence.stage]
      p.enter(key)
      p.count++
      p.lastAction = this.beat
      this.cue('strike', side, key)
    }
    const [key, power] = parts[sequence.stage]
    const m = moves[key]
    const gap = this.distance
    const dx = max(0, gap - 0.934) * 0.21
    p.x += sin(p.yaw) * dx
    p.z += cos(p.yaw) * dx
    p.constrain()
    if (p.tick === m.start - 4) this.cue('miss', side, key)
    if (p.tick === m.start) this.sequenceHit(sequence, key, power, sequence.stage === parts.length - 1)
  }
  sequenceHit(sequence: Sequence, key: Strike, amount: number, final: boolean) {
    const { side } = sequence
    const p = this.players[side],
      q = this.players[opposite(side)]
    const throwHit = key === 'clinch'
    const damage = final ? amount + sequence.pending : min(amount, q.health - 1)
    if (!final) sequence.pending += amount - damage
    q.health = max(this.lab ? 1 : 0, q.health - damage)
    this.scored[side] += damage
    q.lastHurt = p.lastAt = this.beat
    p.hits = throwHit ? 1 : p.hits + 1
    p.total = throwHit ? damage : p.total + damage
    q.hits = 0
    q.lowHit = false
    q.power = min(100, q.power + Math.ceil(0.075 * damage))
    if (!side) this.best = max(this.best, p.hits)
    p.connected = true
    // Every blow of an ultimate stops the picture for a beat. The last one holds
    // until the drawing is over, so that everybody sees her fly.
    this.freeze = throwHit ? 7 : final ? 21 : 6
    q.enter(!final ? 'hurt' : throwHit ? 'down' : 'fall')
    // A throw has already turned her over. Only the last of the drop is left.
    if (throwHit) {
      q.felled = true
      q.tick = SLAM.down - 4
    }
    q.damage = 23
    q.reaction = reaction(key)
    q.variation = fromLead(key) ? 0 : 1
    q.impact = final ? 1 : 0.95
    if (final) {
      this.sequence = null
      q.pushX = sin(p.yaw) * 0.17
      q.pushZ = cos(p.yaw) * 0.17
    }
    const chain = throwHit ? 'G+A' : 'G+X'
    this.cue('hit', side, key, damage, false, chain)
    this.log.push({ side, move: key, tick: this.beat, damage, counter: false, blocked: false, chain })
    if (this.log.length > 100) this.log.shift()
  }
  finish() {
    const [a, b] = this.players
    this.phase = 'finish'
    this.elapsed = 0
    this.result = a.health === b.health ? null : a.health > b.health ? 0 : 1
    this.finishKO = min(a.health, b.health) === 0
    if (this.result !== null) this.players[this.result].wins++
    for (const p of this.players) {
      p.buffer.length = 0
      if (p.health === 0) {
        const thrown = p.felled && p.tick > 0
        p.enter('fall')
        if (thrown) p.tick = SLAM.fall - 6
        else {
          // However light the last touch was, it carries her off her feet.
          const push = hypot(p.pushX, p.pushZ)
          const force = max(push * 0.8, 0.11)
          const [x, z] = push > 0.001 ? [p.pushX / push, p.pushZ / push] : [-sin(p.yaw), -cos(p.yaw)]
          p.pushX = x * force
          p.pushZ = z * force
        }
      } else if (!this.finishKO && !p.airborne) p.enter('ready')
    }
    if (this.finishKO) this.freeze = 10
    this.cue(this.result === null ? 'tied' : this.finishKO ? 'ko' : 'end', this.result ?? 0)
  }
  closing() {
    for (const p of this.players) {
      p.tick++
      if (p.airborne || p.velocity > 0) this.flight(p, this.players[opposite(p.side)], true)
      this.inertia(p)
      if (p.action === 'fall' && p.tick === SLAM.fall) this.cue('fall', p.side)
      if (isAttack(p.action) && p.tick >= moves[p.action].end) p.enter(p.airborne ? 'jump' : 'ready')
      if (this.elapsed === 42 && p.side === this.result) p.enter('win')
      if (this.elapsed === 68 && p.side === this.result) this.cue('salute', p.side)
      p.forward *= 0.7
      p.lateral *= 0.7
    }
    this.updateBearing()
    if (this.matchOver && this.elapsed >= 141) {
      this.phase = 'result'
      this.cue('victory', this.result!)
    } else if (!this.matchOver && this.elapsed >= 124) {
      if (this.result !== null) this.round++
      this.start()
    }
  }
}
