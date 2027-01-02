import { arenas } from './arenas.ts'
import type { Arena } from './arenas.ts'
import { decode, encode, netStep, validWord } from './net/rollback.ts'
import { cleanLook } from './progress.ts'
import type { Look } from './progress.ts'
import { Fight, HP } from './sim/fight.ts'
import type { Cue, Input, Options, Side } from './sim/fight.ts'
import { levels } from './sim/levels.ts'
import { isAttack, isIdentity, moves, roster, star } from './sim/moves.ts'
import type { Identity } from './sim/moves.ts'

// A match is kept as the buttons that were pressed in it, and the seed the CPU
// thought with. Everything else follows from those, so a whole fight is a few
// kilobytes and comes back exactly, from any side and at any speed.

/** What kind of match it was, and how far along, for its name on the shelf. */
export type Billing = { kind: 'versus' | 'duel' | 'arcade' | 'survival' | 'online'; stage?: number }
export type Setting = {
  arena: Arena
  looks: [Look, Look]
  billing: Billing
  /** How near the star was. */
  near: number
}
type Terms = Options & { rival: Identity; seed: number }
export type Tape = Setting & {
  options: Terms
  /** Our side of the screen. Only an online match can put us on the right. */
  seat: Side
  when: number
  /** Somebody wants to hold on to this one. */
  kept?: boolean
  /** How it ended. A tape that ends any other way was made by other rules. */
  end: { ticks: number; result: Side; wins: [number, number]; health: [number, number] }
  keys: [string, string]
}

// The opening was cut short just before this tick.
const SKIP = 1 << 26
// Three rounds to the bell, their openings and their endings, and some air.
const LONGEST = 20000

// Equal words in a row are written once, with how many there were.
export function pack(words: readonly number[]) {
  const out: string[] = []
  for (let i = 0; i < words.length;) {
    let n = i + 1
    while (words[n] === words[i]) n++
    out.push(words[i].toString(36) + (n - i > 1 ? '.' + (n - i).toString(36) : ''))
    i = n
  }
  return out.join(' ')
}
export function unpack(text: string) {
  const words: number[] = []
  if (!text) return words
  for (const run of text.split(' ')) {
    const [, word, count = '1'] = /^([0-9a-z]+)(?:\.([0-9a-z]+))?$/.exec(run) ?? []
    const w = parseInt(word, 36),
      n = parseInt(count, 36)
    if (!(w < 2 * SKIP) || !validWord(w & ~SKIP) || !n || words.length + n > LONGEST) return null
    for (let i = 0; i < n; i++) words.push(w)
  }
  return words
}

const ending = (g: Fight): Omit<Tape['end'], 'ticks'> => ({
  result: g.result!,
  wins: [g.players[0].wins, g.players[1].wins],
  health: [g.players[0].health, g.players[1].health],
})

/** Sits between the controls and the fight, and writes down what goes past. */
export class Recorder {
  readonly options: Terms
  private words: [number[], number[]] = [[], []]
  private cut = false
  constructor(options: Options & { rival: Identity }) {
    this.options = { ...options, seed: options.seed ?? Math.floor(Math.random() * 2 ** 32) }
  }
  /** The opening is about to be skipped. */
  skip() {
    this.cut = true
  }
  // The fight gets what the tape will say, to the last bit. A stick has 127
  // places on each axis here, which is more than a thumb does.
  take(first: Input, second: Input): [Input, Input] {
    const a = encode(first),
      b = encode(second)
    this.words[0].push(this.cut ? a | SKIP : a)
    this.words[1].push(b)
    this.cut = false
    return [decode(a), decode(b)]
  }
  finish(g: Fight, setting: Setting, when = Date.now()): Tape | null {
    const [one, two] = this.words
    if (g.result === null || g.phase !== 'result' || one.length > LONGEST) return null
    return {
      ...setting,
      options: this.options,
      seat: 0,
      when,
      end: { ticks: one.length, ...ending(g) },
      // The CPU needs no notes. It will think of the same things again.
      keys: [pack(one), this.options.mode === 'duel' ? pack(two) : ''],
    }
  }
}
/** An online match, from the two logs of buttons that decided it. */
export function onlineTape(
  g: Fight,
  logs: [number[], number[]],
  seat: Side,
  setting: Omit<Setting, 'billing' | 'near'>,
  when = Date.now(),
): Tape | null {
  if (g.result === null || g.phase !== 'result' || logs[0].length !== logs[1].length) return null
  return {
    ...setting,
    billing: { kind: 'online' },
    near: 0,
    options: g.options as Terms,
    seat,
    when,
    end: { ticks: logs[0].length, ...ending(g) },
    keys: [pack(logs[0]), pack(logs[1])],
  }
}

