import { isAttack, intercept, launches, moves, roster } from './moves.ts'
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
    this.expect = repeats >= (this.policy === style.ace ? 3 : 4) ? move : null
  }
  think(game: Fight): Input {
    const io: Input = { x: 0, z: 0, block: false, dash: false, buttons: [] }
    const [opponent, self] = game.players
    const p = this.policy,
      t = game.beat,
      d = game.distance
    const ace = p === style.ace
    const plan = this.personality ?? roster[self.id].tactic
    const rush = plan === 'hunter',
      trap = plan === 'sentinel',
      tricky = plan === 'trickster'
    const r = () => game.random()
    const pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)]
    const set = (intent: Intention, ticks: number) => {
      this.intent = intent
      this.until = t + Math.floor(ticks)
    }
    const send = (chain: string, forward = false, guard = false) => {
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
      this.observe(opponent.action)
    }
    const read = this.expect && p !== style.rookie ? this.expect : null
    const danger =
      isAttack(opponent.action) &&
      !opponent.connected &&
      opponent.tick < moves[opponent.action].start + moves[opponent.action].active
    if (self.action === 'jump') {
      if (self.airTime >= 4 && !self.usedAirMove && d < 1.62)
        io.buttons.push(this.string[0] === 'A' ? 'A' : 'D')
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
      set(r() < p.defend || read ? (read && moves[read].level === 'low' ? 'low' : 'hold') : 'wait', 6)
      return io
    }
    if (isAttack(self.action)) {
      if (self.action === 'hammer' && self.airContact && self.tick === 8 && r() < p.combo)
        io.buttons.push('D')
      if (
        self.canChain &&
        this.string &&
        (self.route(this.string[0] as Button) || launches(self.action)) &&
        !self.buffer.length &&
        (!self.blocked || r() < 0.24)
      ) {
        io.buttons.push(this.string[0] as Button)
        this.string = this.string.slice(1)
        this.pressure = t + p.think + 16
      }
      return io
    }
    if (self.action === 'block') {
      if (self.tick === 0 && r() < p.aggression + (trap ? 0.1 : 0)) this.counterUntil = t + self.damage + 7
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
        const focus = roster[self.id].moves.X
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
    if (read && ace && isAttack(opponent.action) && opponent.recovering && d > 1.27 && d < 1.61) {
      const move = moves[opponent.action]
      const recovery = move.end + (opponent.connected ? 0 : 4) - opponent.tick
      if (recovery + moves[read].start <= moves[roster[self.id].moves.D].start + 3) {
        io.block = true
        io.z = moves[read].level === 'mid' ? 0 : -1
        set(io.z ? 'low' : 'hold', recovery + p.delay)
        this.counterUntil = 0
        return io
      }
    }
    const exposed = opponent.action === 'stagger' || opponent.recovering
    const bait = read && d < 1.65 && t >= this.until && r() < (ace ? 0.85 : 0.56)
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
                roster[self.id].routes
                  .filter(([_, s]) => !s.includes('X') && s.startsWith('A'))
                  .map(([, s]) => s),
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
      const reach = moves[roster[self.id].moves.D]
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
        if (charge && self.id === 'tara' && opponent.guarding && !opponent.guardLow && r() < p.aggression)
          return send('X')
        if (d < 1.069 && !opponent.guardLow && !opponent.airborne && r() < (opponent.guarding ? 0.55 : 0.1))
          return send('A', false, true)
        if (charge && r() < 0.46 && !opponent.guarding) return send('X', false, r() < 0.6)
        const opener = d < 1.145 ? pick(['A', 'A', 'B', 'C', 'D', 'B']) : pick(['B', 'D', 'D', 'C'])
        const first = opponent.guarding ? (opponent.guardLow ? 'B' : 'C') : opener
        if (first === 'B' && d < 1.278 && (opponent.guardLow || r() < 0.36)) return send('BAD', true)
        const strings = roster[self.id].routes
          .map((route) => route[1])
          .filter((s) => s.startsWith(first) && (charge || !s.includes('X')) && (ace || s.length < 5))
        const next =
          pick(strings) ??
          Object.keys(roster[self.id].chain).find((s) => s.length === 2 && s[0] === first) ??
          first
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
