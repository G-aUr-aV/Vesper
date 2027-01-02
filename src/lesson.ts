import { HALF, idle } from './sim/fight.ts'
import type { Cue, Fight, Input } from './sim/fight.ts'
import { moves, roster, yields, answer } from './sim/moves.ts'
import type { Button, Identity } from './sim/moves.ts'

// A playable first fight. Nine short steps with a partner who sets up each
// situation with ordinary controls, so whatever works here works in a match.
// Words in square brackets are commands. The screen swaps in the real key.
export type Skill = 'guard' | 'low' | 'answer' | 'throw' | 'surge' | 'break' | 'art' | 'ultimate' | 'vary'
export type StepId = 'walk' | 'string' | Exclude<Skill, 'ultimate' | 'vary'>
export type Step = {
  id: StepId
  title: string
  goal: number
  text: (hero: Identity, rival: Identity) => string
}
const name = (id: Identity) => roster[id].name
const string = (id: Identity) => roster[id].routes[0][1]
export const steps: Step[] = [
  { id: 'walk', title: 'Close in', goal: 1, text: (_, r) => `Hold [>] and walk up to ${name(r)}.` },
  {
    id: 'string',
    title: 'Throw a combo',
    goal: 2,
    text: (h) => `Tap ${Array.from(string(h), (b) => `[${b}]`).join(' ')}, one after another.`,
  },
  {
    id: 'guard',
    title: 'Hold your guard',
    goal: 3,
    text: (_, r) => `Hold [G] before ${name(r)} swings. It stops high and middle blows.`,
  },
  { id: 'low', title: 'Guard low', goal: 2, text: () => 'Now she goes for your legs. Hold [v] and [G].' },
  {
    id: 'answer',
    title: 'Hit back',
    goal: 1,
    text: (_, r) => `Guard ${name(r)}’s heavy blow. As it lands, let go of [G] and tap [A].`,
  },
  {
    id: 'throw',
    title: 'Throw her',
    goal: 1,
    text: (_, r) => `${name(r)} won’t drop her guard. Step in, hold [G] and tap [A].`,
  },
  {
    id: 'surge',
    title: 'Surge',
    goal: 1,
    text: () => 'Land [D]. Tap [!] as it connects, then [A]. It costs half a bar.',
  },
  {
    id: 'break',
    title: 'Break free',
    goal: 1,
    text: () => 'Take a hit, then hold [G] and tap [!] to blast her off. Half a bar again.',
  },
  {
    id: 'art',
    title: 'Your ultimate',
    goal: 1,
    text: (h) => `Your bar is full. Get close, hold [G] and press [X] for ${roster[h].ultimate}.`,
  },
]
// What the coach says when a step goes wrong. Short, and only about the slip.
const slips = {
  late: 'Too late. Hold [G] early and keep it held.',
  stand: 'Let go of [v]. Stand tall to stop these.',
  low: 'That one was low. Hold [v] as well.',
  both: 'Hold both, [v] and [G].',
  first: 'Guard it first. Hold [G] until it lands.',
  sooner: 'Sooner. Let go of [G] and tap [A] at once.',
  blocked: 'She blocked it. Hold [G] and tap [A] to throw.',
  far: 'Too far. Step closer first.',
  dash: 'Tap [!] the moment it lands.',
  follow: 'Good. Now keep hitting with [A].',
  open: 'Let go of [G] and take the first hit.',
  press: 'Press [G] and [!] while you are being hit.',
  string: 'Tap them in order, as each one lands.',
  guard: 'That was your signature. Hold [G] as you press [X] for the big one.',
}
const near = 0.97
export class Course {
  at = 0
  /** Times the current step has been done. */
  count = 0
  /** Ticks since the step began. */
  t = 0
  /** Ticks left of the short celebration after a step. */
  praise = 0
  done = false
  skipped = 0
  slip = ''
  slipAt = -1000
  /** How many keys of the shown string are in. */
  typed = 0
  moved = false
  hero: Identity
  rival: Identity
  private next = 0
  private from = -1
  private openedAt = -1000
  private missed = false
  private surged = -1000
  constructor(hero: Identity, rival: Identity) {
    this.hero = hero
    this.rival = rival
  }
  get step() {
    return steps[this.at]
  }
  get text() {
    return this.slip && this.t - this.slipAt < 210 ? this.slip : this.step.text(this.hero, this.rival)
  }
  get slipping() {
    return !!this.slip && this.t - this.slipAt < 210
  }
  /** Commands to light up on the touch pad right now. */
  ask(g: Fight): string[] {
    if (this.praise) return []
    const [p] = g.players
    switch (this.step.id) {
      case 'walk':
        return ['>']
      case 'string':
        return [string(this.hero)[this.typed] ?? string(this.hero)[0]]
      case 'guard':
        return ['G']
      case 'low':
        return ['v', 'G']
      case 'answer':
        return this.turn(g) ? ['A'] : ['G']
      case 'throw':
        return g.distance > 1 ? ['>'] : p.guarding ? ['A'] : ['G', 'A']
      case 'surge':
        return this.linking(g) ? ['!'] : g.beat - this.surged < 40 ? ['A'] : ['D']
      case 'break':
        return p.beaten ? ['G', '!'] : []
      case 'art':
        return g.distance > 1.15 ? ['>'] : ['G', 'X']
    }
  }
  /** A blow of the shown combo has landed and the next one is due. */
  private linked(g: Fight) {
    const p = g.players[0]
    return (
      this.step.id === 'string' &&
      this.typed > 0 &&
      this.typed < string(this.hero).length &&
      p.canChain &&
      !p.blocked
    )
  }
  /** Her heavy blow has just met the guard, and there is still time to answer. */
  private turn(g: Fight) {
    return this.missed && g.beat - this.openedAt < 16 && !this.praise
  }
  private linking(g: Fight) {
    const p = g.players[0]
    return p.canChain && !p.blocked && p.power >= HALF && p.chain.at(-1) === 'D'
  }
  /** The moment a step is about slows down. Everything else runs at full speed. */
  get pace() {
    return this.slow
  }
  private slow = 1
  private tempo(g: Fight) {
    if (this.praise) return 1
    const [p, q] = g.players
    const swinging = q.action in moves && q.tick < moves[q.action as keyof typeof moves].start
    switch (this.step.id) {
      case 'string':
        // The world all but stops with the next key lit, so there is time to
        // find it on a strange pad.
        return this.linked(g) && !p.buffer.length ? 0.055 : 1
      case 'guard':
        return swinging && !p.guarding && this.count < 2 ? 0.35 : 1
      case 'low':
        return swinging && !(p.guarding && p.guardLow) ? 0.3 : 1
      case 'answer':
        return this.turn(g) ? 0.16 : 1
      case 'surge':
        return this.linking(g) ? 0.06 : g.beat - this.surged < 26 ? 0.55 : 1
      case 'break':
        return p.beaten && p.reeling > 4 && p.power >= HALF ? 0.12 : 1
      default:
        return 1
    }
  }
  private trip(why: keyof typeof slips) {
    this.slip = slips[why]
    this.slipAt = this.t
  }
  private swing(g: Fight, pad: Input, key: Button, every: number) {
    const q = g.players[1]
    if (this.t < this.next || !q.ready || g.distance > near + 0.06) return false
    pad.buttons.push(key)
    this.next = this.t + every
    return true
  }
  /** The partner's side. She walks in and sets the situation up by herself. */
  partner(g: Fight): Input {
    const pad = idle()
    const [p, q] = g.players
    if (this.praise || p.action === 'down' || p.action === 'fall') return pad
    const id = this.step.id
    const approach = () => {
      if (q.action === 'ready' || q.action === 'step') pad.x = g.distance > near ? -1 : 0
    }
    if (id === 'guard') {
      approach()
      if (this.swing(g, pad, this.count % 2 ? 'B' : 'A', 92)) this.missed = false
    } else if (id === 'low') {
      approach()
      this.swing(g, pad, 'C', 96)
    } else if (id === 'answer') {
      // One slow, heavy blow at a time, with room to answer it.
      approach()
      if (!p.beaten) this.swing(g, pad, 'D', 104)
    } else if (id === 'throw') {
      pad.block = this.t > 24
    } else if (id === 'break') {
      const keys = string(this.rival)
      if (this.from < 0) {
        approach()
        // She waits for a player who is still holding a guard.
        if (this.t >= this.next && p.guarding) {
          if (this.t > this.next + 70) this.trip('open')
        } else if (this.swing(g, pad, keys[0] as Button, 150)) this.from = this.t
      } else {
        const n = (this.t - this.from) / 13
        if (Number.isInteger(n) && keys[n] && (p.beaten || q.canChain)) pad.buttons.push(keys[n] as Button)
        if (n > keys.length + 4) {
          this.from = -1
          this.next = this.t + 80
        }
      }
    }
    return pad
  }
  run(g: Fight, input: Input) {
    if (this.done) {
      g.step(input, idle())
      return
    }
    if (this.praise) {
      g.step(input, this.partner(g))
      // Nobody is congratulated in the middle of her own ultimate.
      if (!g.sequence && --this.praise === 0) this.advance(g)
      this.slow = 1
      return
    }
    if (this.t === 0) this.ready(g)
    // While the world holds its breath only the lit key counts, so a wrong one
    // can't throw the combo away.
    if (this.linked(g) && input.buttons.length) {
      const lit = string(this.hero)[this.typed]
      input = { ...input, buttons: input.buttons.filter((b) => b === lit) }
    }
    const first = g.cues.length
    g.step(input, this.partner(g))
    this.t++
    for (let i = first; i < g.cues.length; i++) this.judge(g, g.cues[i])
    this.watch(g)
    this.slow = this.tempo(g)
    if (this.count >= this.step.goal) {
      this.praise = this.step.id === 'art' ? 96 : 62
      this.slip = ''
      this.slow = 1
    }
  }
  // Start each step from a fair place. Only step one and a drift to the edge
  // move anybody.
  private ready(g: Fight) {
    const far = g.players.some((p) => Math.hypot(p.x, p.z) > 2.7)
    if (this.step.id === 'walk' || far) {
      g.start()
      this.moved = true
    }
    if (this.step.id === 'walk')
      for (const p of g.players) {
        p.x = -p.facing * 1.35
        p.snapshot()
      }
    this.next = { guard: 130, low: 130, answer: 130, break: 120 }[this.step.id as 'guard'] ?? 0
    this.from = -1
    this.typed = 0
    this.openedAt = this.surged = -1000
  }
  private judge(g: Fight, c: Cue) {
    const p = g.players[0]
    const id = this.step.id
    const key = c.move
    if (id === 'string') {
      const goal = string(this.hero)
      if (c.side || !c.chain) return
      if (c.event === 'hit' && goal.startsWith(c.chain)) {
        this.typed = c.chain.length
        if (c.chain === goal) this.count++
      } else if (c.event === 'strike' && !goal.startsWith(c.chain)) {
        // Whoever goes on after the last key has done nothing wrong.
        if (!c.chain.startsWith(goal)) this.trip('string')
        this.typed = 0
      }
      return
    }
    if (id === 'guard' || id === 'low') {
      if (c.side !== 1 || !key) return
      if (c.event === 'clash') this.count++
      if (c.event === 'hit') this.trip(id === 'guard' ? 'late' : p.guardHeld ? 'low' : 'both')
      return
    }
    if (id === 'answer') {
      if (c.event === 'clash' && c.side === 1 && key && yields(key)) {
        this.openedAt = g.beat
        this.missed = true
      } else if (c.event === 'hit' && c.side === 1) this.trip('first')
      else if ((c.event === 'hit' || c.event === 'grab') && c.side === 0 && g.beat - this.openedAt < 40) {
        this.count++
        this.missed = false
      }
      return
    }
    if (id === 'throw') {
      if (c.side) return
      if (c.event === 'hit' && c.chain === 'G+A') this.count++
      else if (c.event === 'clash') this.trip('blocked')
      else if (c.event === 'strike' && key === 'clinch' && g.distance > 1.12) this.trip('far')
      return
    }
    if (id === 'surge') {
      if (c.side) return
      if (c.event === 'surge') {
        this.surged = g.beat
        this.missed = false
        this.typed = 3
      } else if (c.event === 'hit') {
        if (g.beat - this.surged < 60 && p.hits > 1) this.count++
        else if (c.chain?.at(-1) === 'D') {
          this.missed = true
          this.typed = 1
        }
      }
      return
    }
    if (id === 'break') {
      if (c.side === 0 && c.event === 'burst') this.count++
      if (c.side === 1 && c.event === 'hit') this.missed = true
      return
    }
    if (id === 'art' && !c.side && key && moves[key].special) {
      if (c.event === 'ultimate') this.count++
      else if (c.event === 'strike' && g.distance > 1.9) this.trip('far')
      else if (c.event === 'hit' && !g.sequence && !p.armed) this.trip('guard')
    }
  }
  // Slips that only show once the moment has gone by.
  private watch(g: Fight) {
    const [p, q] = g.players
    const id = this.step.id
    if (id === 'walk') {
      if (g.distance < 1.12) this.count = 1
    } else if (id === 'guard') {
      // A crouched guard ducks a high blow, which looks like nothing happened.
      if (p.guarding && p.guardLow && q.active) this.trip('stand')
    } else if (id === 'answer' && this.missed && g.beat - this.openedAt > 40) {
      this.missed = false
      this.trip('sooner')
    } else if (id === 'surge') {
      if (this.missed && p.action === 'ready') {
        this.missed = false
        this.typed = 0
        this.trip('dash')
      } else if (this.typed === 3 && g.beat - this.surged > 62 && !this.count) {
        this.typed = 0
        this.trip('follow')
      }
    } else if (id === 'break' && this.missed && p.action === 'ready' && !this.count) {
      this.missed = false
      this.trip('press')
    } else if (id === 'string' && this.typed && g.beat - p.lastAt > 50) this.typed = 0
  }
  skip(g: Fight) {
    if (this.done || this.praise) return
    this.skipped++
    this.advance(g)
  }
  private advance(g: Fight) {
    this.praise = 0
    this.count = this.t = this.typed = 0
    this.slip = ''
    this.slipAt = -1000
    this.slow = 1
    this.missed = false
    if (this.at === steps.length - 1) {
      this.done = true
      return
    }
    this.at++
    for (const p of g.players) p.buffer.length = 0
  }
}

