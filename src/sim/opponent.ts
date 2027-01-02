import { levels } from './levels.ts'
import { directional, EMPTY, isAttack, intercept, launches, moves, roster } from './moves.ts'
import type { Button, Identity, Strike } from './moves.ts'
import type { Fight, Input, Difficulty, Side } from './fight.ts'

// Delay is how long a pose has to show before it can be answered. It never
// drops below what a good pair of human eyes manages, so the best corner wins
// by guessing well and not by seeing first. Wary is how readily she guards when
// it isn't her turn, and memory how surely a string she has met twice is met a
// third time. Once she has done that much damage without an answer she takes a
// breather. Cut is how often she jabs between two blows of a string that she has
// guarded.
const style = {
  rookie: {
    delay: 20,
    think: 30,
    aggression: 0.38,
    defend: 0.24,
    spacing: 0.82,
    combo: 0.16,
    nerve: 0,
    wary: 0.2,
    memory: 0.25,
    lead: 230,
    breather: 92,
    cut: 0,
  },
  rival: {
    delay: 21,
    think: 28,
    aggression: 0.34,
    defend: 0.26,
    spacing: 0.9,
    combo: 0.16,
    nerve: 0.05,
    wary: 0.3,
    memory: 0.7,
    lead: 110,
    breather: 120,
    cut: 0.2,
  },
  veteran: {
    delay: 19,
    think: 24,
    aggression: 0.42,
    defend: 0.32,
    spacing: 0.93,
    combo: 0.24,
    nerve: 0.12,
    wary: 0.42,
    memory: 0.95,
    lead: 140,
    breather: 64,
    cut: 0.7,
  },
  ace: {
    delay: 13,
    think: 13,
    aggression: 0.58,
    defend: 0.6,
    spacing: 1,
    combo: 0.49,
    nerve: 0.5,
    wary: 0.7,
    memory: 1,
    lead: Infinity,
    breather: 0,
    cut: 0.32,
  },
}
// What an edge leans an Ace towards. Nobody plays at this level outright: only
// the last stops of the hardest climb go part of the way. Its eyes are no
// quicker than an Ace's. It guards, answers and strings blows together better.
const summit: typeof style.ace = {
  ...style.ace,
  think: 9,
  aggression: 0.72,
  defend: 0.82,
  combo: 0.86,
  nerve: 0.8,
  wary: 0.86,
  cut: 0.5,
}
// Some schools take longer to learn than others. Whoever picks one of those
// gets a little more room between attacks, and a strong start gets a little
// less. It never changes what the computer sees or remembers, and an Ace
// makes no allowances.
const allowance: Record<Identity, number> = {
  kaia: 0.3,
  elara: 0.3,
  rumi: 0.36,
  zuri: 0.5,
  veyra: 0.3,
  tara: 0.5,
  vesper: 0,
}
// Nobody swings the moment the bell goes.
const MEASURE = 46
// How well anybody past Rookie deals with somebody who only hides.
const SAVVY = 0.9
// How each school likes to spend a neutral moment. Gap is the distance it
// wants to fight at. Rush is how readily it dashes in behind a strike.
// Bait is how often it gives ground to draw a miss. Flow scales how freely
// it strings blows together, from the easiest level to the hardest, so a boxer
// boxes even for a beginner. Late is how many ticks slower an Ace of that school
// reads her rival. Lead scales how far ahead she gets before she eases off.
type PerLevel = readonly [number, number, number, number]
const manner: Record<
  Identity,
  {
    gap: number
    rush: number
    bait: number
    grab: number
    flow: PerLevel
    zeal: PerLevel
    lead: PerLevel
    late?: number
  }