// A deep copy that stays a fight. The rules it was made with are shared.
function copy<V>(v: V): V {
  if (typeof v !== 'object' || v === null) return v
  if (Array.isArray(v)) return v.map(copy) as V
  const out = Object.create(Object.getPrototypeOf(v))
  for (const key of Object.keys(v) as (keyof V)[])
    out[key] = key === 'policy' || key === 'options' ? v[key] : copy(v[key])
  return out
}

export type Beat = 'round' | 'ko' | 'ultimate' | 'art' | 'turn' | 'counter' | 'combo'
/** A moment worth finding again, and what to call it. */
export type Mark = { at: number; side: Side; beat: Beat; worth: number; name: string }
const worth: Record<Beat, number> = {
  round: 0,
  ko: 100,
  ultimate: 80,
  art: 52,
  combo: 40,
  turn: 34,
  counter: 26,
}
// What to keep on either side of each, in ticks.
const around: Record<Beat, [number, number]> = {
  round: [0, 0],
  ko: [104, 84],
  ultimate: [32, 150],
  art: [66, 46],
  combo: [118, 40],
  turn: [70, 50],
  counter: [58, 42],
}
const turns: Partial<Record<Cue['event'], string>> = {
  crumple: 'Crumple',
  rim: 'Ring shock',
  burst: 'Break',
  shatter: 'Guard break',
  dusk: 'Nightfall',
}
/** One piece of the highlights, and the tick it's all about. */
export type Take = { from: number; to: number; peak: number; side: Side; beat: Beat; name: string }

