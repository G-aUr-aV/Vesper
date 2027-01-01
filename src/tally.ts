import { moves } from './sim/moves.ts'
import { HP } from './sim/fight.ts'
import type { Cue, Difficulty, Fight } from './sim/fight.ts'

// What each fighter did with the match, added up from the same events that
// drive the sound and the health bars.
export type Sheet = {
  thrown: number
  landed: number
  damage: number
  best: number
  // Parries, perfect guards and throw escapes.
  reads: number
  arts: number
  // How the other one was opened up: under the guard, by a throw, and after
  // swinging at nothing. Then how many of her own blows were met by a guard.
  lows: number
  throws: number
  punishes: number
  stopped: number
}
const blank = (): Sheet => ({
  thrown: 0,
  landed: 0,
  damage: 0,
  best: 0,
  reads: 0,
  arts: 0,
  lows: 0,
  throws: 0,
  punishes: 0,
  stopped: 0,
})
export const accuracy = (s: Sheet) =>
  s.thrown ? Math.min(100, Math.round((100 * s.landed) / s.thrown)) : 0
export type Grade = 'S' | 'A' | 'B' | 'C' | 'D'

export class Tally {
  sheets = [blank(), blank()] as [Sheet, Sheet]
  flawless = 0
  reset() {
    this.sheets = [blank(), blank()]
    this.flawless = 0
  }
  take(g: Fight, cues: readonly Cue[]) {
    for (const c of cues) {
      const mine = this.sheets[c.side]
      switch (c.event) {
        case 'strike':
          mine.thrown++
          break
        case 'hit':
          mine.landed++
          mine.damage += c.amount ?? 0
          mine.best = Math.max(mine.best, g.players[c.side].hits)
          if (c.move && moves[c.move].special) mine.arts++
          if (c.move && moves[c.move].level === 'low') mine.lows++
          break
        case 'clash':
          mine.damage += c.amount ?? 0
          mine.stopped++
          break
        case 'grab':
          mine.throws++
          break
        case 'punish':
          mine.punishes++
          break
        case 'armor':
          // Raised by the one who walked through the blow.
          this.sheets[1 - c.side].damage += c.amount ?? 0
          break
        case 'perfect':
        case 'parry':
          mine.reads++
          break
        case 'tech':
          for (const s of this.sheets) s.reads++
          break
        case 'ko':
          if (!c.side && g.players[0].health === HP) this.flawless++
          break
      }
    }
  }
  // Winning is half of it. Clean hands, long strings and good reads are the
  // difference between getting through a fight and owning it. An even win
  // usually earns a B or an A, and an S is rare.
  grade(won: boolean, lost: number, level: Difficulty): Grade {
    const s = this.sheets[0]
    const part = (n: number, most: number) => Math.max(0, Math.min(most, n))
    const score =
      (won ? 42 - 8 * lost : 12) +
      part((accuracy(s) - 50) * 0.4, 14) +
      part((s.best - 2) * 3, 18) +
      part(s.reads * 3.5, 14) +
      part(s.arts * 3, 9) +
      part(this.flawless * 8, 16) +
      { rookie: -6, rival: 0, veteran: 3, ace: 6 }[level]
    return score >= 82 ? 'S' : score >= 69 ? 'A' : score >= 53 ? 'B' : won || score >= 36 ? 'C' : 'D'
  }
  /**
   * The one thing worth trying next time, read off this very match. Keys stand
   * in brackets, the way the coach writes them. Nothing to say is an answer too.
   */
  advice(won: boolean, rival: string): string {
    const [me, her] = this.sheets
    const often = (n: number) => (n === 2 ? 'twice' : n + ' times')
    const notes: [number, string][] = [
      [her.throws * 3, `${rival} threw you ${often(her.throws)}. Tap [A] as she grabs and you break free.`],
      [
        her.lows * 1.4 - 1,
        `${her.lows} low blows slipped under your guard. Hold [v] with [G] to stop them.`,
      ],
      [
        her.punishes * 2.2,
        `${rival} made you pay for a miss ${often(her.punishes)}. Step in first, then swing.`,
      ],
      [
        me.stopped * 0.9 - me.throws * 4,
        `${rival} blocked ${me.stopped} of your blows. Hold [G] and tap [A] to throw her.`,
      ],
      [
        her.landed > 14 && !her.stopped ? 9 : 0,
        'You never raised your guard. Hold [G] when she swings. It costs nothing.',
      ],
      [!me.arts && me.landed > 6 ? 6.5 : 0, 'You never landed an art. Press [X] up close with a full bar.'],
      [
        me.thrown > 12 ? (52 - accuracy(me)) * 0.45 : 0,
        `${100 - accuracy(me)}% of your strikes didn’t land. Get close before you swing.`,
      ],
    ]
    const [weight, line] = notes.reduce((a, b) => (b[0] > a[0] ? b : a))
    // Winners only hear it when it nearly cost them.
    return weight >= (won ? 8 : 4) ? line : ''
  }
}
