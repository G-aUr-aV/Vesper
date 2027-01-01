import type { Cue, Fight } from './sim/fight'

/** What a blow has to do before it's worth a word as tall as they are. */
const worth = 110

/**
 * The blows that turn a round get a word of their own, standing in the arena
 * behind the two of them. It only means something while it's rare.
 */
export function shouted(c: Cue, g: Fight) {
  switch (c.event) {
    case 'hit':
      return c.counter && (c.amount ?? 0) >= worth && g.players[1 - c.side].health > 0 && !g.sequence
        ? 'Counter'
        : ''
    case 'punish':
      return (c.amount ?? 0) >= worth && g.players[1 - c.side].health > 0 && !g.sequence ? 'Punish' : ''
    case 'shatter':
      return 'Guard break'
    case 'rim':
      return 'Ring shock'
  }
  return ''
}
