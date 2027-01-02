import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { availableParallelism } from 'node:os'
import { billing, reelLimit, stageBout } from '../src/sim/exhibition.ts'
import { identities, moves, roster, inFlight } from '../src/sim/moves.ts'

// Watches thousands of Ace matches and keeps the ones worth showing. Paste
// the best seed for each fighter into reels in src/sim/exhibition.ts.
//   node tools/casting.mjs            every feature and the benchmark
//   N=20000 node tools/casting.mjs zuri benchmark
export function review(favorite, seed) {
  const benchmark = favorite === 'benchmark'
  const hero = benchmark ? 'kaia' : billing(favorite)
  const { game: g, step } = stageBout(hero, seed)
  const seen = {},
    landed = new Set(),
    arts = [0, 0]
  let frames = 0,
    leads = 0,
    leader = -1,
    quiet = 0,
    lull = 0
  while (g.phase === 'fight' && frames++ < reelLimit) {
    step()
    quiet++
    for (const c of g.cues) {
      seen[c.event] = (seen[c.event] ?? 0) + 1
      if (c.event === 'ultimate') arts[c.side]++
      if (['hit', 'block', 'evade', 'parry', 'ultimate'].includes(c.event)) {
        lull = Math.max(lull, quiet)
        quiet = 0
      }
    }
    g.cues.length = 0
    const gap = g.players[0].health - g.players[1].health
    const now = Math.abs(gap) < 96 ? leader : gap > 0 ? 0 : 1
    if (now !== leader) {
      if (leader >= 0) leads++
      leader = now
    }
  }
  for (const h of g.log) if (!h.blocked) landed.add(h.move)
  if (!g.finishKO || g.result === null) return null
  const winner = g.players[g.result]
  if (benchmark) {
    const needs = ['smash', 'wheel', 'upper', 'lift']
    if (g.result !== 0 || needs.some((m) => !landed.has(m))) return null
    if (!seen.evade || !g.log.some((h) => h.blocked) || ![...landed].some(inFlight)) return null
    return { seed, frames, score: landed.size * 4 + (seen.surge ?? 0) * 3 - Math.abs(frames - 1100) / 12 }
  }
  if (winner.id !== favorite || !arts[0] || !arts[1]) return null
  // Every demo shows an escape, a surge or a crumple, and real defence.
  if (
    !seen.burst ||
    !(seen.surge || seen.crumple) ||
    !(seen.parry || seen.perfect) ||
    !(seen.roll || seen.evade)
  )
    return null
  // It is close to the end, and the last blow is a big one.
  const last = g.log.at(-1)
  if (moves[last.move].power <= 100 || winner.health >= 300) return null
  const some = (key, worth, cap = 2) => Math.min(seen[key] ?? 0, cap) * worth
  const score =
    landed.size * 2.4 +
    some('surge', 5, 3) +
    some('burst', 7, 1) +
    some('crumple', 9, 1) +
    some('rim', 12, 1) +
    some('parry', 5, 2) +
    some('evade', 1.5, 4) +
    some('roll', 3, 1) +
    some('armor', 4, 1) +
    some('break', 4, 1) +
    leads * 7 +
    (landed.has(roster[favorite].rush) ? 6 : 0) +
    (landed.has('clinch') ? 4 : 0) +
    ([...landed].some(inFlight) ? 5 : 0) +
    (arts[g.result] && last.move === roster[favorite].moves.X ? 22 : 0) -
    winner.health / 38 -
    Math.max(0, lull - 110) / 4 -
    Math.abs(frames - 1500) / 32
  return { seed, frames, score, health: winner.health, leads, lull, last: last.move, ...seen }
}
if (!isMainThread) {
  const { favorite, from, to } = workerData
  const best = []
  for (let seed = from; seed < to; seed++) {
    const r = review(favorite, seed)
    if (r) best.push(r)
  }
  parentPort.postMessage(best.sort((a, b) => b.score - a.score).slice(0, 8))
} else if (import.meta.main) {
  const wanted = process.argv.slice(2)
  const count = Number(process.env.N ?? 6000)
  for (const favorite of wanted.length ? wanted : [...identities, 'benchmark']) {
    const lanes = Math.min(4, availableParallelism())
    const found = await Promise.all(
      Array.from(
        { length: lanes },
        (_, i) =>
          new Promise((done, fail) => {
            const from = 1 + Math.floor((i * count) / lanes)
            const to = 1 + Math.floor(((i + 1) * count) / lanes)
            const w = new Worker(new URL(import.meta.url), { workerData: { favorite, from, to } })
            w.on('message', done)
            w.on('error', fail)
          }),
      ),
    )
    const [top, ...rest] = found.flat().sort((a, b) => b.score - a.score)
    console.log(
      favorite,
      top ? JSON.stringify(top) : 'no match found',
      'then',
      rest
        .slice(0, 7)
        .map((r) => r.seed)
        .join(' '),
    )
  }
}
