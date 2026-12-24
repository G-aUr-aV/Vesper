import type { Rollback } from './rollback.ts'
import type { Quality } from '../render/quality.ts'

export const reasons = {
  none: 'No fallback',
  preference: 'Relay selected by a player',
  unsupported: 'WebRTC unavailable',
  setup: 'Direct setup failed',
  timeout: 'Direct setup timed out',
  closed: 'Data channel closed',
  failed: 'Peer connection failed',
  silent: 'Peer inputs stopped',
  send: 'Data channel send failed',
  peer: 'Opponent switched to Relay',
}
export type Reason = keyof typeof reasons
export type Path = 'unknown' | 'host' | 'mapped' | 'turn'
type Sample = {
  second: number
  ping: number
  jitter: number
  delay: number
  iceMs: number
  sendGap: number
  queued: number
  gap: number
  fps: number
  cpu: number
  draw: number
  rolls: number
  wait: number
  tier: number
  relay: number
}
type Platform = {
  backend: 'WebGPU' | 'WebGL 2' | 'software' | 'unknown'
  quality: Quality
  width: number
  height: number
  tier: number
}
export type Summary = Platform & {
  startedDirect: boolean
  endedDirect: boolean
  reason: Reason
  path: Path
  switchedMs: number
  switchedTick: number
  durationMs: number
  ticks: number
  minPing: number
  avgPing: number
  maxPing: number
  p95Ping: number
  jitter: number
  relayPing: number
  packets: number
  missing: number
  reordered: number
  maxGap: number
  maxSendGap: number
  peakQueued: number
  iceSamples: number
  maxIceMs: number
  bursts: number
  late: number
  rollbacks: number
  replayed: number
  depth: number
  waits: number
  waitMs: number
  worstWait: number
  maxBehind: number
  maxAhead: number
  minDelay: number
  maxDelay: number
  delay: number
  fps: number
  lowFps: number
  slowFrames: number
  worstFrame: number
  cpuMs: number
  drawMs: number
  apiFailures: number
  timeline: Sample[]
}
const rounded = (v: number) => Math.round(v * 10) / 10
const mean = (sum: number, n: number) => (n ? rounded(sum / n) : 0)
const sum = (values: number[]) => values.reduce((n, v) => n + v, 0)

