import { tape } from '../src/sim/exhibition.ts'
export { tape }
if (import.meta.main) {
  const { Fight } = await import('../src/sim/fight.ts')
  const g = new Fight({ hero: 'kaia', mode: 'duel', difficulty: 'rival', seed: 404 })
  g.skipIntro()
  const frames = tape()
  for (let i = 0; i < frames.length && g.phase === 'fight'; i++) {
    g.step(...frames[i])
    for (const c of g.cues)
      if (!['miss', 'foot'].includes(c.event))
        console.log(
          i,
          c.side === 0 ? 'Kaia ' : 'Elara',
          c.event,
          c.move ?? ' ',
          g.distance.toFixed(2),
          g.players.map((p) => p.health + '/' + p.power).join('  '),
          'rot',
          (1.57 - g.bearing).toFixed(1),
        )
    g.cues.length = 0
  }
}
