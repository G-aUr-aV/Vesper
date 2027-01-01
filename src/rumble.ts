import { moves } from './sim/moves.ts'
import type { Cue, Side } from './sim/fight.ts'

// What a blow feels like in the hand. A phone has one small motor that is only
// ever on or off, so weight is how long it runs. A controller has a deep motor
// and a crisp one. Both play the same table.
export type Pulse = {
  /** Milliseconds on, off, on… the way a phone wants it. */
  tap: number[]
  /** The two motors of a controller, 0 to 1. */
  deep: number
  crisp: number
  /** What it takes to speak over this one. */
  weight: number
}
const pulse = (weight: number, deep: number, crisp: number, ...tap: number[]): Pulse => ({
  tap: tap.map(Math.round),
  deep,
  crisp,
  weight,
})
export const length = (p: Pulse) => p.tap.reduce((a, b) => a + b, 0)

/** One moment as `side` feels it, or nothing. Taking a hit is heavier than landing it. */
export function feel(c: Cue, side: Side): Pulse | null {
  const mine = c.side === side
  switch (c.event) {
    case 'hit': {
      const force = Math.min(1, Math.max(0, ((c.amount ?? 0) - 34) / 120))
      const art = !!c.move && moves[c.move].special
      if (art || c.move === 'clinch')
        return mine ? pulse(0.72, 0.6, 0.5, 42) : pulse(0.9, 1, 0.6, 62, 26, 34)
      const extra = c.counter ? 8 : 0
      return mine
        ? pulse(0.2 + 0.3 * force, 0.1 + 0.3 * force, 0.26 + 0.24 * force, 9 + 15 * force + extra)
        : pulse(0.3 + 0.4 * force, 0.28 + 0.52 * force, 0.2 + 0.2 * force, 17 + 27 * force + extra)
    }
    case 'clash': {
      const load = c.move ? Math.min(1, Math.max(0, (moves[c.move].power - 46) / 90)) : 0
      return mine ? null : pulse(0.12 + 0.24 * load, 0.2 * load, 0.22, 7 + 11 * load)
    }
    case 'perfect':
    case 'parry':
      return mine ? pulse(0.66, 0, 0.85, 10, 34, 16) : null
    case 'grab':
      return pulse(0.34, 0.15, 0.3, 12)
    case 'echo':
      return mine ? null : pulse(0.4, 0.3, 0.3, 16)
    case 'tech':
      return pulse(0.5, 0.1, 0.6, 10, 30, 10)
    case 'armor':
      return mine ? pulse(0.55, 0.5, 0.1, 30) : null
    case 'surge':
      return mine ? pulse(0.45, 0.1, 0.5, 14) : null
    case 'burst':
      return pulse(0.8, 0.7, 0.5, mine ? 34 : 24)
    case 'crumple':
      return pulse(0.85, mine ? 0.5 : 0.9, 0.5, mine ? 26 : 46, 30, 18)
    case 'shatter':
      return pulse(0.85, 0.7, 0.8, 16, 20, 40)
    // These two name the one it happens to.
    case 'rim':
      return pulse(0.75, mine ? 0.8 : 0.3, 0.5, mine ? 40 : 18)
    case 'fall':
      return pulse(0.6, mine ? 0.7 : 0.25, 0, mine ? 34 : 14)
    case 'ultimate':
      return pulse(0.95, 0.5, 0.7, 18, 40, 24, 30, 36)
    case 'dusk':
      return pulse(0.98, 0.8, 0.2, 80, 60, 120)
    case 'ko':
      return pulse(1, 1, 0.8, 90, 40, 60)
    default:
      return null
  }
}

type Motor = Pick<Gamepad, 'vibrationActuator'>
/** Who is holding what. A side nobody here is playing isn't listed. */
export type Hand = { side: Side; screen: boolean; pad: Motor | null }
const buzzes = () => typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function'
export class Rumble {
  on = true
  /** Milliseconds of play so far. The frame loop winds it. */
  now = 0
  /** Until when each side is feeling something, and how much it weighed. */
  private busy: [until: number, weight: number][] = [
    [0, 0],
    [0, 0],
  ]
  /** Whether anything here could be felt at all. */
  static able(touch: boolean, pads: readonly Motor[]) {
    return (touch && buzzes()) || pads.some((p) => p.vibrationActuator)
  }
  play(cues: readonly Cue[], hands: readonly Hand[]) {
    if (!this.on || !cues.length) return
    for (const { side, screen, pad } of hands) {
      if (!screen && !pad) continue
      let best: Pulse | null = null
      for (const c of cues) {
        const p = feel(c, side)
        if (p && (!best || p.weight > best.weight)) best = p
      }
      if (!best) continue
      const held = this.busy[side]
      // A light tap never cuts a heavy one short.
      if (this.now < held[0] && best.weight < held[1]) continue
      held[0] = this.now + length(best)
      held[1] = best.weight
      try {
        if (pad)
          void pad.vibrationActuator
            ?.playEffect('dual-rumble', {
              duration: Math.max(40, length(best) * 1.6),
              strongMagnitude: best.deep,
              weakMagnitude: best.crisp,
            })
            ?.catch(() => {})
        // Before the first touch the browser says no, and complains about it.
        else if (buzzes() && navigator.userActivation?.hasBeenActive !== false) navigator.vibrate(best.tap)
      } catch {
        /* A page inside another page may not be allowed to. */
      }
    }
  }
}
