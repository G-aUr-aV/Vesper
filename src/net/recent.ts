import { reasons } from './diagnostics.ts'
import type { Summary } from './diagnostics.ts'
import type { LobbyData } from './protocol.ts'
import { arenas } from '../arenas.ts'
import { roster } from '../sim/moves.ts'

export const routeLine = (s: Summary) =>
  s.startedDirect
    ? s.endedDirect
      ? 'Direct'
      : 'Direct → Relay at ' + (s.switchedMs / 1000).toFixed(1) + 's'
    : 'Relay'
export const receipt = (room: LobbyData, s: Summary) => {
  const loss = s.packets + s.missing
  return [
    routeLine(s) + (s.reason === 'none' ? '' : ' · ' + reasons[s.reason]),
    ...(s.avgPing
      ? ['Direct · ' + s.avgPing + ' ms avg · ' + s.p95Ping + ' ms p95 · ' + s.jitter + ' ms jitter']
      : []),
    ...(loss
      ? ['Est. loss ' + ((s.missing * 100) / loss).toFixed(1) + '% · ' + s.maxGap + ' ms longest gap']
      : []),
    ...(s.startedDirect
      ? [
          'Send gap ' +
            s.maxSendGap +
            ' ms · Peak queue ' +
            s.peakQueued +
            ' B' +
            (s.iceSamples ? ' · ICE peak ' + s.maxIceMs + ' ms' : ''),
        ]
      : []),
    ...(s.relayPing ? ['Relay · ' + s.relayPing + ' ms avg'] : []),
    s.rollbacks + ' rollbacks · ' + s.depth + ' ticks deepest · ' + s.waitMs + ' ms waiting',
    'Input delay ' + s.minDelay + '–' + s.maxDelay + ' ticks · ' + s.late + ' late inputs',
    ...(s.fps
      ? [
          s.fps + ' FPS · ' + s.lowFps + ' FPS 1% low',
          s.slowFrames +
            (s.slowFrames === 1 ? ' frame' : ' frames') +
            ' over 25 ms · Worst ' +
            s.worstFrame +
            ' ms',
          s.backend + ' · ' + s.width + ' × ' + s.height + ' · ' + s.quality,
        ]
      : []),
    'Match ' + room.trace,
  ]
}
const key = 'vesper.recent.v1'
type Entry = { time: number; title: string; lines: string[] }
export function recent(): Entry[] {
  try {
    const value = localStorage.getItem(key)
    if (!value) return []
    const items: Entry[] = JSON.parse(value)
    const fresh = items
      .filter(
        (e) =>
          Number.isFinite(e.time) &&
          Date.now() - e.time < 604800000 &&
          typeof e.title === 'string' &&
          Array.isArray(e.lines) &&
          e.lines.every((s) => typeof s === 'string'),
      )
      .slice(0, 8)
    if (fresh.length !== items.length) localStorage.setItem(key, JSON.stringify(fresh))
    return fresh
  } catch {
    return []
  }
}
export function remember(room: LobbyData, s: Summary) {
  const title = [
    roster[room.hero].name + ' vs ' + roster[room.rival].name,
    arenas[room.arena].name,
    room.status === 'done' ? (room.seat === room.winner ? 'Victory' : 'Defeat') : 'Unverified',
  ].join(' · ')
  const entry = { time: Date.now(), title, lines: receipt(room, s) }
  try {
    localStorage.setItem(key, JSON.stringify([entry, ...recent()].slice(0, 8)))
  } catch {
    /* Results still work when storage is blocked. */
  }
}
