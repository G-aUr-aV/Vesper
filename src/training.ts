import { idle } from './sim/fight.ts'
import type { Fight, Input } from './sim/fight.ts'
import { inFlight, moves, roster } from './sim/moves.ts'
import type { Button, Identity, Strike } from './sim/moves.ts'
export type Drill = [string, string]
export function drills(id: Identity): Drill[] {
  const f = roster[id]
  return [
    [...f.routes[0]],
    [moves[f.airKick].name, '^D'],
    ['Air juggle', '>BA'],
    ...f.routes.slice(1).map(([n, s]): Drill => [n, s]),
    ['Air link', '^AD'],
    [f.throwName, 'GA'],
    [f.ultimate, 'GX'],
  ]
}
export function demonstrate(route: string, frame: number): Input {
  const input = idle()
  const tap = (b: Button) => input.buttons.push(b)
  const t = frame - 14
  if (t < 0) return input
  if (route.startsWith('^')) {
    if (t === 0) input.jump = true
    if (t === 4) tap(route[1] as Button)
    if (t === 14 && route === '^AD') tap('D')
  } else if (route === '>BA') {
    if (t === 0) {
      input.x = 1
      tap('B')
    }
    if (t === 18) tap('A')
  } else if (route.startsWith('G')) {
    if (t === 0) {
      input.block = true
      tap(route[1] as Button)
    }
  } else if (t % 13 === 0 && route[t / 13]) tap(route[t / 13] as Button)
  return input
}
export const duration = (route: string) =>
  route === 'GX'
    ? 172
    : route === 'GA'
      ? 91
      : route.startsWith('^') || route.startsWith('>')
        ? 82
        : route.length * 21 + 56
export function command(route: string, frame: number) {
  return frame < duration(route) ? demonstrate(route, frame) : undefined
}
export function techniques(hero: Identity): Strike[] {
  const f = roster[hero]
  return Array.from(
    new Set<Strike>([
      ...Object.values(f.moves),
      f.launcher,
      ...Object.values(f.chain),
      'hook',
      'push',
      'sweep',
      'clinch',
      'hammer',
      f.airKick,
    ]),
  )
}
export function stats(g: Fight) {
  const my = g.log.filter((h) => h.side === 0)
  const last = my.at(-1)
  const m = last ? moves[last.move] : null
  const desc =
    last?.defense ??
    (last?.blocked
      ? 'Blocked'
      : last?.punish
        ? 'Punish'
        : last?.counter
          ? 'Counter'
          : last && inFlight(last.move)
            ? 'Air'
            : 'Hit')
  return {
    name:
      last && m
        ? (last.move === 'clinch' ? roster[g.players[0].id].throwName : m.name) + ' · ' + desc
        : 'Awaiting first hit',
    damage: last?.damage ?? 0,
    total: g.scored[0],
    best: g.best,
    frame: m ? `${m.start} / ${m.active} / ${m.end - m.start - m.active}` : '—',
  }
}
export class Practice {
  history: { keys: string; tick: number }[] = []
  frame = 0
  show = false
  demo = ''
  lastGuard = false
  lastDir = ''
  completed = false
  reset() {
    this.history = []
    this.lastGuard = false
    this.lastDir = ''
    this.frame = 0
    this.completed = false
    this.demo = ''
  }
  record(input: Input, tick: number) {
    const x = input.x > 0.5 ? '→' : input.x < -0.5 ? '←' : ''
    const dir = (input.z < -0.4 ? '↓' : input.z > 0.4 ? '↑' : '') + x
    const hit = input.buttons.join('')
    const action = hit || input.jump || input.dash || (!this.lastGuard && input.block)
    let keys = ''
    if (action || dir !== this.lastDir) keys += dir
    if (input.block && action) keys += 'G'
    if (input.dash) keys += '!'
    if (input.jump) keys += '^'
    keys += hit
    this.lastGuard = input.block
    this.lastDir = dir
    if (!keys) return
    this.history.push({ keys, tick })
    if (this.history.length > 14) this.history.shift()
  }
}