// In a real match the coach speaks up only when a fight shows something is
// missing, and goes quiet about it for good once it has been done twice.
export const learned = 2
const patience = 4
// Each tip fits one line and stays true while it shows, whatever she does next.
const advice: Record<Skill, string> = {
  guard: 'Hold [G] to block. It costs nothing.',
  low: 'To stop a low kick, hold [v] and [G].',
  answer: '“Your turn”? Let go of [G] and tap [A] at once.',
  throw: 'To throw a blocker, step in, hold [G] and tap [A].',
  vary: 'She has learned that string. Try another one.',
  surge: 'Tap [!] as a heavy blow lands, then keep hitting.',
  break: 'Caught in a combo? Hold [G] and tap [!].',
  ultimate: 'Full bar. Up close, hold [G] and press [X].',
  art: 'End a combo with [X]. It costs only half the bar.',
}
export const skills = Object.keys(advice) as Skill[]
type Tally = Record<Skill, number>
const zero = (): Tally => Object.fromEntries(skills.map((s) => [s, 0])) as Tally
export const coachKey = 'vesper.coach.1'
export class Coach {
  /** Times each thing has been done in a fight. */
  known = zero()
  /** Times each hint has been shown, ever. */
  shown = zero()
  private need = zero()
  private said = zero()
  private quiet = 0
  private full = 0
  private openedAt = -1000
  /** The blow or string she guards, and how many times running she has. */
  private stale = { chain: '', times: 0 }
  current: Skill | null = null
  until = 0
  constructor() {
    try {
      const s = JSON.parse(localStorage.getItem(coachKey) ?? '{}')
      for (const k of skills) {
        if (Number.isInteger(s.known?.[k])) this.known[k] = Math.max(0, Math.min(learned, s.known[k]))
        if (Number.isInteger(s.shown?.[k])) this.shown[k] = Math.max(0, Math.min(patience, s.shown[k]))
      }
    } catch {
      /* Without storage the coach simply starts over. */
    }
  }
  save() {
    try {
      localStorage.setItem(coachKey, JSON.stringify({ known: this.known, shown: this.shown }))
    } catch {}
  }
  start() {
    this.need = zero()
    this.said = zero()
    this.quiet = this.full = this.until = 0
    this.openedAt = -1000
    this.stale = { chain: '', times: 0 }
    this.current = null
  }
  get text() {
    return this.current ? advice[this.current] : ''
  }
  did(skill: Skill, times = 1) {
    this.need[skill] = 0
    if (this.current === skill) this.until = 0
    if (this.known[skill] >= learned) return
    this.known[skill] = Math.min(learned, this.known[skill] + times)
    this.save()
  }
  /** Watch one rendered frame of a solo match. */
  watch(g: Fight, cues: Cue[]) {
    const [p, q] = g.players
    for (const c of cues) {
      if (c.event === 'bell') this.need.guard = this.full = 0
      if (c.side === 0) {
        if (c.event === 'grab') this.did('throw')
        else if (c.event === 'surge') this.did('surge')
        else if (c.event === 'burst') this.did('break')
        else if (c.event === 'ultimate') this.did('ultimate')
        else if (c.event === 'strike' && c.move && moves[c.move].special && !g.sequence && !p.armed)
          this.did('art')
        else if (c.event === 'wrongGuard' && c.move && moves[c.move].level === 'low') this.need.low++
        else if (c.event === 'clash') {
          this.need.throw++
          // A string guarded to its end counts once, at its second blow.
          if (c.chain?.length === 2) {
            const same = c.chain === this.stale.chain
            this.stale = { chain: c.chain, times: same ? this.stale.times + 1 : 1 }
            this.need.vary = this.stale.times
          }
        } else if (c.event === 'opening') this.openedAt = g.beat
        else if (c.event === 'hit') {
          this.need.throw = 0
          if (g.beat - this.openedAt < 40) this.did('answer')
          if (this.stale.times > 2 && c.chain?.length === 2) {
            // Something new has got through, or the old one has again.
            if (c.chain !== this.stale.chain) this.did('vary')
            this.stale.times = this.need.vary = 0
          }
          if (
            c.move &&
            moves[c.move].power >= 96 &&
            !moves[c.move].special &&
            p.power >= HALF &&
            !c.chain?.startsWith('G')
          )
            this.need.surge++
        }
      } else if (c.event === 'clash' && c.move) {
        this.did('guard')
        if (moves[c.move].level === 'low') this.did('low')
        if (yields(c.move)) {
          this.openedAt = g.beat
          if (answer(c.move) === 'A') this.need.answer++
        }
      } else if (c.event === 'hit') {
        this.need.guard++
        // Whoever is hitting back is no longer hiding behind her guard.
        this.need.throw = 0
        if (this.current === 'throw') this.until = Math.min(this.until, g.beat + 30)
        if (q.hits >= 3 && p.power >= HALF && !g.sequence) this.need.break++
      }
    }
    if (g.phase !== 'fight' || g.sequence) return
    this.full = p.power >= 100 ? this.full + 1 : 0
    if (this.full > 300) {
      this.need[this.known.ultimate >= learned ? 'art' : 'ultimate'] = 1
      this.full = 0
    }
    if (this.current && g.beat >= this.until) {
      this.current = null
      this.quiet = g.beat + 420
    }
    if (this.current || g.beat < this.quiet || g.beat < 150) return
    const enough: Tally = {
      guard: 7,
      low: 2,
      answer: 3,
      throw: 5,
      vary: 3,
      surge: 3,
      break: 1,
      art: 1,
      ultimate: 1,
    }
    const pick = skills.find(
      (s) =>
        this.need[s] >= enough[s] &&
        this.known[s] < learned &&
        this.shown[s] < patience &&
        this.said[s] < 2,
    )
    if (!pick) return
    this.need[pick] = 0
    this.said[pick]++
    this.shown[pick]++
    this.current = pick
    this.until = g.beat + 210
    this.save()
  }
}
