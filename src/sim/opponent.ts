import { directional, isAttack, intercept, launches, moves, roster } from './moves.ts'
import type { Button, Strike } from './moves.ts'
import type { Fight, Input, Difficulty } from './fight.ts'

const style = {
  rookie: { delay: 18, think: 23, aggression: 0.52, defend: 0.21, spacing: 0.85, combo: 0.28 },
  rival: { delay: 10, think: 13, aggression: 0.71, defend: 0.49, spacing: 0.96, combo: 0.58 },
  ace: { delay: 7, think: 8, aggression: 0.85, defend: 0.72, spacing: 1, combo: 0.87 },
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
  seen = -1
  answerAt = 0
  reaction: Intention = 'wait'
  history: Strike[] = []
  expect: Strike | null = null
  highFollow?: Strike
  breakAt = 0
  counterUntil = 0
  constructor(d: Difficulty, personality?: Style) {
    this.policy = style[d]
    this.personality = personality
  }
  reset() {
    this.intent = 'in'
    this.until = this.pressure = this.answerAt = this.counterUntil = this.breakAt = 0
    this.string = ''
    this.seen = -1
    this.reaction = 'wait'
    // Keep observations between rounds of the same match.
  }
  observe(move: Strike) {
    this.history.push(move)
    if (this.history.length > 7) this.history.shift()
    const repeats = this.history.filter((s) => s === move).length
    const streak = this.history.length >= 3 && this.history.slice(-3).every((s) => s === move)
    const familiar = this.policy !== style.rookie && repeats >= (this.policy === style.ace ? 3 : 4)
    this.expect = streak || familiar ? move : null
  }
  think(game: Fight): Input {
    const io: Input = { x: 0, z: 0, block: false, dash: false, buttons: [] }
    const [opponent, self] = game.players
    const p = this.policy,
      t = game.beat,
      d = game.distance
    const ace = p === style.ace
    const school = roster[self.id]
    const plan = this.personality ?? school.tactic
    const rush = plan === 'hunter',
      trap = plan === 'sentinel',
      tricky = plan === 'trickster'
    const r = () => game.random()
    const pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)]
    const set = (intent: Intention, ticks: number) => {
      this.intent = intent
      this.until = t + Math.floor(ticks)
    }
    // Apply the same variety rule to punishes, pressure and neutral play.
    // Count moves, not buttons (forward + B is a different attack).
    const vary = (move: Strike) => move === self.opener && (move === self.previousOpener || r() < 0.72)
    const send = (chain: string, forward = false, guard = false) => {
      const button = chain[0] as Button
      if (!(guard && button === 'B')) {
        const move =
          guard && button === 'A'
            ? 'clinch'
            : (directional(self.id, button, forward ? 1 : 0) ?? school.moves[button])
        if (vary(move)) {
          const choices = (['A', 'B', 'C', 'D'] as const).filter((key) => {
            const alt = moves[school.moves[key]]
            return school.moves[key] !== move && d <= alt.range + alt.travel
          })
          if (!choices.length) {
            set('in', 6)
            io.x = -p.spacing
            return io
          }
          forward = guard = false
          chain = pick(choices)
        }
      }
      this.string = chain.slice(1)
      io.buttons.push(chain[0] as Button)
      io.x = forward ? -1 : 0
      io.block = guard
      this.pressure = t + p.think * 1.8 + 20
      this.counterUntil = 0
      set('wait', p.think)
      return io
    }
    if (game.sequence) {
      if (game.sequence.kind === 'throw' && self.action === 'caught' && !this.breakAt)
        this.breakAt = r() < p.defend * 0.79 ? t + p.delay + Math.floor(r() * 4) : -1
      if (this.breakAt === t) io.buttons.push('A')
      return io
    }
    this.breakAt = 0
    // Observe the public pose only. Never inspect the other player's inputs,
    // buffer, or chosen follow-up. A pattern can inform the *next* read.
    if (isAttack(opponent.action) && this.seen !== opponent.count) {
      this.seen = opponent.count
      const move = moves[opponent.action]
      const repeat = this.expect === opponent.action && p !== style.rookie
      const likely =
        d < move.range + move.travel + 0.25 &&
        r() < p.defend + (move.special ? 0.15 : 0) + (repeat ? 0.21 : 0)
      this.answerAt = likely ? t + p.delay + Math.floor(r() * 4) : 0
      this.reaction =
        move.level === 'low' || opponent.action === 'clinch'
          ? 'low'
          : move.tracking < 0.37 && r() < (tricky ? 0.46 : 0.2)
            ? pick(['left', 'right'] as const)
            : 'hold'
      // A single button can produce two different moves (e.g. Elara's DD).
      // Learn that as one opener. Mixed strings still change the prediction.
      if (opponent.chain.length !== 2 || opponent.chain[1] !== opponent.chain[0])
        this.observe(opponent.action)
      else if (move.level === 'high' && opponent.opener) {
        this.highFollow = opponent.opener
        if (this.history.at(-2) === opponent.opener) this.expect = opponent.opener
      }
    }
    const read = this.expect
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
    if (self.action === 'down') {
      this.string = ''
      if (self.tick === 6 && r() < p.defend) {
        io.block = io.dash = true
        io.z = r() < 0.5 ? -1 : 1
      } else io.block = self.tick >= 7 && p !== style.rookie
      set('hold', 5)
      return io
    }
    if (self.action === 'hurt' || self.action === 'tumble' || self.action === 'stagger') {
      this.string = ''
      // After a predictable string, guard through the next likely startup.
      // The attacker can still throw, change height or simply wait.
      if (read) {
        const expected = moves[read]
        set(expected.level === 'low' || read === 'clinch' ? 'low' : 'hold', expected.start + 5)
      } else set(r() < p.defend ? 'hold' : 'wait', 6)
      return io
    }
    if (isAttack(self.action)) {
      // Leave a beat for the defender to retaliate after a blocked string.
      if (self.blocked && self.tick === moves[self.action].start + moves[self.action].active) {
        const recovery = moves[self.action].end - self.tick
        const gap = recovery + p.think
        this.pressure = t + gap
        set('wait', gap)
      }
      if (self.action === 'hammer' && self.airContact && self.tick === 8 && r() < p.combo)
        io.buttons.push('D')
      if (
        self.canChain &&
        this.string &&
        (self.route(this.string[0] as Button) || launches(self.action)) &&
        !self.buffer.length
      ) {
        // Decide once per blocked link, not on every recovery tick.
        if (self.blocked && r() >= 0.24) {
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
        if (read && read === this.highFollow && opponent.action === read && opponent.chain.length === 1) {
          // After seeing a double tap, anticipate its follow-up instead of
          // swinging into the second kick. A change of height still wins.
          set('low', self.damage + 14)
          this.counterUntil = 0
        } else {
          const confidence = read || opponent.action === 'stagger' ? p.aggression : p.defend
          if (r() < confidence + (trap ? 0.1 : 0)) this.counterUntil = t + self.damage + 7
        }
      }
      io.block = true
      io.z = self.guardLow ? -1 : 0
      return io
    }
    if (!self.ready) return io
    if (this.answerAt && t >= this.answerAt) {
      this.answerAt = 0
      if (danger && isAttack(opponent.action)) {
        const remaining = moves[opponent.action].start - opponent.tick
        // The first input frame starts at tick 0. Spend meter to exploit
        // the visible windup only if the defensive window will be open.
        const focus = school.moves.X
        if (
          self.power === 100 &&
          p !== style.rookie &&
          intercept(focus, remaining - 1, opponent.action) &&
          d < moves[focus].range + moves[focus].travel &&
          r() < (ace ? 0.78 : 0.54)
        )
          return send('X', false, r() < 0.61)
        if (
          ace &&
          opponent.action !== 'clinch' &&
          remaining >= 2 &&
          remaining <= 7 &&
          r() < (read === opponent.action ? 0.52 : trap ? 0.35 : 0.19)
        ) {
          io.z = moves[opponent.action].level === 'low' ? -1 : 0
          return send('B', false, true)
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
        set(io.z ? 'low' : 'hold', recovery + p.delay)
        this.counterUntil = 0
        return io
      }
    }
    const exposed = opponent.action === 'stagger' || opponent.recovering
    const bait = read && d < 1.65 && t >= this.until && r() < (ace ? 0.85 : p === style.rookie ? 0.5 : 0.64)
    if (
      !danger &&
      d < 1.47 &&
      (this.counterUntil > t || (exposed && (ace || (t >= this.until && r() < p.defend))))
    ) {
      const close = d < 1.11
      if (self.power === 100 && opponent.action === 'stagger' && opponent.damage - opponent.tick > 19)
        return send('X', false, true)
      if (close)
        return send(
          r() < p.combo
            ? pick(
                school.routes.filter(([_, s]) => !s.includes('X') && s.startsWith('A')).map(([, s]) => s),
              )
            : 'A',
        )
      if (d < 1.31 && r() < 0.66) return send('BAD', true)
      return send(self.id === 'elara' ? 'DD' : 'D')
    }
    if (bait) {
      set(moves[read].level !== 'mid' ? 'low' : 'hold', 9 + r() * 10)
      if (ace && r() < 0.24 && read !== 'clinch') {
        io.z = moves[read].level === 'low' ? -1 : 0
        return send('B', false, true)
      }
    }
    if (t >= this.until) {
      const delay = p.think * (0.72 + r() * 0.78)
      const reach = moves[school.moves.D]
      const inRange = d < reach.range + reach.travel * 0.68
      const atEdge = Math.hypot(self.x, self.z) > 3.79
      const ready = t >= this.pressure
      if (opponent.action === 'down') {
        set(d < 1.02 ? 'out' : 'in', 6)
      } else if (ready && d > 1.41 && d < 2.76 && r() < (tricky ? 0.29 : 0.14) && !opponent.airborne) {
        io.jump = true
        this.string = r() < 0.37 ? 'A' : 'D'
        this.pressure = t + 43
        set('in', 12)
      } else if (d > 1.65 && !atEdge && r() < 0.1) {
        set(r() < 0.5 ? 'left' : 'right', delay * 1.4)
      } else if (!inRange) {
        set('in', Math.min(delay, 13))
        io.dash = ready && d > 2.02 && r() < (rush ? 0.41 : 0.19)
      } else if (ready && r() < p.aggression + (rush ? 0.06 : 0)) {
        const charge = self.power === 100
        // Only exploit a stance after seeing it held long enough to react.
        const guarding = opponent.action === 'guard' && opponent.tick >= p.delay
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
          !(guarding && opponent.guardLow) &&
          !opponent.airborne &&
          r() < (guarding ? 0.28 : 0.08)
        )
          return send('A', false, true)
        if (charge && r() < 0.46 && !guarding) return send('X', false, r() < 0.6)
        const opener = d < 1.145 ? pick(['A', 'A', 'B', 'C', 'D', 'B']) : pick(['B', 'D', 'D', 'C'])
        const first = guarding && r() < 0.3 + p.defend * 0.52 ? (opponent.guardLow ? 'B' : 'C') : opener
        if (first === 'B' && d < 1.278 && ((guarding && opponent.guardLow) || r() < 0.36))
          return send('BAD', true)
        const strings = school.routes
          .map((route) => route[1])
          .filter((s) => s.startsWith(first) && (charge || !s.includes('X')) && (ace || s.length < 5))
        const next =
          pick(strings) ?? Object.keys(school.chain).find((s) => s.length === 2 && s[0] === first) ?? first
        return send(r() < p.combo ? next : first)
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
