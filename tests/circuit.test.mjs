import test from 'node:test'
import assert from 'node:assert/strict'
import { identities, finales, isAttack, moves, roster, star } from '../src/sim/moves.ts'
import { Fight, HP, idle } from '../src/sim/fight.ts'
import {
  drills,
  demonstrate,
  duration,
  outcome,
  techniques,
  Practice,
  stats,
  signalFrame,
  signalEnd,
} from '../src/training.ts'
import {
  begin,
  MEND,
  bout,
  Progress,
  readCareer,
  careerKey,
  coatReady,
  dyeReady,
  charmReady,
  crowned,
} from '../src/progress.ts'
import { crown, venues } from '../src/arenas.ts'
test('all 84 demonstrations score through the normal input buffer with no health edits', () => {
  for (const hero of identities) {
    assert.equal(drills(hero).length, 14)
    for (const [name, route] of drills(hero)) {
      const g = new Fight({ hero, mode: 'lab', difficulty: 'rookie', seed: 2026 })
      const lab = new Practice()
      for (let i = 0; i < duration(route); i++) {
        const cmd = demonstrate(route, i)
        lab.record(cmd, g.beat)
        if (route === 'X') lab.signature(g, cmd)
        else g.step(cmd)
      }
      if (route === 'X') {
        assert.ok(lab.completed, hero + ' failed the signature')
        assert.equal(g.log.at(-1).side, 0)
        assert.equal(g.log.at(-1).chain, 'X')
        assert.ok(g.log.at(-1).damage > 0)
        continue
      }
      assert.ok(g.log.every((h) => h.damage > 0))
      const hits =
        route === 'GX'
          ? finales[hero].length + 1
          : route.replaceAll('>', '').length - Number(['G', '^'].includes(route[0]))
      assert.equal(g.log.length, hits, hero + ' ' + name)
      assert.equal(g.best, hits, hero + ' ' + name)
      if (/^[ABCDX]+$/.test(route)) assert.equal(g.log.at(-1).chain, route)
      if (route === '>>D') assert.equal(g.log[0].move, roster[hero].rush)
      // The surge is paid for and the string after it still counts as one combo.
      if (route.startsWith('D>>')) assert.equal(g.log.at(-1).chain, route.slice(3))
      assert.equal(
        stats(g).total,
        g.log.reduce((n, h) => n + h.damage, 0),
      )
      assert.ok(lab.history.length)
      assert.equal(g.sequence, null)
    }
  }
})
test('arcade visits five arenas and the evening star, and awards a clear exactly once, existing progress survives reload', (t) => {
  const values = new Map()
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: (k) => values.get(k), setItem: (k, v) => values.set(k, v) },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
  const progress = new Progress()
  progress.run = begin('arcade', 'elara', 'rival')
  const maps = new Set()
  for (let i = 0; i < 6; i++) {
    progress.start()
    const next = bout(progress.run)
    maps.add(next.arena)
    assert.equal(next.options.rival === star, i === 5)
    const g = new Fight(next.options)
    // The first two stops are one round each. After that she has to do it twice.
    const rounds = i < 2 ? 1 : 2
    assert.equal(g.options.rounds, rounds)
    for (let r = 0; r < rounds; r++) {
      g.skipIntro()
      g.players[1].health = 1
      g.combatClock = 1
      for (let j = 0; j < 180 && g.phase !== 'intro'; j++) g.step(idle())
    }
    assert.equal(g.phase, 'result')
    progress.finish(g)
    progress.finish(g)
    assert.equal(progress.run.stage, i + 1)
  }
  assert.deepEqual(maps, new Set([...venues, crown]))
  assert.equal(progress.run.cleared, true)
  assert.ok(progress.rewards.includes('Vesper') && progress.rewards.includes('Evenfall'))
  const saved = readCareer()
  assert.equal(saved.wins, 6)
  assert.equal(saved.arcade, 1)
  assert.ok(crowned(saved))
  assert.ok(charmReady(saved) && coatReady(saved))
  assert.equal(progress.drill('kaia', 'AAB'), true)
  assert.equal(progress.drill('kaia', 'AAB'), false)
  assert.deepEqual(readCareer().drills, ['kaia:AAB'])
  values.set(
    careerKey,
    JSON.stringify({ xp: -29, drills: ['<svg>'], look: { kaia: { coat: true, dye: -3 } } }),
  )
  assert.deepEqual(readCareer().look.kaia, { coat: false, charm: false, dye: 0 })
  assert.deepEqual(readCareer().drills, [])
})
test('Survival carries health and power only on wins, heals to cap and records the longest run', () => {
  const p = new Progress()
  p.run = begin('survival', 'kaia', 'ace')
  for (const [win, hp, next] of [
    [true, 340, 340 + MEND],
    [true, HP - 48, HP],
    [true, 517, 517 + MEND],
    [false, 0, 517 + MEND],
  ]) {
    p.start()
    const g = new Fight(bout(p.run).options)
    assert.equal(g.players[0].health, p.run.hp)
    g.phase = 'result'
    g.result = win ? 0 : 1
    g.players[0].health = hp
    g.players[0].power = 61
    p.finish(g)
    assert.equal(p.run.hp, next)
    assert.equal(p.run.meter, 61)
  }
  assert.equal(p.career.survival, 3)
  assert.ok(dyeReady(p.career, 3))
  assert.ok(p.run.out)
})
test('between-bout saves keep fighters and modes separate, validate data and close a lost Survival run', (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const values = new Map()
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k) => values.get(k),
      setItem: (k, v) => values.set(k, v),
    },
  })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original)
    else delete globalThis.localStorage
  })
  const stage = (p, win = true) => {
    p.start()
    const g = new Fight(bout(p.run).options)
    g.phase = 'result'
    g.players[0].health = 422
    g.players[0].power = 76
    g.result = win ? 0 : 1
    p.finish(g)
  }
  let p = new Progress()
  p.run = begin('arcade', 'kaia', 'rookie')
  stage(p)
  stage(p)
  stage(p, false)
  p.run = begin('survival', 'elara', 'ace')
  stage(p)
  p = new Progress()
  assert.equal(p.resume('arcade', 'elara'), null)
  assert.equal(p.resume('survival', 'kaia'), null)
  assert.deepEqual(p.resume('arcade', 'kaia'), { ...begin('arcade', 'kaia', 'rookie'), stage: 2 })
  const streak = p.resume('survival', 'elara')
  assert.deepEqual(streak, { ...begin('survival', 'elara', 'ace'), stage: 1, hp: 422 + MEND, meter: 76 })
  streak.hp = 1
  assert.equal(p.resume('survival', 'elara').hp, 422 + MEND)
  p.run = streak
  stage(p, false)
  assert.equal(new Progress().resume('survival', 'elara'), null)
  const c = JSON.parse(values.get(careerKey))
  c.runs['arcade:kaia'].stage = 6
  c.runs['survival:elara'] = { stage: 4383, hp: -66, meter: 107, level: 'bad' }
  values.set(careerKey, JSON.stringify(c))
  assert.deepEqual(readCareer().runs, {})
})
test('training rewards only announce new unlocks once per challenge', () => {
  const p = new Progress()
  p.start()
  for (const route of ['AAB', '^D', '>BA']) p.drill('kaia', route)
  assert.ok(p.rewards.includes('Headpieces'))
  p.drill('kaia', 'ABD')
  assert.deepEqual(p.rewards, [])
})
test('signature trials cover every opponent and reject a premature, late or wrong input', () => {
  for (const hero of identities)
    for (const rival of identities) {
      for (const [tick, key, block, expected] of [
        ...Array.from({ length: signalEnd - signalFrame }, (_, i) => [signalFrame + i, 'X', false, true]),
        [signalFrame - 1, 'X', false, false],
        [signalEnd, 'X', false, false],
        [39, 'X', false, false],
        [94, 'X', false, false],
        [77, 'A', false, false],
        [77, 'X', true, false],
      ]) {
        const lab = new Practice()
        const g = new Fight({ hero, rival, mode: 'lab', difficulty: 'rookie', seed: 15, bot: 'spar' })
        for (let i = 0; i < duration('X'); i++) {
          const cmd = idle()
          if (i === tick) {
            cmd.buttons.push(key)
            cmd.block = block
            assert.equal(lab.prompt === 'Now!', tick >= signalFrame && tick < signalEnd)
          }
          lab.signature(g, cmd)
          g.cues.length = 0
        }
        assert.equal(lab.completed, expected, [hero, rival, tick, key, block].join(' '))
      }
    }
})

