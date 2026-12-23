import { Fight, idle } from '../src/sim/fight.ts'
import { identities, counterpart } from '../src/sim/moves.ts'
import assert from 'node:assert/strict'

// Same seeds, input timing and score as the 0.3 single-button exploit.
// Never feed the opponent a canned response or change combat rules for tests.
export function pressure(
  hero,
  button,
  count = 200,
  interval = 12,
  difficulty = 'ace',
  rival = counterpart(hero),
) {
  let wins = 0,
    rounds = 0,
    roundsWon = 0,
    perfects = 0
  for (let seed = 1; seed <= count; seed++) {
    const game = new Fight({ hero, rival, mode: 'versus', difficulty, seed })
    let t = 0,
      frame = 0
    while (game.phase !== 'result' && frame++ < 20000) {
      if (game.phase === 'intro') {
        game.skipIntro()
        t = 0
      }
      const live = game.phase === 'fight'
      game.step({ ...idle(), x: 1, buttons: live && t++ % interval === 0 ? [button] : [] })
      game.cues.length = 0
      if (live && game.phase === 'finish') {
        rounds++
        roundsWon += Number(game.result === 0)
        perfects += Number(game.players[0].health === 1000 && game.result === 0)
      }
    }
    assert.equal(game.phase, 'result')
    wins += Number(game.result === 0)
  }
  return { hero, rival, button, interval, difficulty, count, wins, rounds, roundsWon, perfects }
}
const count = Number(process.env.N ?? 200)
const results = []
for (const difficulty of (process.env.LEVELS ?? 'ace').split(','))
  for (const interval of (process.env.STEPS ?? '12').split(',').map(Number))
    for (const hero of identities)
      for (const rival of process.argv.includes('all') ? identities : [counterpart(hero)])
        for (const button of 'ABCD')
          results.push(pressure(hero, button, count, interval, difficulty, rival))
console.table(results)
for (const row of results) {
  if (row.count >= 100 && row.difficulty === 'ace')
    assert.ok(row.wins < row.count * 0.42, JSON.stringify(row))
}
