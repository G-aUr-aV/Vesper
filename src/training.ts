import { idle } from './sim/fight.ts'
import type { Fight, Input } from './sim/fight.ts'
import { fells, guardStun, inFlight, intercept, launches, moves, roster } from './sim/moves.ts'
import type { Button, Identity, Playable, Strike } from './sim/moves.ts'
export type Drill = [string, string]
export function drills(id: Identity): Drill[] {
  const f = roster[id]
  return [
    [...f.routes[0]],
    [moves[f.airKick].name, '^D'],
    ['Air juggle', '>BA'],
    ...f.routes.slice(1).map(([n, s]): Drill => [n, s]),
    ['Air link', '^AD'],
    [moves[f.rush].name, '>>D'],
    ['Surge', 'D>>' + f.routes[0][1]],
    [f.throwName, 'GA'],
    [f.ultimate, 'GX'],
    [f.special, 'X'],
  ]
}
export function demonstrate(route: string, frame: number): Input {
  const input = idle()
  const tap = (b: Button) => input.buttons.push(b)
  const t = frame - 14
  if (t < 0) return input
  if (route === 'X') {
    if (frame === signalFrame + 2) tap('X')
  } else if (route.startsWith('^')) {
    if (t === 0) input.jump = true
    if (t === 4) tap(route[1] as Button)
    if (t === 14 && route === '^AD') tap('D')
  } else if (route === '>>D') {
    if (t === 0) {
      input.x = 1
      input.dash = true
    }
    if (t === 6) tap('D')
  } else if (route.startsWith('D>>')) {
    // Dash as the strike connects, then press on with a full string.
    if (t === 0) tap('D')
    if (t === 20) {
      input.x = 1
      input.dash = true
    }
    const n = (t - 33) / 13
    if (n >= 0 && Number.isInteger(n) && route[n + 3]) tap(route[n + 3] as Button)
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
  route === 'X'
    ? 166
    : route === 'GX'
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
      f.forward,
      f.rush,
      ...Object.values(f.back),
      'clinch',
      'hammer',
      f.airKick,
    ]),
  )
}
// What a strike leaves her with once it has landed: how many frames sooner than
// her rival she can act, or what became of the rival.
export function outcome(s: Strike) {
  const m = moves[s]
  const rest = m.end - m.start
  return {
    guarded: s === 'sunder' ? 'Breaks' : guardStun(s) - rest,
    clean: launches(s) ? 'Launch' : fells(s) ? 'Down' : m.stun - rest,
  }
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
// Normal controls on both sides. Align the incoming contact to one beat
// regardless of which opponent the player picked on the title screen.
export const lessons: Record<Playable, string> = {
  kaia: 'Beat low guard',
  elara: 'Catch step',
  rumi: 'Slip high',
  zuri: 'Vault low',
  veyra: 'Catch mid',
  tara: 'Break guard',
}
// These five ticks all yield a real intercept across every matchup.
// Stretch only the response window in the drill. Combat runs at its usual
// speed as soon as the player commits, without delaying or moving an input.
export const signalFrame = 75
export const signalEnd = 80
export function partnerInput(hero: Identity, rival: Identity, frame: number) {
  const pad = idle(),
    f = roster[rival]
  if (hero === 'kaia' || hero === 'tara') {
    pad.block = frame >= 68
    if (pad.block && hero === 'kaia') pad.z = -1
  } else if (hero === 'elara') {
    if (frame === 94) {
      pad.dash = true
      pad.z = 0.66
    }
  } else {
    const key = hero === 'zuri' ? 'C' : hero === 'rumi' ? 'A' : 'B'
    const incoming = key === 'B' ? f.launcher : f.moves[key]
    if (frame === 84 - moves[incoming].start) {
      if (key === 'B') pad.x = -1
      pad.buttons.push(key)
    }
  }
  return pad
}

export class Practice {
  history: { keys: string; tick: number }[] = []
  frame = 0
  show = false
  demo = ''
  lastGuard = false
  lastDir = ''
  completed = false
  attempted = -1
  chord = false
  defended = false
  get listening() {
    return this.attempted < 0 && this.frame >= signalFrame && this.frame < signalEnd
  }
  get speed() {
    return this.demo ? 0.5 : this.listening ? 0.25 : 1
  }
  // Credit requires the actual evade, catch or break and a connected
  // signature. An early attack or a full cinematic cannot clear this lesson.
  signature(g: Fight, input: Input) {
    const [p, q] = g.players
    const t = this.frame++
    const first = g.cues.length
    const before = q.action,
      low = q.guardLow
    if (this.attempted < 0 && input.buttons.includes('X')) {
      this.attempted = t
      this.chord = input.block
    }
    g.step(input, partnerInput(p.id, q.id, t))
    if (this.chord || this.attempted < signalFrame || this.attempted >= signalEnd || this.completed) return
    for (let i = first; i < g.cues.length; i++) {
      const c = g.cues[i]
      if (c.side !== 0) continue
      if (c.event === 'evade' && c.move && intercept(p.action, p.tick, c.move)) this.defended = true
      if (c.event === 'parry' && p.action === 'mirror') this.defended = true
      if (c.move !== roster[p.id].moves.X || p.chain !== 'X' || g.sequence) continue
      if (c.event === 'shatter' && p.id === 'tara') this.completed = true
      if (c.event !== 'hit') continue
      if (p.id === 'kaia') this.completed = before === 'guard' && low
      else if (p.id === 'elara') this.completed = before === 'step'
      else this.completed = this.defended
    }
  }
  get prompt() {
    if (this.completed) return 'Cleared'
    if (this.frame < signalFrame - 40) return 'Ready'
    if (this.frame < signalFrame - 20) return '2'
    if (this.frame < signalFrame) return '1'
    if (this.listening) return 'Now!'
    if (this.frame < 110) return '…'
    if (this.chord) return 'No guard'
    if (this.attempted < 0 || (this.attempted >= signalFrame && this.attempted < signalEnd))
      return 'Try again'
    return this.attempted < signalFrame ? 'Too early' : 'Too late'
  }
  reset() {
    this.history = []
    this.lastGuard = false
    this.lastDir = ''
    this.frame = 0
    this.attempted = -1
    this.chord = false
    this.defended = false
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
