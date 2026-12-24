// Synthetic, single-process CPU/packet budget. No renderer, sockets or wall-clock pacing.
import { Rollback } from '../src/net/rollback.ts'
import { idle } from '../src/sim/fight.ts'
import { performance } from 'node:perf_hooks'
import { existsSync } from 'node:fs'
const binary = existsSync('src/net/channel.ts') ? await import('../src/net/channel.ts') : null
const measure = (late) => {
  let bytes = 0,
    ticks = 0,
    rolls = 0
  const start = performance.now()
  for (let k = 0; k < 16; k++) {
    const game = new Rollback('rumi', 0)
    const queue = []
    for (let frame = 0; frame < 1700 && !game.done; frame++) {
      game.advance(() => ({ ...idle(), x: Math.sin(frame * 0.05), buttons: frame % 15 === 0 ? ['D'] : [] }))
      game.takeCues()
      const packet = game.packet()
      const data = binary ? binary.pack(packet, frame, 1) : JSON.stringify(packet)
      bytes += binary ? data.byteLength : data.length
      queue.push(data)
      if (queue.length > late) {
        const first = queue.shift()
        game.receive(binary ? binary.unpack(first) : JSON.parse(first))
      }
      ticks++
    }
    rolls += game.rollbacks
  }
  return {
    microseconds: +(((performance.now() - start) * 1000) / ticks).toFixed(2),
    bytes: +(bytes / ticks).toFixed(1),
    ticks,
    rolls,
  }
}
for (const lag of [0, 4]) {
  measure(lag)
  const runs = Array.from({ length: 5 }, () => measure(lag)).sort((a, b) => a.microseconds - b.microseconds)
  console.log('Delayed packets', lag, runs[2], 'range', runs[0].microseconds, runs[4].microseconds)
}
