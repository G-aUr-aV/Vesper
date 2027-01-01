import type { Cue, Fight } from './sim/fight'

/** What a blow has to do before it's worth a word in the sky. */
const worth = 150

function word(c: Cue, g: Fight) {
  const heavy = (c.amount ?? 0) >= worth && g.players[1 - c.side].health > 0 && !g.sequence
  switch (c.event) {
    case 'hit':
      return c.counter && heavy ? 'Counter' : ''
    case 'punish':
      return heavy ? 'Punish' : ''
    case 'shatter':
      return 'Guard break'
    case 'rim':
      return 'Ring shock'
  }
  return ''
}
const said = new WeakMap<Cue, string>()
// Every round brings two fresh fighters, and a fresh breath to call it with.
const spent = new WeakMap<object, Set<string>>()

/**
 * The blows that turn a round get a word of their own, standing in the arena
 * above whoever landed them. It only means something while it's rare, so each
 * of them hears the same word once a round.
 */
export function shouted(c: Cue, g: Fight) {
  const before = said.get(c)
  if (before !== undefined) return before
  const round = g.players[0]
  if (!spent.has(round)) spent.set(round, new Set())
  const heard = spent.get(round)!
  const line = word(c, g),
    key = line + c.side
  const fresh = !!line && !heard.has(key)
  if (fresh) heard.add(key)
  said.set(c, fresh ? line : '')
  return fresh ? line : ''
}