const GAP = 300
/** A tape in the machine. */
export class Playback {
  readonly tape: Tape
  fight: Fight
  /** Ticks played so far. */
  at = 0
  readonly length: number
  marks: Mark[] = []
  /** Both fighters' health, every so many ticks. */
  readonly pulse: [number, number][] = []
  static readonly beat = 10
  /** False when these buttons no longer lead to the result on the label. */
  readonly true: boolean
  private one: number[]
  private two: number[]
  private stills: { at: number; fight: Fight }[] = []
  constructor(tape: Tape) {
    this.tape = tape
    this.one = unpack(tape.keys[0]) ?? []
    this.two = unpack(tape.keys[1]) ?? []
    this.length = this.one.length
    this.fight = new Fight(tape.options)
    // Watch it once with eyes closed: for the moments, for somewhere to jump
    // back to, and to be sure it still ends the way it did.
    const best = [0, 0]
    const g = this.fight
    this.stills.push({ at: 0, fight: copy(g) })
    for (const c of g.cues.splice(0)) this.note(c, 0, best)
    for (let due = GAP; this.step();) {
      if (this.at % Playback.beat === 1)
        this.pulse.push([g.players[0].health / HP, g.players[1].health / HP])
      for (const c of g.cues.splice(0)) this.note(c, this.at - 1, best)
      if (this.at < due || !g.settled) continue
      this.stills.push({ at: this.at, fight: copy(g) })
      due += GAP
    }
    const { end } = tape,
      found = ending(this.fight)
    this.true =
      this.fight.phase === 'result' &&
      this.at === end.ticks &&
      found.result === end.result &&
      [0, 1].every((i) => found.wins[i] === end.wins[i] && found.health[i] === end.health[i])
    this.marks = this.thin(this.marks)
    this.seek(0)
  }
  private note(c: Cue, at: number, best: number[]) {
    const g = this.fight,
      { side } = c
    const add = (beat: Beat, name: string, more = 0) =>
      this.marks.push({ at, side, beat, worth: worth[beat] + more, name })
    const turn = turns[c.event]
    if (c.event === 'bell') {
      add('round', 'Round ' + g.round)
      best.fill(0)
    } else if (c.event === 'ko')
      add('ko', g.matchOver ? 'Wins the match' : 'Wins round ' + g.round, g.matchOver ? 30 : 0)
    else if (c.event === 'ultimate') add('ultimate', roster[g.players[side].id].ultimate)
    else if (turn) add('turn', turn)
    else if (c.event === 'hit' && !g.sequence) {
      const { hits } = g.players[side]
      if (c.move && isAttack(c.move) && moves[c.move].special) add('art', moves[c.move].name)
      else if (c.counter && (c.amount ?? 0) >= 80) add('counter', 'Counter', Math.min(12, c.amount! / 12))
      // A string is marked where it ended, so each longer one replaces the last.
      if (hits >= 4) {
        if (hits > best[side] && best[side]) {
          const shorter = this.marks.filter((m) => m.beat === 'combo' && m.side === side).at(-1)
          this.marks.splice(this.marks.indexOf(shorter!), 1)
        }
        add('combo', hits + ' hits', 4 * (hits - 4))
      }
      best[side] = hits >= 4 ? hits : 0
    }
  }
  // Two marks on top of each other are one moment. The better one names it, and
  // a long match only keeps the better ones.
  private thin(all: Mark[]) {
    const kept: Mark[] = []
    for (const m of [...all].sort((a, b) => b.worth - a.worth))
      if (m.beat !== 'round' && kept.filter((k) => k.worth).length >= 14) continue
      else if (
        kept.every((k) => Math.abs(k.at - m.at) > 40 || (m.beat === 'round') !== (k.beat === 'round'))
      )
        kept.push(m)
    return kept.sort((a, b) => a.at - b.at)
  }
  get over() {
    return this.at >= this.length || this.fight.phase === 'result'
  }
  /** One tick. What happened in it is left in the fight's cues. */
  step() {
    if (this.over) return false
    const a = this.one[this.at],
      b = this.two[this.at] ?? 0
    this.at++
    if (this.tape.billing.kind === 'online') netStep(this.fight, a, b)
    else {
      if (a & SKIP) this.fight.skipIntro()
      this.fight.step(decode(a), decode(b))
    }
    return true
  }
  seek(at: number) {
    const to = Math.max(0, Math.min(this.length, Math.round(at)))
    const still = this.stills.filter((s) => s.at <= to).at(-1)!
    // Running on from here is quicker than starting over, when here is nearer.
    if (this.at > to || this.at < still.at) {
      this.fight = copy(still.fight)
      this.at = still.at
      // The opening bell is the only thing anyone is still waiting to hear.
      if (this.at) this.fight.cues.length = 0
    }
    while (this.at < to && this.step()) this.fight.cues.length = 0
  }
  /** The best of it, in the order it happened. */
  highlights(most = 7): Take[] {
    const best = this.marks
      .filter((m) => m.worth)
      .sort((a, b) => b.worth - a.worth)
      .slice(0, most)
      .sort((a, b) => a.at - b.at)
    const takes: Take[] = []
    for (const { at, side, beat, name } of best) {
      const [before, after] = around[beat]
      const last = takes.at(-1)
      const take = {
        from: Math.max(0, at - before),
        to: Math.min(this.length, at + after),
        peak: at,
        side,
        beat,
        name,
      }
      // Too close to cut between. Run on through both, and slow down for the
      // one that matters more.
      if (last && take.from < last.to + 50) {
        last.to = Math.max(last.to, take.to)
        if (worth[beat] >= worth[last.beat]) Object.assign(last, { peak: at, side, beat, name })
      } else takes.push(take)
    }
    // Stay for the winner.
    const last = takes.at(-1)
    if (last?.beat === 'ko' && last.to > this.length - 120) last.to = this.length
    return takes
  }
}

const whole = (n: unknown, low: number, high: number): n is number =>
  Number.isInteger(n) && (n as number) >= low && (n as number) <= high
