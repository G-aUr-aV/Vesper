import { reasons } from '../src/net/diagnostics.ts'
import type { Summary, Reason } from '../src/net/diagnostics.ts'

export const week = 7 * 24 * 60 * 60 * 1000
export const cleanReason = (r: Reason) => (typeof r === 'string' && Object.hasOwn(reasons, r) ? r : 'none')
export const count = (v: unknown) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.round(Math.min(1000000, Math.max(0, v)) * 10) / 10 : 0
const keys = [
  'width',
  'height',
  'tier',
  'switchedMs',
  'switchedTick',
  'durationMs',
  'ticks',
  'minPing',
  'avgPing',
  'maxPing',
  'p95Ping',
  'jitter',
  'relayPing',
  'packets',
  'missing',
  'reordered',
  'maxGap',
  'maxSendGap',
  'peakQueued',
  'iceSamples',
  'maxIceMs',
  'bursts',
  'late',
  'rollbacks',
  'replayed',
  'depth',
  'waits',
  'waitMs',
  'worstWait',
  'maxBehind',
  'maxAhead',
  'minDelay',
  'maxDelay',
  'delay',
  'fps',
  'lowFps',
  'slowFrames',
  'worstFrame',
  'cpuMs',
  'drawMs',
  'apiFailures',
] as const
const series = [
  'second',
  'ping',
  'jitter',
  'delay',
  'gap',
  'iceMs',
  'queued',
  'sendGap',
  'fps',
  'cpu',
  'draw',
  'rolls',
  'wait',
  'tier',
  'relay',
] as const
function numeric<T extends string>(obj: Record<T, number>, fields: readonly T[]) {
  return Object.fromEntries(fields.map((key) => [key, count(obj?.[key])]))
}

// Never persist arbitrary client strings, hardware IDs, SDP, IPs or input history.
// Diagnostics are optional, untrusted and have no influence on replay or rating.
export function cleanSummary(s?: Summary) {
  if (!s || typeof s !== 'object' || !Array.isArray(s.timeline)) return null
  return JSON.stringify({
    ...numeric(s, keys),
    startedDirect: s.startedDirect === true,
    endedDirect: s.endedDirect === true,
    reason: cleanReason(s.reason),
    path: ['host', 'mapped', 'turn'].includes(s.path) ? s.path : 'unknown',
    backend: ['WebGPU', 'WebGL 2', 'software'].includes(s.backend) ? s.backend : 'unknown',
    quality: ['auto', 'speed', 'balanced', 'ultra'].includes(s.quality) ? s.quality : 'auto',
    timeline: s.timeline.slice(0, 60).map((point) => numeric(point, series)),
  })
}
