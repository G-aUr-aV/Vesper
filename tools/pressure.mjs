import { Fight, HP, idle } from '../src/sim/fight.ts'
import { identities, counterpart, isAttack, roster } from '../src/sim/moves.ts'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'

// Same seeds, input timing and score as the 0.3 single-button exploit.
// Never feed the opponent a canned response or change combat rules for tests.
export function pressure(
  hero,
  button,
  count = 200,
  interval = 12,
  difficulty = 'ace',
  rival = counterpart(hero),
  neutral = false,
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
      // Holding forward changes B into a launcher and D into an advancing
      // strike. Also test neutral inputs, including Zuri's actual headbutt.
      const press = live && t++ % interval === 0
      const walk = !neutral || (!press && game.distance > 1)
      game.step({ ...idle(), x: walk ? 1 : 0, buttons: press ? [button] : [] })
      game.cues.length = 0
      if (live && game.phase === 'finish') {
        rounds++
        roundsWon += Number(game.result === 0)
        perfects += Number(game.players[0].health === HP && game.result === 0)
      }
    }
    assert.equal(game.phase, 'result')
    wins += Number(game.result === 0)
  }
  return { hero, rival, button, neutral, interval, difficulty, count, wins, rounds, roundsWon, perfects }
}
// One favorite string and nothing else, thrown again the moment it ends, or a few
// of them in turn. With a full bar the last key is a signature.
export function rehearsed(hero, strings, count = 4, difficulty = 'rival') {
  const list = [strings].flat()
  let wins = 0,
    matches = 0
  for (const rival of identities)
    for (let seed = 1; seed <= count; seed++) {
      const game = new Fight({ hero, rival, mode: 'versus', difficulty, seed: seed * 131 })
      let at = 0
      let turn = 0
      for (let frame = 0; game.phase !== 'result' && frame < 40000; frame++) {
        if (game.phase === 'intro') game.skipIntro()
        const p = game.players[0]
        const io = idle()
        const string = list[turn % list.length]
        if (p.ready) {
          if (at) turn++
          at = 0
          if (game.distance > 1.15) io.x = 1
          else if (!p.buffer.length) io.buttons.push(string[at++])
        } else if (isAttack(p.action) && !p.buffer.length && at < string.length && p.connected)
          io.buttons.push(string[at++])
        game.step(io)
        game.cues.length = 0
      }
      assert.equal(game.phase, 'result')
      matches++
      wins += Number(game.result === 0)
    }
  return { hero, string: list.join(' '), difficulty, matches, wins }
}
// The same few blows in the same order, one at a time, with a breath between
// them. “>” in front of a key means it is thrown walking in.
export function turns(hero, blows, count = 2, difficulty = 'ace') {
  let wins = 0,
    matches = 0
  for (const rival of identities)
    for (let seed = 1; seed <= count; seed++) {
      const game = new Fight({ hero, rival, mode: 'versus', difficulty, seed: seed * 977 })
      let next = 0,
        rest = 20
      for (let frame = 0; game.phase !== 'result' && frame < 40000; frame++) {
        if (game.phase === 'intro') game.skipIntro()
        const p = game.players[0]
        const io = idle()
        if (!p.ready) rest = 14
        else if (rest) rest--
        else if (game.distance > 1.12) io.x = 1
        else {
          const blow = blows[next++ % blows.length]
          io.buttons.push(blow.at(-1))
          io.x = blow.length > 1 ? 1 : 0
        }
        game.step(io)
        game.cues.length = 0
      }
      assert.equal(game.phase, 'result')
      matches++
      wins += Number(game.result === 0)
    }
  return { hero, blows: blows.join(' '), difficulty, matches, wins }
}
/** Low and then the mid that reaches furthest, for each of them. */
export const lowAndMid = {
  kaia: ['C', '>D'],
  elara: ['C', 'D'],
  rumi: ['C', 'D'],
  zuri: ['C', 'B'],
  veyra: ['C', 'B'],
  tara: ['C', 'B'],
}
/** The three strings that serve each of them best, for somebody who never repeats one. */
export const rotation = {
  kaia: ['AAB', 'ABC', 'ABDX'],
  elara: ['ACD', 'CDDX', 'ADABD'],
  rumi: ['AAC', 'BAD', 'CBADB'],
  zuri: ['DCD', 'CDACD', 'CDACDX'],
  veyra: ['AAB', 'BDA', 'DABCBX'],
  tara: ['AAD', 'DBCX', 'BCBADX'],
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const count = Number(process.env.N ?? 200)
  const results = []
  for (const difficulty of (process.env.LEVELS ?? 'ace').split(','))
    for (const interval of (process.env.STEPS ?? '12').split(',').map(Number))
      for (const hero of identities)
        for (const rival of process.argv.includes('all') ? identities : [counterpart(hero)])
          for (const button of 'ABCD') {
            results.push(pressure(hero, button, count, interval, difficulty, rival))
            if (button === 'B' || button === 'D')
              results.push(pressure(hero, button, count, interval, difficulty, rival, true))
          }
  console.table(results)
  for (const row of results) {
    if (row.count >= 100 && row.difficulty === 'ace')
      assert.ok(row.wins < row.count * 0.42, JSON.stringify(row))
  }
  const strings = ['rival', 'veteran', 'ace'].flatMap((level) =>
    identities.flatMap((hero) =>
      roster[hero].routes
        .map(([, s]) => s)
        .filter((s) => s.length > 3)
        .map((s) => rehearsed(hero, s, Math.ceil(count / 50), level)),
    ),
  )
  console.table(strings)
  // Going round three strings on the first frame, without ever defending, is enough
  // for a rival. It loses more than it wins to a veteran, and nearly always to an ace.
  const rounds = ['rival', 'veteran', 'ace'].flatMap((level) =>
    identities.map((hero) => rehearsed(hero, rotation[hero], Math.ceil(count / 50), level)),
  )
  console.table(rounds)
  for (const row of rounds)
    if (row.matches >= 24 && row.difficulty !== 'rival')
      assert.ok(row.wins < row.matches * (row.difficulty === 'ace' ? 0.2 : 0.5), JSON.stringify(row))
  const pairs = ['rival', 'veteran', 'ace'].flatMap((level) =>
    identities.map((hero) => turns(hero, lowAndMid[hero], Math.ceil(count / 25), level)),
  )
  console.table(pairs)
  // A rival is where people learn, so she catches on to this a little later.
  for (const row of pairs)
    assert.ok(row.wins < row.matches * (row.difficulty === 'rival' ? 0.5 : 0.34), JSON.stringify(row))
  for (const row of strings)
    if (row.matches >= 24) assert.ok(row.wins < row.matches * 0.5, JSON.stringify(row))
}
