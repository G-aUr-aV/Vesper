import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'
import { availableParallelism } from 'node:os'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'

// Every fighter against every fighter, from both seats, with the same CPU on
// each side. Use it before and after a balance change. Seeds are fixed, so two
// runs of the same rules always print the same table.
//   node tools/matchups.mjs            all four levels, 100 matches a pairing
//   N=300 node tools/matchups.mjs ace  one level, more matches
//   SRC=../old/src node tools/matchups.mjs  compare another checkout
const source = resolve(process.env.SRC ?? 'src')
const load = (file) => import(pathToFileURL(`${source}/sim/${file}.ts`).href)

async function play({ level, hero, count }) {
  const { Fight, idle } = await load('fight')
  const { Corner } = await load('opponent')
  const { identities } = await load('moves')
  const wins = {},
    events = {},
    damage = {}
  let ticks = 0,
    rounds = 0,
    knockouts = 0,
    longest = 0,
    close = 0
  for (const rival of identities) {
    wins[rival] = 0
    for (let seed = 1; seed <= count; seed++) {
      const g = new Fight({
        hero,
        rival,
        mode: 'duel',
        difficulty: level,
        seed: Math.imul(seed, 7919) >>> 0,
      })
      const corners = [new Corner(level), new Corner(level)]
      for (let frame = 0; g.phase !== 'result' && frame < 60000; frame++) {
        if (g.phase === 'intro') {
          g.skipIntro()
          corners.forEach((c) => c.reset())
        }
        const live = g.phase === 'fight'
        const inputs = corners.map((c, side) => (live && !g.freeze ? c.think(g, side) : idle()))
        g.step(...inputs)
        if (live) ticks++
        if (live && g.phase === 'finish') {
          rounds++
          knockouts += Number(g.finishKO)
          const winner = g.players[g.result ?? 0]
          close += Number(winner.health < 250)
        }
        for (const cue of g.cues) {
          events[cue.event] = (events[cue.event] ?? 0) + 1
          if (cue.event === 'hit' && cue.side === 0) {
            const row = (damage[cue.move] ??= [0, 0])
            row[0]++
            row[1] += cue.amount
          }
        }
        g.cues.length = 0
        longest = Math.max(longest, g.best)
      }
      if (g.result === 0) wins[rival]++
    }
  }
  return { level, hero, count, wins, events, damage, ticks, rounds, knockouts, longest, close }
}

if (!isMainThread) {
  parentPort.on('message', async (job) => parentPort.postMessage(await play(job)))
} else {
  const { identities } = await load('moves')
  const all = ['ace', 'veteran', 'rival', 'rookie']
  const levels = process.argv.slice(2).filter((a) => all.includes(a))
  const count = Number(process.env.N ?? 100)
  const jobs = (levels.length ? levels : all).flatMap((level) =>
    identities.map((hero) => ({ level, hero, count })),
  )
  const done = []
  await Promise.all(
    Array.from(
      { length: Math.min(availableParallelism(), jobs.length) },
      () =>
        new Promise((finish, fail) => {
          const worker = new Worker(new URL(import.meta.url), { workerData })
          const next = () => {
            const job = jobs.shift()
            if (job) worker.postMessage(job)
            else worker.terminate().then(finish)
          }
          worker.on('message', (row) => (done.push(row), next()))
          worker.on('error', fail)
          next()
        }),
    ),
  )
  for (const level of new Set(done.map((r) => r.level))) {
    const rows = Object.fromEntries(
      identities.map((id) => [id, done.find((r) => r.level === level && r.hero === id)]),
    )
    const pct = (v) => Math.round(v * 1000) / 10
    // Average both seats so a side advantage cannot hide inside a matchup.
    const rate = (a, b) => (rows[a].wins[b] + count - rows[b].wins[a]) / (2 * count)
    const table = {}
    for (const a of identities) {
      table[a] = {}
      for (const b of identities) table[a][b] = a === b ? '·' : pct(rate(a, b))
      const others = identities.filter((b) => b !== a)
      table[a].overall = pct(others.reduce((v, b) => v + rate(a, b), 0) / others.length)
    }
    console.log(`\n${level} · ${count * 36} matches · win %`)
    console.table(table)
    const sum = (key) => identities.reduce((v, id) => v + rows[id][key], 0)
    const rounds = sum('rounds')
    const left = identities.reduce((v, id) => v + identities.reduce((n, b) => n + rows[id].wins[b], 0), 0)
    console.log({
      roundSeconds: +(sum('ticks') / rounds / 60).toFixed(1),
      knockouts: pct(sum('knockouts') / rounds),
      closeRounds: pct(sum('close') / rounds),
      leftSeat: pct(left / (count * 36)),
      longestCombo: Math.max(...identities.map((id) => rows[id].longest)),
    })
    if (process.argv.includes('events')) {
      const total = {}
      for (const id of identities)
        for (const [k, v] of Object.entries(rows[id].events)) total[k] = (total[k] ?? 0) + v
      console.log(
        'per round',
        Object.fromEntries(Object.entries(total).map(([k, v]) => [k, +(v / rounds).toFixed(2)])),
      )
    }
    if (process.argv.includes('moves'))
      for (const id of identities) {
        const r = rows[id]
        const all = Object.values(r.damage).reduce((v, [, d]) => v + d, 0)
        const list = Object.entries(r.damage)
          .sort((a, b) => b[1][1] - a[1][1])
          .map(([k, [n, d]]) => `${k} ${(n / r.rounds).toFixed(1)}×${Math.round(d / n)} ${pct(d / all)}%`)
        console.log(id.padEnd(6), list.join(' · '))
      }
  }
}
