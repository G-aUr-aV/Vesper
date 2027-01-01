import { Fight, idle } from '../src/sim/fight.ts'
import { roster } from '../src/sim/moves.ts'
for (let hero of ['kaia', 'elara']) {
  for (const [name, chain] of roster[hero].routes) {
    const game = new Fight({ hero, mode: 'lab', difficulty: 'rival', seed: 1 })
    const s = game.players[0]
    let input = 0
    let seq = []
    for (let i = 0; i < 215; i++) {
      game.step({ ...idle(), buttons: i % 12 === 0 && input < chain.length ? [chain[input++]] : [] })
      while (game.cues.length) {
        const a = game.cues.pop()
        if (['strike', 'hit'].includes(a.event))
          seq.push([i, a.event, a.move, game.distance.toFixed(2)].join(' '))
      }
    }
    console.log(
      hero,
      chain,
      game.log.map((h) => h.move).join(' '),
      game.best,
      seq.length === chain.length * 2 ? '' : seq.join(', '),
    )
  }
}
for (let diff of ['rookie', 'rival', 'veteran', 'ace']) {
  for (let skill of ['none', 'spam', 'strikes', 'smart', 'walk']) {
    let w = 0,
      t = 0,
      f = 0,
      h = 0
    for (let i = 0; i < 32; i++) {
      const game = new Fight({
        hero: i % 2 === 0 ? 'kaia' : 'elara',
        mode: 'versus',
        difficulty: diff,
        seed: i,
      })
      game.skipIntro()
      const p = game.players[0]
      let a = 0
      while (game.phase === 'fight') {
        const cmd = idle()
        if (skill !== 'none') {
          const spam = skill === 'spam'
          if (game.distance > (spam ? 1 : 1.12)) cmd.x = 1
          else if (p.ready || p.canChain) {
            const chain = i % 2 === 0 ? 'ABDX' : 'ACDX'
            if (!spam && p.power >= 100) cmd.buttons = ['X']
            else if (skill === 'strikes' || skill === 'walk')
              cmd.buttons = [skill === 'strikes' ? 'D' : 'B']
            else cmd.buttons = [spam ? 'A' : chain[a++ % 3]]
          }
        }
        game.step(cmd)
      }
      if (game.result === 0) w++
      t += (3600 - game.combatClock) / 60
      h += game.scored[0]
      f += game.scored[1]
    }
    console.log(diff, skill, w, Math.round(t / 32), Math.round(h / 32), Math.round(f / 32))
  }
}