> = {
  kaia: {
    gap: 1.1,
    rush: 0.3,
    bait: 0.1,
    grab: 0.1,
    flow: [1.3, 1.25, 1.1, 1.2],
    zeal: [1.2, 1, 0.9, 1],
    lead: [1, 2.3, 1.5, 1],
  },
  elara: {
    gap: 1.24,
    rush: 0.44,
    bait: 0.24,
    grab: 0.06,
    flow: [1.3, 1.5, 1.8, 1.3],
    zeal: [1.2, 1.15, 1.08, 1],
    lead: [1, 1.8, 2.6, 1],
  },
  rumi: {
    gap: 0.98,
    rush: 0.76,
    bait: 0.08,
    grab: 0.08,
    flow: [1.5, 1, 1.3, 1.1],
    zeal: [0.95, 0.9, 0.7, 0.8],
    lead: [1, 0.8, 0.7, 1],
  },
  zuri: {
    gap: 1.26,
    rush: 0.18,
    bait: 0.47,
    grab: 0.07,
    flow: [0.3, 0.7, 2, 1.8],
    zeal: [0.75, 1, 1, 0.95],
    lead: [1, 0.7, 0.7, 1],
  },
  veyra: {
    gap: 0.95,
    rush: 0.17,
    bait: 0.18,
    grab: 0.1,
    flow: [0.6, 0.3, 0.15, 0.25],
    zeal: [1, 0.64, 0.52, 0.8],
    lead: [1, 0.6, 0.62, 1],
    late: 4,
  },
  tara: {
    gap: 1.0,
    rush: 0.22,
    bait: 0.04,
    grab: 0.22,
    flow: [1.3, 2.1, 2.2, 2.1],
    zeal: [1.1, 1.4, 1.45, 1.1],
    lead: [1, 3.4, 2.8, 1],
  },
  vesper: {
    gap: 1.28,
    rush: 0.35,
    bait: 0.6,
    grab: 0.12,
    flow: [1.1, 1.3, 1.3, 1.4],
    zeal: [1.1, 1.15, 1.15, 1.1],
    lead: [1, 1, 1, 1],
  },
}
type Intention = 'in' | 'out' | 'hold' | 'low' | 'left' | 'right' | 'wait'
export type Style = 'hunter' | 'sentinel' | 'trickster'
export class Corner {
  policy: typeof style.rival
  personality?: Style
  intent: Intention = 'in'
  until = 0
  pressure = 0
  string = ''
  // What to throw out of a dash that is already under way.
  follow = ''
  weighed = -1
  seen = -1
  answerAt = 0
  // With a full bar she may have been waiting for exactly this.
  ambushAt = 0
  reaction: Intention = 'wait'
  history: Strike[] = []
  expect: Strike | null = null
  highFollow?: Strike
  breakAt = 0
  counterUntil = 0
  // The string she is watching, the last few she has seen whole, and the one
  // she has recognised and means to sit through.
  line = ''
  lines: string[] = []
  // The same, with the blows that never became a string.
  turns: string[] = []
  script = ''
  // Whether the other one closed her last string on a full bar with it.
  signed = false
  // Whether she is waiting for it this time.
  wise = false
  // How often the other one goes low, learned over the match.
  lows = 0.2
  // How often the other one stands when she guards, from 0 to 1. Somebody who
  // never changes height gets low kicks and throws until she does.
  tall = 0.5
  judged = -1
  // How little she is given to breathe, and how seldom the other one guards,
  // from 0 to 1. A rival meets somebody who only ever attacks with a guard and
  // an answer instead of a trade.
  heat = 0
  lastOpen = -1000
  bold = 0.6
  // How often the other one steps off the line before swinging, from 0 to 1.
  // Somebody who always does meets a guard first, and then a wide kick.
  dodges = 0
  stepped = -1000
  wideAt = 0
  // How often the other one has a guard up when she hits back after a string,
  // from 0 to 1. Hitting a guard gains nothing, so she throws it or goes under.
  shut = 0
  answering = false
  // Her own strikes that keep being guarded and answered, from 0 to 1. She
  // throws those less and less.
  sore: Partial<Record<Strike, number>> = {}
  swung: Strike | null = null
  swungAt = 0
  stopped = false
  hurt = 0
  // Whether she means to jab before the next blow of the string on her guard.
  cut = false
  // How often the other one goes on with a string that is being guarded, from
  // 0 to 1, and the last of those blows.
  press = 0.4
  met = -1
  // The blow she expects, when she means to have a guard up for it.
  hunch: Strike | null = null
  hunchAt = 0
  // When a blow last got through on either side.
  landed = 0
  tally = 0
  // The jump she last saw, when she'll have a guard up for it, and how often
  // the other one comes that way, from 0 to 1.
  leapt = -1
  leapAt = 0
  leaps = 0
  // When a change of height inside a string will have been seen, and where to.
  shift = 0
  shiftLow = false
  openAt = -1
  missed = false
  // What she had scored when she was last hit. One who is running away with it
  // lets go.
  mark = 0
  truce = 0
  gift = false
  // How long the other one has been giving ground with the longer bar, and
  // which way she has been drifting.
  fled = 0
  driftX = 0
  driftZ = 0
  lastX = 0
  lastZ = 0
  level: Difficulty
  // Edge leans this corner part of the way towards the next level up, or with
  // a minus sign towards the one below.
  constructor(d: Difficulty, personality?: Style, edge = 0, foe?: Identity) {
    this.level = d
    const from = style[d],
      near = levels[levels.indexOf(d) + (edge < 0 ? -1 : 1)],
      to = near ? style[near] : edge < 0 ? from : summit,
      lean = Math.abs(edge)
    this.policy = edge
      ? (Object.fromEntries(
          Object.entries(from).map(([k, v]) => {
            const next = to[k as keyof typeof to]
            return [k, Number.isFinite(next) ? v + (next - v) * lean : v]
          }),
        ) as typeof from)
      : from
    const ease = foe && d !== 'ace' ? allowance[foe] : 0
    if (ease) {
      const { lead, breather, aggression, defend } = this.policy
      this.policy = {
        ...this.policy,
        lead: lead * (1 - ease),
        breather: breather * (1 + ease),
        aggression: aggression * (1 - ease * 0.4),
        defend: defend * (1 - ease * 0.4),
      }
    }
    this.personality = personality
  }
  reset() {
    this.intent = 'in'
    this.until = this.pressure = this.answerAt = this.ambushAt = this.counterUntil = this.breakAt = 0
    this.string = this.follow = this.line = this.script = ''
    this.shift = this.truce = this.mark = this.leapAt = this.landed = this.tally = this.hurt = 0
    this.fled = this.driftX = this.driftZ = 0
    this.swung = this.hunch = null
    this.met = -1
    this.cut = false
    this.stepped = -1000
    this.wideAt = 0
    this.answering = false
    this.openAt = -1
    this.seen = this.weighed = -1
    this.reaction = 'wait'
    // Keep observations between rounds of the same match.
  }
  observe(move: Strike, sure = true) {
    this.history.push(move)
    if (this.history.length > 7) this.history.shift()
    const repeats = this.history.filter((s) => s === move).length
    // A rookie never catches on. One favorite button has to work somewhere.
    if (this.level === 'rookie') return
    const streak = this.history.length >= 3 && this.history.slice(-3).every((s) => s === move)
    const familiar = repeats >= (this.level === 'ace' ? 3 : 4)
    // Two blows that take turns are as easy to read as one that keeps coming.
    const after = this.history.filter((_, i) => this.history[i - 1] === move).slice(-2)
    const next = after.length > 1 && after[0] === after[1] ? after[0] : null
    this.expect = !sure ? null : (next ?? (streak || familiar ? move : null))
  }
  // Two of the last three strings alike, and the next one is expected. So is
  // the next one of a few strings that keep coming round in the same order. One
  // that was cut short still counts as the string it set out to be, even if only
  // its first blow was ever seen. Single blows alone prove nothing.
  get habit() {
    const both = (x?: string, y?: string) =>
      x && y ? (x.startsWith(y) ? x : y.startsWith(x) ? y : '') : ''
    for (const list of [this.lines, this.turns])
      for (let turn = 2; turn <= (this.level === 'ace' ? 6 : 4); turn++) {
        const last = both(list.at(-1), list.at(-1 - turn)),
          former = both(list.at(-2), list.at(-2 - turn))
        if (last && former && last.length + former.length > 3)
          return both(list.at(-turn), list.at(-2 * turn)) || list.at(-turn)!
      }
    // A Veteran also remembers what came next the last two times she saw this one.
    // An Ace has no need to: she is quicker than that.
    if (this.level === 'veteran') {
      const next = this.turns.slice(1).filter((_, i) => both(this.turns[i], this.turns.at(-1)))
      const same = both(next.at(-1), next.at(-2))
      if (same) return same
    }
    const [a, b, c] = this.lines.slice(-3)
    return both(c, b) || both(c, a) || both(b, a)
  }
  private finishLine(full: boolean) {
    // A signature thrown by itself is no string, and must not blur the ones around it.
    if (this.line && this.line !== 'X') {
      this.turns.push(this.line.replace(/X$/, ''))
      if (this.turns.length > 13) this.turns.shift()
    }
    if (this.line.length > 1) {
      // The signature only comes when the bar is full. The string is the same.
      if (this.line.endsWith('X')) this.signed = true
      else if (full) this.signed = false
      this.lines.push(this.line.replace(/X$/, ''))
      if (this.lines.length > 6) this.lines.shift()
      this.wise = false
    }
    this.line = ''
  }
  // The plan is written for the right-hand seat. Mirror it for the left.
  think(game: Fight, side: Side = 1): Input {
    const io = this.decide(game, side)
    if (!side) io.x = -io.x
    return io
  }
  private decide(game: Fight, side: Side): Input {
    const io: Input = { x: 0, z: 0, block: false, dash: false, buttons: [] }
    const self = game.players[side],
      opponent = game.players[side ? 0 : 1]
    const p = this.policy,
      t = game.beat,
      d = game.distance
    const ace = this.level === 'ace',
      rookie = this.level === 'rookie'
    const school = roster[self.id]
    const habit = manner[self.id]
    const rung = levels.indexOf(this.level)
    const combo = p.combo * habit.flow[rung]
    const zeal = p.aggression * habit.zeal[rung]
    const delay = p.delay + (ace ? (habit.late ?? 0) : 0)
    this.bold += ((opponent.guarding || opponent.action === 'block' ? 0 : 1) - this.bold) / 400
    const storm = !rookie ? Math.min(1, Math.max(0, this.bold - 0.55) * 3) * this.heat : 0
    const defend = p.defend + storm * 0.4
    const plan = this.personality ?? school.tactic
    const rush = plan === 'hunter',
      trap = plan === 'sentinel',
      tricky = plan === 'trickster' && !rookie
    const rim = Math.hypot(self.x, self.z)
    // Cornered means the ring light is behind, not merely nearby.
    const cornered = rim > 2.8 && Math.hypot(opponent.x, opponent.z) < rim - 0.35
    const pinned = Math.hypot(opponent.x, opponent.z) > 2.9 && !cornered
    const r = () => game.random()
    const pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)]
    const set = (intent: Intention, ticks: number) => {
      this.intent = intent
      this.until = t + Math.floor(ticks)
    }
    // Apply the same variety rule to punishes, pressure and neutral play.
    // Count moves, not buttons (forward + B is a different attack).
    const shy = (move: Strike) => !rookie && r() < (this.sore[move] ?? 0) * (0.35 + p.wary)
    const vary = (move: Strike) =>
      (move === self.opener && (move === self.previousOpener || r() < 0.72)) || shy(move)
    // A third identical opener is a gift. Swap it for something else.
    const fresh = (chain: string, dashing = false) => {
      const open = (b: Button) => (dashing && b === 'D' ? school.rush : school.moves[b])
      const stale = (b: Button) => open(b) === self.opener && self.opener === self.previousOpener
      return stale(chain[0] as Button) ? (chain[0] === 'D' ? 'B' : 'D') : chain
    }
    // Know the length of your own arms before you swing them.
    const reaches = (move: Strike) => d <= moves[move].range + moves[move].travel * 0.85
    const send = (chain: string, lean: -1 | 0 | 1 = 0, guard = false) => {
      const button = chain[0] as Button
      if (!(guard && button === 'B')) {
        const move =
          guard && button === 'A' ? 'clinch' : (directional(self.id, button, lean) ?? school.moves[button])
        if (vary(move)) {
          const choices = (['A', 'B', 'C', 'D'] as const).filter((key) => {
            const alt = moves[school.moves[key]]
            return school.moves[key] !== move && d <= alt.range + alt.travel && !shy(school.moves[key])
          })
          if (!choices.length) {
            set('in', 6)
            io.x = -p.spacing
            return io
          }
          lean = 0
          guard = false
          chain = pick(choices)
        }
      }
      this.string = chain.slice(1)
      this.follow = ''
      io.buttons.push(chain[0] as Button)
      io.x = -lean
      io.block = guard
      this.pressure = t + p.think * 1.8 + 20
      this.counterUntil = 0
      set('wait', p.think)
      return io
    }
    // The longest way on from a low kick that got under her guard.
    const breach = () => {
      const on = Object.keys(school.chain).filter((s) => s[0] === 'C' && !s.includes('X'))
      const best = Math.max(...on.map((s) => s.length))
      return pick(on.filter((s) => s.length >= Math.min(3, best)))
    }
    if (game.sequence) {
      if (game.sequence.kind === 'throw' && self.action === 'caught' && !this.breakAt)
        // The grip gives for a quarter of a second. Everybody can learn to beat that.
        this.breakAt = r() < p.defend * 0.79 ? t + 10 + Math.floor(r() * 6) : -1
      if (this.breakAt === t) io.buttons.push('A')
      return io
    }
    this.breakAt = 0
    // Guess a height from what this rival has liked so far.
    const guess = (): Intention => (r() < this.lows ? 'low' : 'hold')
    if (self.beaten) this.mark = game.scored[side]
    const hurt = game.scored[side ? 0 : 1]
    if (isAttack(self.action)) {
      this.swung = self.action
      this.swungAt = t
      this.stopped = self.blocked
    } else if (this.swung && (hurt > this.hurt || t - this.swungAt > 24)) {
      const was = this.sore[this.swung] ?? 0
      this.sore[this.swung] = hurt > this.hurt && this.stopped ? was + (1 - was) * 0.4 : was * 0.8
      this.swung = null
    }
    this.hurt = hurt
    const total = game.scored[0] + game.scored[1]
    if (total !== this.tally) {
      this.tally = total
      this.landed = t
    }
    // Somebody who hits once and then runs out the clock gets run down.
    const away =
      self.health < opponent.health &&
      ((opponent.action === 'ready' && opponent.forward < -0.6) ||
        (opponent.action === 'step' && opponent.dashX < -0.2))
    this.fled = Math.max(0, Math.min(150, this.fled + (away ? 1 : -0.4)))
    this.driftX += (opponent.x - this.lastX - this.driftX) * 0.12
    this.driftZ += (opponent.z - this.lastZ - this.driftZ) * 0.12
    this.lastX = opponent.x
    this.lastZ = opponent.z
    // Seen with the same eyes as everything else: once the step is under way.
    const sidestep = opponent.action === 'step' && Math.abs(opponent.dashZ) > 0.57
    if (sidestep) {
      if (t - this.stepped > 20 && !rookie && r() < defend + this.dodges * 0.5)
        this.wideAt = t + Math.ceil(delay * 0.6)
      this.stepped = t
    }
    const nearing = opponent.airForward > 0.6 || d < 1.35
    // See a jump once, whatever she is busy with, and have a guard up by the
    // time it lands. Somebody who comes that way all the time is expected.
    if (opponent.action === 'jump' && nearing && this.leapt !== opponent.leaptAt) {
      this.leapt = opponent.leaptAt
      this.leapAt =
        r() < defend + (rookie ? 0 : this.leaps * 0.6)
          ? t + Math.round(delay * (0.8 - (rookie ? 0 : 0.4 * this.leaps)))
          : 0
      this.leaps = Math.min(1, this.leaps + 0.22)
    }
    // Observe the public pose only. Never inspect the other player's inputs,
    // buffer, or chosen follow-up. A pattern can inform the *next* read.
    const before = this.line
    if (!opponent.chain) {
      this.finishLine(opponent.power === 100)
      // She let the string go once it was guarded.
      if (this.met >= 0) this.press -= this.press * 0.3
      this.met = -1
    }
    if (before && !this.line) this.wise = r() < p.memory
    if (isAttack(opponent.action) && this.seen !== opponent.count) {
      this.seen = opponent.count
      const move = moves[opponent.action]
      const low = move.level === 'low'
      if (this.met === opponent.count - 1 && opponent.chain.length > 1) this.press += (1 - this.press) * 0.3
      this.met = -1
      this.lows += ((low ? 0.85 : 0.08) - this.lows) * 0.12
      if (opponent.chain.length < 2) {
        this.finishLine(opponent.power === 100)
        const gap = t - this.lastOpen
        this.lastOpen = t
        this.heat += (Math.max(0, Math.min(1, (140 - gap) / 90)) - this.heat) * 0.2
        this.dodges += ((t - this.stepped < 16 ? 1 : 0) - this.dodges) * 0.2
      }
      this.line = opponent.chain
      // The same string for the third time. Sit through it, then answer.
      if (opponent.chain.length === 1)
        this.script = this.habit.startsWith(opponent.chain) && r() < p.memory ? this.habit : ''
      else if (!(this.script + 'X').startsWith(opponent.chain)) this.script = ''
      const known = this.script !== ''
      // Inside a string, the last blow already says when the next one is due.
      if (self.action === 'block' || self.action === 'guard') {
        // An Ace has the quickest eyes as it is, so hers get no head start.
        this.shift = t + (known ? 2 : Math.ceil(delay * (ace ? 1 : 0.6)) + Math.floor(r() * 4))
        this.shiftLow = known || r() < defend + 0.12 ? low || opponent.action === 'clinch' : self.guardLow
        // Whoever lets go in the middle of a string walks into the rest of it.
        if (known || r() < defend + 0.3) set(self.guardLow ? 'low' : 'hold', move.start + move.active + 2)
      }
      // Some signatures go through any guard. There is time to step off the line.
      const breaker =
        !!move.special &&
        !rookie &&
        (opponent.action === 'sunder' || self.guardAtRisk) &&
        (known || r() < defend + 0.15)
      if (breaker) this.until = t
      const near = d < move.range + move.travel + 0.25
      const likely = near && (known || breaker || r() < defend + (move.special ? 0.15 : 0))
      this.answerAt = likely
        ? t + (breaker ? Math.max(delay * 0.6, move.start - 11) : known ? 3 : delay) + Math.floor(r() * 4)
        : 0
      // What she expects she meets sooner, and before she can have seen whether
      // it is the blow she had in mind. A change of height still gets through.
      this.hunch = near && !known && !breaker && !rookie && r() < defend + 0.21 ? this.expect : null
      this.hunchAt = this.hunch ? t + 3 + Math.floor(r() * 4) : 0
      this.ambushAt = self.power === 100 && !rookie && r() < (ace ? 0.2 : 0.16) ? t + 9 : 0
      this.reaction =
        move.level === 'low' || opponent.action === 'clinch'
          ? 'low'
          : breaker ||
              (!known &&
                !(opponent.airborne && !rookie) &&
                move.tracking < 0.37 &&
                r() < (tricky ? 0.46 : 0.2))
            ? pick(['left', 'right'] as const)
            : 'hold'
      // A single button can produce two different moves (e.g. Elara's DD).
      // Learn that as one opener. Mixed strings still change the prediction.
      // Nor does a signature say anything about her next ordinary blow.
      if (move.special) this.highFollow = undefined
      else if (opponent.chain.length !== 2 || opponent.chain[1] !== opponent.chain[0])
        this.observe(opponent.action, r() < (this.level === 'rival' ? 0.6 : p.memory))
      else if (move.level === 'high' && opponent.opener) {
        this.highFollow = opponent.opener
        if (this.history.at(-2) === opponent.opener) this.expect = opponent.opener
      }
    }
    // Expect a single blow she has seen too often, or the start of a string.
    const custom = this.habit
    const read =
      this.expect ?? (custom && this.wise ? roster[opponent.id].moves[custom[0] as Button] : null)
    const danger =
      isAttack(opponent.action) &&
      !opponent.connected &&
      opponent.tick < moves[opponent.action].start + moves[opponent.action].active
    if (self.action === 'jump') {
      // A late kick would instead buffer a grounded attack on landing.
      if (self.airTime >= 4 && self.airTime <= 18 && !self.usedAirMove && d < 1.62 && !self.buffer.length) {
        const punch = this.string[0] === 'A'
        const jab = vary(punch ? 'hammer' : school.airKick) ? !punch : punch
        io.buttons.push(jab ? 'A' : 'D')
      }
      return io
    }
    if (self.action === 'fall') return io
    if (self.action === 'down') {
      this.string = ''
      const wait = self.felled ? 22 : 0
      if (self.tick === 6 + wait && r() < p.defend) {
        io.block = io.dash = true
        io.z = r() < 0.5 ? -1 : 1
      } else io.block = self.tick >= 7 + wait && !rookie
      set('hold', 5)
      return io
    }
    const chasing = this.fled > 24 && !rookie && !game.lab
    // What would still reach somebody who keeps backing away.
    const catches = (dashing: boolean) =>
      (['D', 'C', 'B', 'A'] as const)
        .filter((b) => {
          if (dashing && b !== 'D' && self.tick < 7) return false
          const m =
            moves[
              b === 'D' && dashing ? school.rush : b === 'B' && !dashing ? school.forward : school.moves[b]
            ]
          const x = opponent.x + this.driftX * m.start - self.x,
            z = opponent.z + this.driftZ * m.start - self.z
          return Math.hypot(x, z) < m.range + m.travel * 0.9
        })
        .sort(() => r() - 0.5)[0]
    // Arrive behind a dash with the strike already chosen.
    if (self.action === 'step') {
      if (chasing && self.dashX > 0.4 && self.tick >= 3 && !self.buffer.length) {
        const blow = catches(true)
        if (blow) {
          io.buttons.push(blow)
          this.string = ''
          this.follow = ''
          set('wait', p.think)
        }
        return io
      }
      if (this.follow && self.dashX > 0.4 && self.tick >= (self.surging ? 1 : 3) && !self.buffer.length) {
        const plan = fresh(this.follow, true)
        io.buttons.push(plan[0] as Button)
        this.string = plan.slice(1)
        this.follow = ''
        this.pressure = t + p.think * 1.8 + 20
        set('wait', p.think)
      }
      return io
    }
    if (self.beaten || self.action === 'stagger') {
      this.string = this.follow = ''
      // Weigh the escape once for each strike that lands.
      if (self.beaten && self.power >= 50 && this.weighed !== opponent.count) {
        this.weighed = opponent.count
        const dire = self.health < 500 ? 0.34 : 0
        const costly = opponent.hits >= 2 && (opponent.total > 130 || self.action === 'crumple' || dire)
        if (costly && r() < p.nerve * (self.power === 100 ? 0.3 : 0.52) + (p.nerve && dire)) {
          io.block = io.dash = true
          return io
        }
      }
      // After a predictable string, guard through the next likely startup.
      // The attacker can still throw, change height or simply wait.
      if (read) {
        const expected = moves[read]
        set(expected.level === 'low' || read === 'clinch' ? 'low' : 'hold', expected.start + 5)
      } else set(r() < p.defend ? 'hold' : 'wait', 6)
      return io
    }
    if (isAttack(self.action)) {
      if (self.connected && this.judged !== self.count) {
        this.judged = self.count
        if (self.blocked) this.tall += ((opponent.guardLow ? 0 : 1) - this.tall) * 0.3
        if (this.answering) this.shut += ((self.blocked ? 1 : 0) - this.shut) * 0.34
        this.answering = false
      }
      // Leave a beat for the defender to retaliate after a blocked string.
      if (!this.string && self.tick === moves[self.action].start + moves[self.action].active) {
        const recovery = moves[self.action].end - self.tick
        if (self.blocked) {
          const gap = recovery + p.think
          this.pressure = t + gap
          set(r() < p.wary ? guess() : 'wait', gap)
          // A miss up close is the other one's turn.
        } else if (!self.connected && d < 1.6 && r() < p.wary) set(guess(), recovery + 8 + r() * 8)
      }
      if (self.action === 'hammer' && self.airContact && self.tick === 8 && r() < combo)
        io.buttons.push('D')
      if (
        self.canChain &&
        !self.blocked &&
        launches(self.action) &&
        !this.string &&
        !self.buffer.length &&
        this.weighed !== self.count
      ) {
        // A launched body hangs for half a second. Meet it on the way down.
        this.weighed = self.count
        if (r() < combo) this.string = fresh(pick(['D', 'D', 'B', 'AB']))
      } else if (
        self.canChain &&
        !this.string &&
        !self.buffer.length &&
        self.power >= 50 &&
        !moves[self.action].special &&
        this.weighed !== self.count
      ) {
        this.weighed = self.count
        // Cash in half a bar when it closes out a round, keeps a good combo
        // alive or keeps a cracking guard shut. Otherwise save for the big one.
        const finish = opponent.health < 320
        const will = self.blocked
          ? opponent.strain > 44
            ? p.nerve * 0.3
            : 0
          : self.hits <= 4
            ? p.nerve * (finish ? 1.2 : self.power > 86 ? 0.3 : 0.62)
            : 0
        if (r() < will && d < 1.75) {
          io.dash = true
          io.x = -1
          const strings = school.routes.map(([, s]) => s).filter((s) => !s.includes('X') && s.length < 5)
          this.follow = !self.blocked && r() < 0.5 ? 'D' : pick(strings)
          return io
        }
      }
      if (
        self.canChain &&
        this.string &&
        (self.route(this.string[0] as Button) || launches(self.action)) &&
        !self.buffer.length
      ) {
        // Decide once per blocked link, not on every recovery tick.
        if (self.blocked && r() >= (self.flow && self.id === 'kaia' ? 0.34 : 0.24)) {
          this.string = ''
          return io
        }
        io.buttons.push(this.string[0] as Button)
        this.string = this.string.slice(1)
        this.pressure = t + p.think + 16
      }
      return io
    }
    if (self.action === 'block') {
      if (self.tick === 0) {
        // Every string leaves a gap on guard, and a jab fits into it. Somebody
        // who goes on regardless meets one more and more often. One who stops
        // and waits for it does not.
        const begun = opponent.chain
        const more =
          isAttack(opponent.action) &&
          !opponent.airborne &&
          Object.keys(roster[opponent.id].chain).some((s) => s.length > begun.length && s.startsWith(begun))
        this.met = more ? opponent.count : -1
        this.cut = more && d < 1.3 && r() < p.cut * (0.25 + 1.5 * this.press)
        if (read && read === this.highFollow && opponent.action === read && opponent.chain.length === 1) {
          // After seeing a double tap, anticipate its follow-up instead of
          // swinging into the second kick. A change of height still wins.
          set('low', self.damage + 14)
          this.counterUntil = 0
        } else {
          // With a full bar the last blow may be the signature. Everybody can
          // see that bar, and she remembers whether it was used last time.
          const more =
            this.signed &&
            opponent.power === 100 &&
            Object.hasOwn(roster[opponent.id].chain, opponent.chain + 'X')
          const over = !this.script || (opponent.chain.length >= this.script.length && !more)
          const confidence =
            this.script || read || opponent.action === 'stagger' ? Math.max(p.aggression, p.memory) : defend
          this.counterUntil =
            over && r() < confidence + (trap ? 0.1 : 0) ? t + self.damage + (this.script ? 16 : 7) : 0
        }
      }
      if (this.shift && t >= this.shift) {
        this.shift = 0
        set(this.shiftLow ? 'low' : 'hold', 12)
      }
      if (this.cut && self.damage - self.tick <= 2) {
        if (self.buffer.length) return io
        this.string =
          r() < 0.3 + combo
            ? pick(school.routes.map(([, s]) => s).filter((s) => s[0] === 'A' && !s.includes('X'))).slice(1)
            : ''
        io.buttons.push('A')
        this.counterUntil = 0
        set('wait', p.think)
        return io
      }
      io.block = true
      io.z = (this.intent === 'low' && this.until > t) || (self.guardLow && this.intent !== 'hold') ? -1 : 0
      return io
    }
    if (!self.ready) return io
    // She has stepped off the line, so a string is on its way.
    if (this.wideAt && t >= this.wideAt) {
      this.wideAt = 0
      if (d < 1.9 && !danger) set(guess(), 16)
    }
    if (this.shift && t >= this.shift) {
      this.shift = 0
      if (danger && self.action === 'guard') set(this.shiftLow ? 'low' : 'hold', 14)
    }
    // All but the best know when to let a beaten rival breathe.
    if (game.scored[side] - this.mark >= p.lead * habit.lead[rung]) {
      this.mark = game.scored[side]
      this.truce = t + p.breather
      this.gift = rookie
      this.until = t
    }
    const letting = t < this.truce && !game.lab && !chasing
    // Spend a full bar on the windup in front of her, when the signature has
    // a window that beats it. The first input frame starts at tick 0.
    const ambush = (chance: number) => {
      if (self.power < 100 || rookie || !danger || !isAttack(opponent.action)) return false
      const focus = school.moves.X
      return (
        intercept(focus, moves[opponent.action].start - opponent.tick - 1, opponent.action) &&
        d < moves[focus].range + moves[focus].travel &&
        r() < chance
      )
    }
    if (this.ambushAt && t >= this.ambushAt) {
      this.ambushAt = 0
      if (ambush(1)) return send('X', 0, r() < 0.61)
    }
    if (this.hunch && t >= this.hunchAt) {
      const down = moves[this.hunch].level === 'low' || this.hunch === 'clinch'
      this.hunch = null
      if (danger) {
        // A parry needs a moment to open, and a wrong one leaves her standing.
        if (ace && r() < 0.3) {
          io.z = down ? -1 : 0
          return send('B', 0, true)
        }
        set(down ? 'low' : 'hold', delay + 6)
      }
    }
    if (this.answerAt && t >= this.answerAt) {
      this.answerAt = 0
      if (danger && isAttack(opponent.action)) {
        const remaining = moves[opponent.action].start - opponent.tick
        if (ambush(ace ? 0.78 : 0.54)) return send('X', 0, r() < 0.61)
        // Bastion: answer a single blow by walking through it.
        if (
          self.id === 'tara' &&
          self.flow &&
          !rookie &&
          remaining >= 4 &&
          moves[opponent.action].level !== 'low' &&
          !moves[opponent.action].special &&
          opponent.action !== 'clinch' &&
          d < 1.24 &&
          r() < p.nerve * 0.62
        )
          return r() < 0.5 && d < 1.1 ? send('B') : send('D', 1)
        if (
          ace &&
          opponent.action !== 'clinch' &&
          // A parry needs a moment to open. Any later and it's only a mistake.
          remaining >= 5 &&
          remaining <= 9 &&
          r() < (trap ? 0.24 : 0.12)
        ) {
          io.z = moves[opponent.action].level === 'low' ? -1 : 0
          return send('B', 0, true)
        }
        set(this.reaction, Math.max(5, remaining + 5))
        if (this.intent === 'left' || this.intent === 'right') io.dash = true
      }
    }
    // At the edge of kicking range, a long punish can itself be
    // interrupted. When a pattern repeats, leave time to defend instead
    // of looping a slow roundhouse straight into the next launcher.
    if (read && isAttack(opponent.action) && opponent.recovering && d > 1.27 && d < 1.61) {
      const move = moves[opponent.action]
      const recovery = move.end + (opponent.connected ? 0 : 4) - opponent.tick
      if (recovery + moves[read].start <= moves[school.moves.D].start + 3) {
        io.block = true
        io.z = moves[read].level === 'mid' ? 0 : -1
        set(io.z ? 'low' : 'hold', recovery + delay)
        this.counterUntil = 0
        return io
      }
    }
    // A break that met a guard has nothing left to hide behind.
    const empty = opponent.action === 'burst' && opponent.blocked
    const exposed =
      opponent.action === 'stagger' || opponent.action === 'crumple' || empty || opponent.recovering
    if (!exposed) this.openAt = -1
    else if (this.openAt < 0) {
      this.openAt = t
      // A rookie lets every other opening go by. One favorite button, pressed
      // over and over, has to get somebody through her first fights.
      this.missed = rookie && (opponent.action === 'stagger' || r() < 0.6)
    }
    const noticed = exposed && !this.missed && t - this.openAt >= delay * 0.55
    if (this.leapAt && t >= this.leapAt) {
      this.leapAt = 0
      if (opponent.airborne && d < 2.1) set('hold', 22)
    }
    // Meet a jump with the launcher while the kick is still on its way. Too
    // late, or once too often, and she would only swing underneath it.
    if (
      opponent.action === 'jump' &&
      opponent.airTime > 7 &&
      opponent.airTime < 13 &&
      nearing &&
      d < 1.55 &&
      this.weighed !== -2 - opponent.airTime &&
      r() < p.defend * 0.13 * (1 - this.leaps)
    )
      return send('B', 1)
    // Ginga: the opening is already earned. Take it before it fades.
    if (self.id === 'zuri' && self.flow && !danger && d < 1.58 && r() < p.defend * 0.5)
      return send(r() < 0.6 ? 'DCD' : 'D', r() < 0.3 ? 1 : 0)
    // A folded rival is a free combo. Walk in and take the whole thing.
    if (opponent.action === 'crumple' && !rookie) {
      if (d > 1.12 && opponent.damage - opponent.tick > 13) {
        io.x = -1
        return io
      }
      if (d < 1.3) {
        const charged = self.power === 100
        const best = school.routes.map(([, s]) => s).filter((s) => charged || !s.includes('X'))
        return r() < combo ? send(pick(best)) : send('B', 1)
      }
    }
    if (chasing && !danger && !this.leapAt && !opponent.floored) {
      // Run at where she is going, not at where she was.
      const ahead = 9 + 10 * d
      let x = opponent.x + this.driftX * ahead,
        z = opponent.z + this.driftZ * ahead
      const over = Math.hypot(x, z) / 3.8
      if (over > 1) {
        x /= over
        z /= over
      }
      const wx = x - self.x,
        wz = z - self.z,
        far = Math.hypot(wx, wz) || 1
      io.x = -Math.max(0.3, (wx * Math.sin(self.yaw) + wz * Math.cos(self.yaw)) / far)
      io.z = -(wx * Math.cos(self.yaw) - wz * Math.sin(self.yaw)) / far
      const blow = catches(false)
      if (blow) return send(blow, blow === 'B' ? 1 : 0)
      io.dash = !self.dashWait
      set('in', 4)
      return io
    }
    const bait = read && d < 1.65 && t >= this.until && r() < (ace ? 0.85 : rookie ? 0.5 : 0.64)
    if (
      !danger &&
      d < 1.47 &&
      !letting &&
      (this.counterUntil > t ||
        (noticed && (ace ? r() < 0.4 : (storm > 0.2 || t >= this.until) && r() < defend)))
    ) {
      const close = d < 1.11
      if (self.power === 100 && opponent.action === 'stagger' && opponent.damage - opponent.tick > 19)
        return send('X', 0, true)
      // Too late to beat her guard. If it always comes down low, go over it,
      // and if it never does, go under.
      const left = isAttack(opponent.action)
        ? moves[opponent.action].end - opponent.tick
        : (empty ? EMPTY : opponent.damage) - opponent.tick
      const habitual = Math.abs(this.tall - 0.5) > 0.22
      if (left < moves[school.moves.A].start && !rookie) {
        // Nor is there any use hitting a guard that is up after every string.
        if (r() < (this.shut - 0.35) * p.wary * 1.5) {
          if (close && this.tall > 0.4 && r() < 0.55) return send('A', 0, true)
          if (this.tall < 0.5) return send('B', 1)
          if (reaches(school.moves.C)) return send(breach())
        }
        if (habitual && r() < p.wary) {
          if (this.tall < 0.5) return send('B', 1)
          if (reaches(school.moves.C)) return send(breach())
        }
        this.answering = true
      }
      if (close)
        return send(
          r() < combo
            ? pick(
                school.routes.filter(([_, s]) => !s.includes('X') && s.startsWith('A')).map(([, s]) => s),
              )
            : 'A',
        )
      // A long answer to a short opening walks into the next jab. Somebody who
      // never stops swinging will have thrown that already.
      const fits = (move: Strike) =>
        rookie ||
        moves[move].start < left + moves[roster[opponent.id].moves.A].start ||
        r() > this.heat * p.memory
      if (d < 1.31 && r() < 0.66 && fits(school.forward)) return send('BAD', 1)
      if (fits(school.moves.D)) return send(self.id === 'elara' ? 'DD' : 'D')
      set(guess(), 12)
    }
    if (bait) {
      set(moves[read].level !== 'mid' ? 'low' : 'hold', 9 + r() * 10)
      if (ace && r() < 0.015 && read !== 'clinch') {
        io.z = moves[read].level === 'low' ? -1 : 0
        return send('B', 0, true)
      }
    }
    if (t >= this.until && letting && !opponent.floored) {
      set(d < 1.5 && rim < 3 ? 'out' : pick(['hold', 'wait', 'left', 'right'] as const), 12 + r() * 10)
    } else if (t >= this.until && !game.lab && game.elapsed < MEASURE) {
      // Size each other up first.
      set(
        d > 2.1
          ? pick(['in', 'in', 'wait', 'left', 'right'] as const)
          : pick(['hold', 'wait', 'left'] as const),
        9 + r() * 9,
      )
    } else if (t >= this.until) {
      const delay = p.think * (0.72 + r() * 0.78)
      const reach = moves[school.moves.D]
      const inRange = d < reach.range + reach.travel * 0.68
      const atEdge = rim > 3.1
      const ready = t >= this.pressure
      // Nobody waits forever. Once nothing has landed for some seconds she
      // comes forward.
      const cold = Math.max(0, Math.min(1, (t - this.landed - 260) / 400)) * (rookie ? 0.25 : 0.45)
      // How much of a wall is in front of her: somebody who mostly guards, and
      // always at the same height. Swinging at that only hands over the turn.
      // Nor does a guard that never changes height earn much respect, however
      // short it is held.
      // Anybody past Rookie knows what a wall is for, whatever else they miss.
      const savvy = rookie ? p.wary : Math.max(p.wary, SAVVY)
      const stubborn = Math.max(0, Math.abs(this.tall - 0.5) - 0.22) * 2.6 * p.nerve
      const walled = rookie ? 0 : Math.max(Math.max(0, 0.72 - this.bold) * 1.9 * savvy, stubborn)
      // Giving ground only draws out somebody who means to swing.
      const lure = opponent.action === 'guard' ? 0.3 : 1 - Math.min(0.7, walled)
      if (opponent.floored) {
        set(d < 1.02 ? 'out' : 'in', 6)
      } else if (cornered && r() < 0.34 + p.nerve * 0.4) {
        // Slide along the light instead of backing into it.
        set(r() < 0.5 ? 'left' : 'right', delay * 1.3)
        io.dash = r() < 0.5
      } else if (opponent.action === 'burst' && !opponent.blocked) {
        set('hold', 12)
      } else if (ready && d > 1.46 && d < 2.5 && !opponent.airborne && r() < habit.rush * zeal) {
        // Close the gap with something attached.
        io.dash = true
        io.x = -1
        const close = school.routes.map(([, s]) => s).filter((s) => s[0] === 'A' && s.length < 4)
        this.follow = r() < walled ? breach() : r() < 0.58 ? 'D' : pick(close.length ? close : ['AA'])
        this.pressure = t + 30
        set('in', 8)
        return io
      } else if (ready && d < habit.gap && !rookie && !pinned && r() < habit.bait * lure) {
        set('out', delay * 0.9)
        io.dash = !atEdge && r() < 0.6
      } else if (
        ready &&
        d > 1.41 &&
        d < 2.76 &&
        r() < (tricky ? 0.29 : 0.14) * (1 - walled) &&
        !opponent.airborne
      ) {
        io.jump = true
        this.string = r() < 0.37 ? 'A' : 'D'
        this.pressure = t + 43
        set('in', 12)
      } else if (d > 1.65 && !atEdge && r() < 0.1) {
        set(r() < 0.5 ? 'left' : 'right', delay * 1.4)
      } else if (!inRange) {
        set('in', Math.min(delay, 13))
        io.dash = ready && d > 2.02 && r() < (rush ? 0.41 : 0.19)
      } else if (ready && r() < zeal + (rush ? 0.06 : 0) + cold) {
        const charge = self.power === 100
        // One slow, honest swing after a truce, for somebody to guard.
        if (this.gift) {
          this.gift = false
          return send('D')
        }
        // Only exploit a stance after seeing it held long enough to react.
        const guarding = opponent.action === 'guard' && opponent.tick >= delay
        // How sure she is that the guard in front of her will stay as it is.
        const sure = guarding
          ? Math.max(0, (opponent.guardLow ? 1 - this.tall : this.tall) - 0.5) * 2 * savvy
          : 0
        const wall = guarding || r() < walled
        const down = guarding ? opponent.guardLow : this.tall < 0.5
        if (
          charge &&
          guarding &&
          !opponent.guardLow &&
          (self.id === 'tara' || opponent.guardAtRisk) &&
          r() < p.aggression
        )
          return send('X')
        if (
          d < 1.069 &&
          !(wall && down) &&
          !opponent.airborne &&
          r() < habit.grab + (wall ? 0.3 + sure * 0.25 : 0.02)
        )
          return send('A', 0, true)
        if (charge && r() < 0.46 - p.nerve * 0.3 && !guarding) return send('X', 0, r() < 0.6)
        // Lean away and answer with the school's own counter-strike.
        if (!rookie && !guarding && r() < (cornered ? 0.34 : 0.17)) {
          const turn = pick(['A', 'C', 'D'] as const)
          const strike = moves[school.back[turn]]
          if (d < strike.range + strike.travel * 0.6) return send(turn, -1)
        }
        // Elara lives at the end of her own leg. Inside it, she makes room.
        const wanted =
          self.id === 'elara' && self.flow
            ? (['D', 'D', 'C', 'D', 'A'] as const)
            : d < 1.145
              ? (['A', 'A', 'B', 'C', 'D', 'B'] as const)
              : (['B', 'D', 'D', 'C'] as const)
        const near = wanted.filter((b) => reaches(school.moves[b]))
        // A wide kick still finds somebody who keeps stepping aside.
        const wide = near.filter((b) => moves[school.moves[b]].tracking >= 0.39)
        const able = wide.length && !rookie && r() < this.dodges * p.wary * 1.4 ? wide : near
        // A rookie mostly swings where a plain guard will stop her. That is what
        // the first lesson teaches, and it has to hold.
        const kind = rookie && guarding && !opponent.guardLow
        const fair = kind && r() < 0.8 ? able.filter((b) => moves[school.moves[b]].level !== 'low') : able
        const opener = fair.length ? pick(fair) : 'D'
        const pry = wall && r() < (rookie ? 0.1 : 0.3 + p.defend * 0.52 + sure * 0.4)
        // Having read the guard she means to go through with it.
        if (pry && !rookie && !down && reaches(school.moves.C) && r() < Math.max(sure, walled))
          return send(breach())
        const first = pry ? (down ? 'B' : 'C') : opener
        if (first === 'B' && d < 1.278 && ((guarding && opponent.guardLow) || r() < 0.36))
          return send('BAD', 1)
        const strings = school.routes
          .map((route) => route[1])
          .filter((s) => s.startsWith(first) && (charge || !s.includes('X')) && (ace || s.length < 5))
        const next =
          pick(strings) ?? Object.keys(school.chain).find((s) => s.length === 2 && s[0] === first) ?? first
        return send(r() < combo ? next : first)
      } else if (d < 1.62 && r() < p.wary) {
        set(guess(), delay * 1.25)
      } else {
        set(pick<Intention>(['left', 'right', 'hold', 'hold', 'out', 'wait', atEdge ? 'in' : 'out']), delay)
        if (this.intent === 'out' && !atEdge && r() < (tricky ? 0.62 : 0.21)) io.dash = true
      }
    }
    switch (this.intent) {
      case 'in':
        io.x = -p.spacing
        break
      case 'out':
        io.x = 0.91
        break
      case 'hold':
        io.block = true
        break
      case 'low':
        io.block = true
        io.z = -1
        break
      case 'left':
        io.z = 1
        break
      case 'right':
        io.z = -1
        break
    }
    return io
  }
}
