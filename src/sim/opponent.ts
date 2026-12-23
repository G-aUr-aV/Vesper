import { isAttack, moves, roster } from './moves.ts'
import type { Button } from './moves.ts'
import type { Fight, Input, Difficulty } from './fight.ts'

const style = {
  rookie: { delay: 19, think: 22, aggression: 0.6, defend: 0.19, spacing: 0.85, combo: 0.34 },
  rival: { delay: 9, think: 12, aggression: 0.75, defend: 0.47, spacing: 0.96, combo: 0.62 },
  ace: { delay: 6, think: 8, aggression: 0.87, defend: 0.74, spacing: 1, combo: 0.9 },
}
type Intention = 'in' | 'out' | 'hold' | 'low' | 'left' | 'right' | 'wait'
export class Corner {
  policy: typeof style.rival
  intent: Intention = 'in'
  until = 0
  pressure = 0
  string = ''
  seen = -1
  answerAt = 0
  reaction: Intention = 'wait'
  constructor(d: Difficulty) {
    this.policy = style[d]
  }
  reset() {
    this.intent = 'in'
    this.until = 0
    this.pressure = 0
    this.string = ''
    this.seen = -1
    this.answerAt = 0
    this.reaction = 'wait'
  }
  think(game: Fight): Input {
    const io: Input = { x: 0, z: 0, block: false, dash: false, buttons: [] }
    const [opponent, self] = game.players
    const p = this.policy,
      t = game.beat,
      d = game.distance
    const r = () => game.random()
    const pick = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)]
    const set = (intent: Intention, ticks: number) => {
      this.intent = intent
      this.until = t + Math.floor(ticks)
    }
    if (self.action === 'jump') {
      if (self.airTime >= 4 && !self.usedAirMove && d < 1.65)
        io.buttons.push(this.string[0] === 'A' ? 'A' : 'D')
      return io
    }
    if (self.action === 'hurt' || self.action === 'tumble') {
      this.string = ''
      this.until = t + 4
      this.intent = r() < p.defend ? 'hold' : 'wait'
      return io
    }
    if (isAttack(self.action)) {
      if (
        self.canChain &&
        this.string &&
        (self.route(this.string[0] as Button) || self.action === 'lift' || self.action === 'upper') &&
        !self.buffer.length &&
        (!self.blocked || r() < 0.64)
      ) {
        io.buttons.push(this.string[0] as Button)
        this.string = this.string.slice(1)
        this.pressure = t + p.think + 22
      }
      return io
    }
    // Read visible windup once, then wait the chosen human reaction delay.
    if (isAttack(opponent.action) && this.seen !== opponent.count) {
      this.seen = opponent.count
      const move = moves[opponent.action]
      const likely = d < move.range + move.travel + 0.25 && r() < (move.special ? p.defend + 0.1 : p.defend)
      this.answerAt = likely ? t + p.delay + Math.floor(r() * 4) : 0
      this.reaction =
        move.level === 'low'
          ? 'low'
          : move.tracking < 0.37 && r() < 0.38
            ? pick(['left', 'right'] as const)
            : 'hold'
    }
    if (this.answerAt && t >= this.answerAt) {
      this.answerAt = 0
      if (isAttack(opponent.action) && opponent.tick < moves[opponent.action].start + 2) {
        set(this.reaction, 11 + r() * 11)
        if (this.intent === 'left' || this.intent === 'right') io.dash = true
      }
    }
    if (t >= this.until && self.ready) {
      const delay = p.think * (0.68 + r() * 0.69)
      const inRange = d < (self.id === 'elara' ? 1.51 : 1.37)
      const atEdge = Math.hypot(self.x, self.z) > 3.79
      const punish = isAttack(opponent.action) && opponent.tick > moves[opponent.action].start + 2
      const ready = t >= this.pressure
      if (ready && d > 1.36 && d < 2.76 && r() < 0.24 && !opponent.airborne) {
        io.jump = true
        io.x = -1
        this.string = r() < 0.24 ? 'A' : 'D'
        this.pressure = t + 43
        set('in', 12)
      } else if (d > 1.65 && !atEdge && r() < 0.12) {
        set(r() < 0.5 ? 'left' : 'right', delay * 1.4)
      } else if (!inRange) {
        set('in', Math.min(delay, 14))
        io.dash = ready && d > 2.02 && r() < 0.35
      } else if (ready && r() < (punish ? p.aggression + 0.2 : p.aggression)) {
        const strings = roster[self.id].routes.map((route) => route[1])
        const charge = self.power === 100
        const opener = d < 1.16 ? pick(['A', 'A', 'B', 'C', 'D', 'B']) : pick(['B', 'D', 'D', 'C'])
        const first = opponent.guarding && !opponent.guardLow && r() < 0.72 ? 'C' : opener
        const route = pick(strings.filter((s) => s.startsWith(first) && (s.length < 4 || charge)))
        const fallback =
          self.id === 'kaia'
            ? { A: 'AB', B: 'BA', C: 'CB', D: 'D' }
            : { A: 'AD', B: 'BD', C: 'CD', D: 'DC' }
        const next = route ?? fallback[first as keyof typeof fallback]
        this.string = charge && r() < 0.53 ? 'X' : r() < p.combo ? next : first
        if (first === 'B' && d < 1.278 && r() < 0.34) {
          this.string = 'BAD'
          io.x = -1
        }
        io.buttons.push(this.string[0] as Button)
        this.string = this.string.slice(1)
        this.pressure = t + delay * 1.41 + 18
        set('wait', delay)
      } else {
        const action = pick<Intention>([
          'left',
          'right',
          'hold',
          'hold',
          'out',
          'wait',
          atEdge ? 'in' : 'out',
        ])
        set(action, delay)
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
