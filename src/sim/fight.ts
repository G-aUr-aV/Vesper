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
} from './moves.ts'
import type { Button, State, Strike, Identity } from './moves.ts'
import { Corner } from './opponent.ts'

export type Difficulty = 'rookie' | 'rival' | 'ace'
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
export const HP = 1000,
  LIMIT = 4.71,
  CLOCK = 60 * 60,
  STEP = 1 / 60
const GUARD_DANGER = 72
const { sin, cos, hypot, PI, min, max, abs, atan2 } = Math
const clamp = (v: number, lo = 0, hi = 1) => max(lo, min(hi, v))
const smooth = (t: number) => {
  t = clamp(t)
  return t * t * (3 - 2 * t)
}
export const delta = (a: number, b: number) => atan2(sin(b - a), cos(b - a))
const approach = (p: number, x: number, k: number) => p + clamp(x - p, -k, k)
const length = (p: Combatant, q: Combatant) => hypot(p.x - q.x, p.z - q.z)
const aim = (p: Combatant, q: Combatant) => atan2(q.x - p.x, q.z - p.z)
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
  defense?: 'perfect' | 'parry' | 'shatter'
  punish?: boolean
}
export type Options = {
  hero: Identity
  rival?: Identity
  mode: Mode
  difficulty: Difficulty
  seed?: number
  bot?: Bot
  rounds?: 1 | 2
  health?: number
  meter?: number
  entrance?: boolean
  style?: 'hunter' | 'sentinel' | 'trickster'
}
type BufferKey = { button: Button; expiry: number; opener?: Strike; guard: boolean; low: boolean }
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
  opener?: Strike
  previousOpener?: Strike
  openedAt = -1000
  repeats = 0
  count = 0
  wins = 0
  constructor(id: Identity, side: Side) {
    this.id = id
    this.side = side
    this.clockOffset = side * 1.38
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
    this.tick = 0
    if (s !== 'guard' && s !== 'block') this.guardLow = false
    if (!isAttack(s)) this.chain = ''
    this.connected = false
    this.blocked = false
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
type Impact = { move: Strike; counter: boolean; blocked: boolean; side: Side; chain: string; dir: number }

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
    this.cpu = new Corner(o.difficulty, o.style)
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
      p.x = -p.facing * (lab ? 0.523 : 0.916)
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
    return this.phase === 'finish' && this.finishKO && this.elapsed < 15 ? 0.33 : 1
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
  record(p: Combatant, input: Input) {
    if (this.phase !== 'fight' && !(this.phase === 'intro' && this.limit - this.elapsed < 8)) return
    if (this.sequence) {
      if (this.sequence.kind === 'throw' && this.sequence.side !== p.side && input.buttons.includes('A'))
        p.lastJab = this.beat
      return
    }
    if (input.block && !p.guardHeld) {
      // A new guard press supersedes stale inputs, including during hit stop.
      // The current action still recovers normally. Record fresh chords below.
      p.buffer.length = 0
      p.jumpBuffer = p.dashBuffer = 0
      // Tapping repeatedly cannot refresh the perfect guard window.
      if (p.ready && this.beat - p.guardEdge >= 15) p.guardAt = this.beat
      p.guardEdge = this.beat
    }
    p.guardHeld = input.block
    for (const button of input.buttons) {
      if (button === 'A') p.lastJab = this.beat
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
      p.buffer.push({ button, expiry, opener, guard: input.block, low: input.z < -0.29 })
    }
    if (input.dash) {
      p.dashBuffer = 8
      p.rollInput = input.block || p.action === 'down'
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
      this.record(b, second)
    }
    if (this.sequence) {
      this.perform(this.sequence)
      if (!this.lab && (a.health <= 0 || b.health <= 0)) this.finish()
      return
    }
    if (!this.lab) this.combatClock--
    this.act(a, b, first)
    this.act(b, a, second)
    this.separate()
    this.updateBearing()
    // Detect both attacks from the same positions so a trade has no P1 bias.
    const aHit = this.detect(a, b),
      bHit = this.detect(b, a)
    if (aHit?.move === 'clinch' && bHit?.move === 'clinch') this.escape()
    else {
      // A clean hit stuffs a grab. If both strikes land, resolve a trade.
      if (aHit && (!bHit || aHit.move !== 'clinch')) this.resolve(aHit, !!bHit)
      if (bHit && (!aHit || bHit.move !== 'clinch')) this.resolve(bHit, !!aHit)
    }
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
  startAttack(p: Combatant, q: Combatant, button: Button, route: Strike | undefined, opener?: Strike) {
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
    } else {
      const repeat = p.opener === key && this.beat - p.openedAt <= 60 && p.lastHurt < p.openedAt
      p.repeats = repeat ? p.repeats + 1 : 0
      p.previousOpener = p.opener
      p.opener = key
      p.openedAt = this.beat
    }
    p.enter(key)
    p.armed = false
    p.directionMove = !!opener && !route && !inFlight(key)
    p.wake = 0
    if (moves[key].special) p.power = 0
    p.yaw = aim(p, q)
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
    p.yaw = aim(p, q)
    const m = max(1, hypot(p.jumpX, p.jumpZ))
    p.airForward = clamp(((p.jumpX * p.facing) / m) * 2.47 + p.forward * 0.24, -2.45, 3.25)
    p.airSide = clamp((p.jumpZ / m) * 1.8 + p.lateral * 0.28, -2.32, 2.32)
    p.forward = p.lateral = 0
    this.cue('jump', p.side)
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
        p.landingDelay = p.usedAirMove && !p.airContact ? 7 : 4
        p.enter(knocked ? 'down' : 'landing')
      } else if (p.action === 'jump' || p.action === 'tumble') p.enter('ready')
      this.cue('land', p.side)
      return
    }
    if (end || p.action === 'tumble') return
    const move = p.airForward
    const dx = move * STEP * (move > 0 ? smooth((length(p, q) - 0.875) / 0.27) : 1)
    const dz = p.airSide * STEP * p.facing
    p.x += sin(p.yaw) * dx + cos(p.yaw) * dz
    p.z += cos(p.yaw) * dx - sin(p.yaw) * dz
    p.yaw += delta(p.yaw, aim(p, q)) * (p.action === 'jump' ? 0.34 : 0.06)
  }
  act(p: Combatant, q: Combatant, input: Input) {
    const was = p.action
    if (isAttack(was) && !p.connected && p.tick === moves[was].start + moves[was].active - 1)
      p.buffer.length = 0
    p.tick++
    p.wake = max(0, p.wake - 1)
    if (this.beat - p.lastBlock > 40) p.strain = max(0, p.strain - (p.guarding ? 0.75 : 1.5))
    if (was === 'block' && input.block) p.guardLow = input.z < -0.29
    if (was === 'down') {
      // Every landing has a safe recovery. Guard rises early, Dash rolls out.
      if (p.tick >= 17 || (p.tick >= 8 && (input.block || p.dashBuffer))) {
        p.enter('ready')
        p.wake = 5
        if (p.dashBuffer) p.dashWait = 0
      }
    }
    if (p.dashWait > 0) p.dashWait--
    p.dashBuffer = max(0, p.dashBuffer - 1)
    p.jumpBuffer = max(0, p.jumpBuffer - 1)
    if (
      isAttack(was)
        ? p.tick >= moves[was].end + (!p.connected ? 4 : 0)
        : was === 'roll'
          ? p.tick >= 23
          : was === 'parry'
            ? p.tick >= 25
            : was === 'step'
              ? p.tick >= 14
              : was === 'landing'
                ? p.tick >= p.landingDelay
                : (was === 'hurt' || was === 'block' || was === 'stagger') && p.tick >= p.damage
    )
      p.enter(p.airborne ? 'jump' : 'ready')
    while (p.buffer.length && p.buffer[0].expiry < this.beat) p.buffer.shift()
    const pending = p.buffer[0]
    const route = pending && !pending.guard ? p.route(pending.button) : undefined
    const canExit =
      (p.action === 'step' && p.tick >= 7) ||
      (p.action === 'landing' && p.landingDelay === 4 && p.tick >= 2)
    const follow = p.canChain && !p.blocked && launches(p.action)
    const control = p.ready || canExit
    if (p.dashBuffer && p.rollInput && !p.dashWait && control) {
      p.enter('roll')
      p.dashBuffer = p.jumpBuffer = p.sprint = 0
      p.dashWait = 38
      p.dashX = -Math.max(0.22, Math.abs(p.queuedX))
      p.dashZ = p.queuedZ
      p.yaw = aim(p, q)
      this.cue('roll', p.side)
    } else if (pending?.guard && pending.button === 'B' && control) {
      p.buffer.shift()
      p.enter('parry')
      p.guardLow = pending.low
      p.dashBuffer = p.jumpBuffer = 0
    } else if (p.jumpBuffer && (control || follow)) this.jump(p, q)
    else if (pending && (control || (p.canChain && route) || follow)) {
      p.buffer.shift()
      this.startAttack(
        p,
        q,
        pending.button,
        p.canChain ? route : undefined,
        !follow ? pending.opener : undefined,
      )
      p.armed = pending.guard && pending.button === 'X' && p.power === 0 && !follow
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
        p.dashWait = 20
        p.sprint = 0
        this.cue('dash', p.side)
      } else if (p.action === 'guard') p.enter('ready')
    }
    if (p.action === 'jump' && !p.airborne && p.tick >= 2) p.velocity = p.id === 'elara' ? 0.091 : 0.087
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
    const face = aim(p, q)
    const direction = delta(p.yaw, face)
    const lastWalk = p.walk
    if (action === 'ready') {
      p.yaw += direction * 0.63
      const u = input.x * p.facing,
        mag = max(1, hypot(u, input.z))
      p.sprint = u > 0.82 && length(p, q) > 1.71 ? p.sprint + 1 : 0
      const top = u < 0 ? 2.17 : length(p, q) <= 0.875 ? 0 : 2.68 + smooth((p.sprint - 5) / 8) * 1.21
      p.forward = approach(p.forward, (u * top) / mag, 0.715)
      p.lateral = approach(p.lateral, (input.z * 2.29) / mag, 0.66)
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
      dx = p.dashX * speed * (p.dashX >= 0 ? 1.075 : 0.926)
      dz = p.dashZ * speed * 0.957
      p.forward = dx * 22
      p.lateral = dz * 25
      p.walk += hypot(dx, dz) * 1.04
      p.yaw += direction * 0.48
    } else {
      p.sprint = 0
      p.forward *= 0.48
      p.lateral *= 0.48
      if (isAttack(action)) {
        const m = moves[action]
        // The turn locks during commitment. Straight attacks can be
        // sidestepped, whereas sweeping attacks cover a wider angle.
        if (p.tick < m.start * 0.44) p.yaw += direction * 0.76
        if (p.tick === m.start - 5) this.cue('miss', p.side, action)
        const dist = max(0, progress(p.tick, m.start) - progress(p.tick - 1, m.start))
        const advance = length(p, q)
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
    p.pushX *= 0.807
    p.pushZ *= 0.807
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
    if (!p.active || !isAttack(p.action) || q.action === 'down' || q.wake > 0) return
    if (
      p.action === 'clinch' &&
      (q.airborne || q.action === 'block' || q.action === 'hurt' || q.action === 'jump')
    )
      return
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
      if (p.tick === m.start && dist <= m.range + 0.06 && !duck) this.cue('evade', q.side, p.action)
      return
    }
    const blocked =
      p.action !== 'clinch' && q.guarding && (q.guardLow ? m.level === 'low' : m.level !== 'low')
    const counter = !q.airborne && isAttack(q.action) && q.tick < moves[q.action].start
    return { side: p.side, move: p.action, dir: yaw, blocked, counter, chain: p.chain }
  }
  resolve(hit: Impact, trade = false) {
    const { side, move, dir, blocked, counter, chain } = hit
    const p = this.players[side],
      q = this.players[opposite(side)],
      m = moves[move]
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
      this.freeze = 4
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
    const repeated = p.repeats > 0 && chain.length === 1 && !m.special && !inFlight(move)
    const opening = blocked && repeated
    // Timing the block must never shorten a repeat's counter window.
    const stagger = opening ? max(16, m.end - m.start) : 15
    const perfect = blocked && this.beat - q.guardAt <= 4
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
      this.freeze = parried || opening ? 6 : 3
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
    const chainable = p.hits > 0 && this.beat - p.lastAt < 46 && p.lastHurt < p.lastAt
    const count = chainable ? p.hits + 1 : 1
    const raw = Math.round(
      m.power * (q.juggle ? 0.79 : 1) * (counter ? 1.21 : 1) * max(0.7, 1 - 0.055 * (count - 1)),
    )
    const damage = blocked ? (m.special ? 25 : 0) : cinema ? min(52, q.health - 1) : raw
    const kick = isKick(move)
    if (!m.special) p.power = min(100, p.power + Math.ceil((blocked ? 0.06 : 0.165) * raw) + 1)
    q.power = min(100, q.power + (blocked ? 4 : Math.ceil(0.104 * raw)))
    if (p.action === move) {
      p.connected = true
      if (inFlight(move)) p.airContact = true
      p.blocked = blocked
    }
    if (!blocked) {
      p.hits = count
      p.total = damage + (chainable ? p.total : 0)
      p.lastAt = this.beat
      q.lastHurt = this.beat
      q.hits = 0
      if (!side) this.best = max(this.best, p.hits)
    } else p.hits = 0
    this.scored[side] += damage
    q.health = max(this.lab ? 1 : 0, q.health - damage)
    q.lowHit = m.level === 'low'
    q.variation = kick ? 1 : this.beat % 2
    q.damage = blocked ? max(7, Math.round(0.42 * m.stun)) : m.stun + (counter ? 4 : 0)
    if (opening) {
      // A predictable strike bounces off the guard. No string cancel.
      // Leave time to answer with any school's first strike at close range.
      p.enter('stagger')
      p.buffer.length = 0
      p.damage = stagger
      q.damage = 3
    }
    const toss = !blocked && (launches(move) || q.airborne)
    if (toss) {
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
    } else if (!blocked && !cinema && (m.special || move === 'sweep' || move === 'reel')) {
      q.enter('down')
    } else q.enter(blocked ? 'block' : 'hurt')
    if (!blocked) q.buffer.length = 0
    q.jumpBuffer = q.dashBuffer = 0
    const pushBack = repeated && p.repeats >= 2 && !blocked && !toss
    const force =
      (m.special ? 0.714 : toss ? 0.107 + q.juggle * 0.014 : kick ? 0.28 : 0.089 + raw * 0.00081) *
      (opening ? 0.24 : blocked ? 0.66 : pushBack ? 1.65 : 1)
    q.pushX = sin(dir) * force * 0.215
    q.pushZ = cos(dir) * force * 0.215
    // At the rim the defender cannot slide back. Transfer the extra
    // separation to the attacker, so a corner cannot sustain the loop.
    if (pushBack && hypot(q.x + sin(dir) * force, q.z + cos(dir) * force) > LIMIT) {
      p.pushX = -q.pushX * 0.4
      p.pushZ = -q.pushZ * 0.4
    }
    // Give both sides a longer input pause only on a predictable block.
    this.freeze = max(this.freeze, opening ? 6 : blocked ? 1 : m.special ? 6 : m.power >= 95 ? 3 : 2)
    this.cue(blocked ? 'clash' : 'hit', side, move, damage, counter, chain)
    if (wrongGuard) this.cue('wrongGuard', q.side, move)
    if (opening) this.cue('opening', q.side, move)
    if (broken) this.cue('shatter', side, move)
    if (punish) this.cue('punish', side, move)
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
      if (t <= 12 && this.beat - q.lastJab <= 5) {
        this.escape()
        return
      }
      if (t === 31) {
        this.sequenceHit(sequence, 'clinch', moves.clinch.power, true)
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
    q.power = min(100, q.power + Math.ceil(0.104 * damage))
    if (!side) this.best = max(this.best, p.hits)
    p.connected = true
    this.freeze = final ? 7 : 3
    q.enter(final ? 'down' : 'hurt')
    q.damage = 23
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
      if (p.health === 0) p.enter('fall')
      else if (!this.finishKO && !p.airborne) p.enter('ready')
    }
    this.cue(this.result === null ? 'tied' : this.finishKO ? 'ko' : 'end', this.result ?? 0)
  }
  closing() {
    for (const p of this.players) {
      p.tick++
      if (p.airborne || p.velocity > 0) this.flight(p, this.players[opposite(p.side)], true)
      this.inertia(p)
      if (p.action === 'fall' && p.tick === 31) this.cue('fall', p.side)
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
