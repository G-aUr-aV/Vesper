// Two Ace corners fight a real match on a chosen seed. What comes out is a
// tape of controller inputs, the same kind a player makes. Nothing here can
// touch health, meter, position or a pose. tools/casting.mjs finds new seeds
// when a balance change turns a good fight into a dull one.
import { Fight, idle } from './fight.ts'
import type { Input } from './fight.ts'
import { Corner } from './opponent.ts'
import { counterpart, star } from './moves.ts'
import type { Identity, Playable } from './moves.ts'

export function billing(favorite: Identity): Playable {
  return favorite === 'rumi' || favorite === 'zuri'
    ? 'rumi'
    : favorite === 'veyra' || favorite === 'tara'
      ? 'veyra'
      : 'kaia'
}
// Each fighter wins her own feature. The benchmark keeps one fixed bout.
export const reels: Record<Playable | 'benchmark', number> = {
  kaia: 31796,
  elara: 31677,
  rumi: 30064,
  zuri: 37611,
  veyra: 34202,
  tara: 10270,
  benchmark: 16872,
}
export const reelLimit = 2400

export function stageBout(hero: Identity, seed: number) {
  const game = new Fight({
    hero,
    rival: counterpart(hero),
    mode: 'duel',
    difficulty: 'ace',
    rounds: 1,
    seed,
  })
  game.skipIntro()
  const corners = [new Corner('ace'), new Corner('ace')] as const
  return {
    game,
    step() {
      const inputs = game.freeze ? [idle(), idle()] : [corners[0].think(game, 0), corners[1].think(game, 1)]
      game.step(inputs[0], inputs[1])
      return inputs
    },
  }
}

export function tape(showcase = false, favorite: Identity = 'kaia'): Input[][] {
  const bout = stageBout(
    billing(showcase ? favorite : 'kaia'),
    reels[showcase && favorite !== star ? favorite : 'benchmark'],
  )
  const frames: Input[][] = []
  while (bout.game.phase === 'fight' && frames.length < reelLimit) {
    frames.push(bout.step())
    bout.game.cues.length = 0
  }
  return frames
}