export class Diagnostics {
  path: Path = 'unknown'
  reason: Reason = 'none'
  startedDirect = false
  switchedMs = 0
  switchedTick = 0
  apiFailures = 0
  private started = 0
  bursts = 0
  private iceSamples = 0
  private iceMs = 0
  private maxIceMs = 0
  private queued = 0
  private peakQueued = 0
  private lastSend?: number
  private sendGap = 0
  private maxSendGap = 0
  private lastPacket = 0
  private highest = -1
  private first = Infinity
  private received = new Set<number>()
  private reordered = 0
  private gap = 0
  private maxGap = 0
  private pings: number[] = []
  private relay: number[] = []
  private waitingAt?: number
  private waits = 0
  private waited = 0
  private longest = 0
  private behind = 0
  private ahead = 0
  private minDelay = 5
  private maxDelay = 0
  private frames: number[] = []
  private slow = 0
  private cpu = 0
  private draw = 0
  private timeline: Sample[] = []
  private last = { ms: 0, cpu: 0, draw: 0, frames: 0, rolls: 0, wait: 0 }
  platform: Platform = { backend: 'unknown', quality: 'auto', width: 0, height: 0, tier: 0 }
  start(now: number, direct: boolean, delay: number) {
    this.started = this.lastPacket = now
    this.startedDirect = direct
    this.minDelay = this.maxDelay = delay
  }
  fallback(reason: Reason, now: number, tick: number) {
    if (this.reason !== 'none') return
    this.reason = reason
    if (this.startedDirect) {
      this.gap = Math.max(this.gap, Math.round(now - this.lastPacket))
      this.maxGap = Math.max(this.maxGap, this.gap)
      this.switchedMs = Math.round(now - this.started)
      this.switchedTick = tick
    }
  }
  ping(ms: number, direct = true) {
    const samples = direct ? this.pings : this.relay
    if (samples.length < 5000) samples.push(Math.max(1, Math.round(ms)))
  }
  ice(ms: number) {
    if (!Number.isFinite(ms) || ms < 0) return
    this.iceSamples++
    this.iceMs = rounded(ms)
    this.maxIceMs = Math.max(this.maxIceMs, this.iceMs)
  }
  queue(bytes: number) {
    this.queued = Math.max(this.queued, bytes)
    this.peakQueued = Math.max(this.peakQueued, bytes)
  }
  sent(now: number) {
    if (this.lastSend !== undefined) {
      this.sendGap = Math.max(this.sendGap, Math.round(now - this.lastSend))
      this.maxSendGap = Math.max(this.maxSendGap, this.sendGap)
    }
    this.lastSend = now
  }
  packet(seq: number, now: number) {
    // Unique sequence numbers let a reordered arrival repair a temporary gap.
    if (seq > 65535 || this.received.has(seq)) return
    if (seq < this.highest) this.reordered++
    this.received.add(seq)
    this.first = Math.min(seq, this.first)
    this.highest = Math.max(this.highest, seq)
    this.gap = Math.max(this.gap, Math.round(now - this.lastPacket))
    this.maxGap = Math.max(this.maxGap, this.gap)
    this.lastPacket = now
  }
  step(game: Rollback, now: number) {
    this.minDelay = Math.min(this.minDelay, game.delay)
    this.maxDelay = Math.max(this.maxDelay, game.delay)
    this.behind = Math.max(this.behind, -game.ahead)
    this.ahead = Math.max(this.ahead, game.ahead)
    if (game.waiting && this.waitingAt === undefined) {
      this.waits++
      this.waitingAt = now
    } else if (!game.waiting && this.waitingAt !== undefined) {
      this.waited += now - this.waitingAt
      this.longest = Math.max(this.longest, now - this.waitingAt)
      this.waitingAt = undefined
    }
  }
  frame(dt: number, cpuMs: number, drawMs: number, game: Rollback) {
    if (!(dt > 0) || this.frames.length >= 100000) return
    this.frames.push(dt)
    if (dt > 25) this.slow++
    this.cpu += cpuMs
    this.draw += drawMs
    if (performance.now() - this.started - this.last.ms >= 5000) this.point(performance.now(), game)
  }
  private point(now: number, game: Rollback) {
    const ms = now - this.started
    const frames = this.frames.length - this.last.frames
    if (!frames || this.timeline.length >= 60) return
    const relay = !this.startedDirect || this.reason !== 'none'
    const series = relay ? this.relay : this.pings
    const wait = Math.round(this.waited + (this.waitingAt === undefined ? 0 : now - this.waitingAt))
    this.timeline.push({
      second: Math.round(ms / 1000),
      ping: series.at(-1) ?? 0,
      jitter: Math.abs((series.at(-1) ?? 0) - (series.at(-2) ?? series.at(-1) ?? 0)),
      delay: game.delay,
      iceMs: this.iceMs,
      sendGap: this.sendGap,
      queued: this.queued,
      gap: this.gap,
      fps: mean(frames * 1000, ms - this.last.ms),
      cpu: mean(this.cpu - this.last.cpu, frames),
      draw: mean(this.draw - this.last.draw, frames),
      rolls: game.rollbacks - this.last.rolls,
      wait: wait - this.last.wait,
      tier: this.platform.tier,
      relay: Number(relay),
    })
    this.last = {
      ms,
      cpu: this.cpu,
      draw: this.draw,
      frames: this.frames.length,
      rolls: game.rollbacks,
      wait,
    }
    this.sendGap = this.queued = this.iceMs = this.gap = 0
  }
  summary(now: number, game: Rollback): Summary {
    this.point(now, game)
    const p = this.pings.slice().sort((a, b) => a - b)
    const jitter = this.pings.slice(1).map((v, i) => Math.abs(v - this.pings[i]))
    const slowest = this.frames
      .slice()
      .sort((a, b) => b - a)
      .slice(0, Math.ceil(this.frames.length / 100))
    const current = this.waitingAt === undefined ? 0 : now - this.waitingAt
    return {
      ...this.platform,
      startedDirect: this.startedDirect,
      endedDirect: this.startedDirect && this.reason === 'none',
      reason: this.reason,
      path: this.path,
      switchedMs: this.switchedMs,
      switchedTick: this.switchedTick,
      durationMs: Math.round(now - this.started),
      ticks: game.head,
      minPing: p[0] ?? 0,
      avgPing: mean(sum(p), p.length),
      maxPing: p.at(-1) ?? 0,
      p95Ping: p[Math.ceil(0.95 * p.length) - 1] ?? 0,
      jitter: mean(sum(jitter), jitter.length),
      relayPing: mean(sum(this.relay), this.relay.length),
      packets: this.received.size,
      missing: this.received.size ? this.highest - this.first + 1 - this.received.size : 0,
      reordered: this.reordered,
      maxGap: this.maxGap,
      maxSendGap: this.maxSendGap,
      peakQueued: this.peakQueued,
      iceSamples: this.iceSamples,
      maxIceMs: this.maxIceMs,
      bursts: this.bursts,
      late: game.late,
      rollbacks: game.rollbacks,
      replayed: game.replayed,
      depth: game.deepest,
      waits: this.waits,
      waitMs: Math.round(this.waited + current),
      worstWait: Math.round(Math.max(this.longest, current)),
      maxBehind: this.behind,
      maxAhead: this.ahead,
      minDelay: this.minDelay,
      maxDelay: this.maxDelay,
      delay: game.delay,
      fps: mean(1000 * this.frames.length, sum(this.frames)),
      lowFps: mean(1000 * slowest.length, sum(slowest)),
      slowFrames: this.slow,
      worstFrame: rounded(slowest[0] ?? 0),
      cpuMs: mean(this.cpu, this.frames.length),
      drawMs: mean(this.draw, this.frames.length),
      apiFailures: this.apiFailures,
      timeline: this.timeline,
    }
  }
}