const fighter = (id: unknown): id is Identity => isIdentity(id) || id === star
// Storage is only storage. Take what can be recognised and leave the rest.
export function readTape(x: any): Tape | null {
  const o = x?.options,
    e = x?.end
  if (
    !o ||
    !e ||
    !fighter(o.hero) ||
    !fighter(o.rival) ||
    !['versus', 'duel'].includes(o.mode) ||
    !levels.includes(o.difficulty) ||
    (o.edge !== undefined && !(o.edge > -1 && o.edge < 1)) ||
    !whole(o.seed, 0, 2 ** 32 - 1) ||
    (o.rounds !== undefined && !whole(o.rounds, 1, 2)) ||
    (o.health !== undefined && !whole(o.health, 1, HP)) ||
    (o.meter !== undefined && !(o.meter >= 0 && o.meter <= 100)) ||
    (o.style !== undefined && !['hunter', 'sentinel', 'trickster'].includes(o.style)) ||
    !Object.hasOwn(arenas, x.arena) ||
    !['versus', 'duel', 'arcade', 'survival', 'online'].includes(x.billing?.kind) ||
    (x.billing.stage !== undefined && !whole(x.billing.stage, 0, 1e6)) ||
    !whole(x.seat, 0, 1) ||
    !Number.isFinite(x.when) ||
    !whole(e.ticks, 1, LONGEST) ||
    !whole(e.result, 0, 1) ||
    !Array.isArray(e.wins) ||
    !Array.isArray(e.health) ||
    !Array.isArray(x.keys) ||
    !x.keys.every((k: unknown) => typeof k === 'string')
  )
    return null
  const { hero, rival, mode, difficulty, edge, seed, rounds, health, meter, style } = o
  return {
    options: {
      hero,
      rival,
      mode,
      difficulty,
      ...(edge && { edge }),
      seed,
      entrance: o.entrance === true,
      ...(rounds && { rounds }),
      ...(health !== undefined && { health }),
      ...(meter !== undefined && { meter }),
      ...(style && { style }),
    },
    arena: x.arena,
    looks: [cleanLook(x.looks?.[0]), cleanLook(x.looks?.[1])],
    billing: {
      kind: x.billing.kind,
      ...(x.billing.stage !== undefined && { stage: x.billing.stage }),
    },
    near: Number.isFinite(x.near) ? Math.max(0, Math.min(1, x.near)) : 0,
    seat: x.seat,
    when: x.when,
    ...(x.kept === true && { kept: true }),
    end: {
      ticks: e.ticks,
      result: e.result,
      wins: [e.wins[0], e.wins[1]],
      health: [e.health[0], e.health[1]],
    },
    keys: [x.keys[0] ?? '', x.keys[1] ?? ''],
  }
}
export const shelfKey = 'vesper.replays.1'
/**
 * The last few matches, newest first. A new one pushes the oldest off the end,
 * unless it's one that somebody has asked to keep.
 */
export class Shelf {
  tapes: Tape[] = []
  static room = 12
  static keeps = 24
  constructor() {
    try {
      const kept = JSON.parse(localStorage.getItem(shelfKey) ?? '[]')
      if (Array.isArray(kept)) this.tapes = this.fit(kept.map(readTape).filter((t) => t !== null))
    } catch {
      /* They last as long as the page, then. */
    }
  }
  private fit(tapes: Tape[]) {
    let loose = 0,
      held = 0
    return tapes.filter((t) => (t.kept && held++ < Shelf.keeps) || loose++ < Shelf.room)
  }
  add(tape: Tape) {
    this.tapes = this.fit([tape, ...this.tapes])
    this.save()
  }
  /** Hold on to one, or let it go when its time comes. False when there's no room. */
  keep(tape: Tape, on = !tape.kept) {
    if (on && this.tapes.filter((t) => t.kept).length >= Shelf.keeps) return false
    if (on) tape.kept = true
    else delete tape.kept
    this.save()
    return true
  }
  remove(tape: Tape) {
    this.tapes = this.tapes.filter((t) => t !== tape)
    this.save()
  }
  private save() {
    // A browser short of room keeps the newest it can, after the ones asked for.
    const held = this.tapes.filter((t) => t.kept),
      loose = this.tapes.filter((t) => !t.kept)
    for (let n = loose.length; n >= 0; n--)
      try {
        const some = new Set([...held, ...loose.slice(0, n)])
        localStorage.setItem(shelfKey, JSON.stringify(this.tapes.filter((t) => some.has(t))))
        return
      } catch {
        /* Fewer, then. */
      }
  }
}