test('the timing table in the lab says what the fight really does', () => {
  const press = { A: [0, -1], B: [0, 1], C: [0, -1], D: [0, 1, -1] }
  for (const hero of identities) {
    const seen = new Set()
    for (const [button, leans] of Object.entries(press))
      for (const x of leans)
        for (const guard of [false, true]) {
          const g = new Fight({ hero, rival: 'elara', mode: 'duel', difficulty: 'rival', seed: 2 })
          g.skipIntro()
          const [p, q] = g.players
          p.x = -0.46
          q.x = 0.46
          g.cues.length = 0
          let move,
            contact = 0,
            free = [0, 0]
          for (let t = 1; t < 200 && !(free[0] && free[1]); t++) {
            const low = move && moves[move].level === 'low'
            g.step(
              { ...idle(), buttons: t === 1 ? [button] : [], x: t === 1 ? x : 0 },
              { ...idle(), block: guard, z: guard && low ? -1 : 0 },
            )
            if (!move && isAttack(p.action)) move = p.action
            if (g.log.length) contact ||= g.beat
            if (contact) [p, q].forEach((f, i) => (free[i] ||= f.ready ? g.beat : 0))
          }
          assert.ok(contact, `${hero} ${move} never touched`)
          assert.ok(techniques(hero).includes(move), move)
          const { clean, guarded } = outcome(move)
          const lead = free[1] - free[0]
          if (guard) assert.equal(lead, guarded, `${hero} ${move} on guard`)
          else if (typeof clean === 'number' && !g.log[0].counter)
            assert.ok(Math.abs(lead - clean) <= 2, `${hero} ${move} on hit: ${lead}, not ${clean}`)
          else assert.ok(['Launch', 'Down'].includes(clean), move)
          seen.add(move)
        }
    assert.ok(seen.size >= 7, hero)
  }
})
