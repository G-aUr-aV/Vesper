import { wireVersion } from './protocol.ts'
import type { Choice, Listing, LobbyData, RequestData } from './protocol.ts'
import { Rollback } from './rollback.ts'
import { Pacer, pack, probe, unpack } from './channel.ts'
import { remember } from './recent.ts'
import { Diagnostics } from './diagnostics.ts'
import type { Reason, Summary } from './diagnostics.ts'
import type { Input } from '../sim/fight.ts'

export type LinkStatus =
  'fetching' | 'idle' | 'searching' | 'joining' | 'playing' | 'settling' | 'result' | 'offline'
export const offlineMessage =
  'Online requires the hosted game. Fight, Arcade, Practice and Local duel work offline.'
const key = 'vesper.player.v1'
let temporaryPlayer: string | undefined
function identity() {
  const make = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(24)), (n) => n.toString(16).padStart(2, '0')).join('')
  try {
    const saved = localStorage.getItem(key)
    if (saved && /^[0-9a-f]{48}$/.test(saved)) return saved
    const id = make()
    localStorage.setItem(key, id)
    return id
  } catch {
    return (temporaryPlayer ??= make())
  }
}
type Handlers = {
  update: () => void
  prepare: (data: LobbyData) => Promise<void>
  begin: (data: LobbyData, match: Rollback) => void
  end: (data: LobbyData | null, message: string) => void
}
type Find = Pick<RequestData, 'hero' | 'look' | 'arena' | 'code'>
export class Link {
  readonly localArena = typeof document !== 'undefined' && document.documentElement.hasAttribute('data-lan')
  status: LinkStatus = 'fetching'
  room: LobbyData | null = null
  listing?: Listing
  historyOpen = false
  detailsOpen = false
  error = ''
  // A private code connects friends. Never inherit that choice in matchmaking.
  privateDirect = typeof RTCPeerConnection === 'function'
  rankedDirect = false
  private preferDirect = false
  match: Rollback | null = null
  played = false
  private handlers: Handlers
  private player = identity()
  private pc?: RTCPeerConnection
  private channel?: RTCDataChannel
  private running = true
  private busy = false
  private heartbeat?: AbortController
  private urgent = false
  private pingAt = 0
  diagnostics = new Diagnostics()
  summary?: Summary
  choice?: Choice
  private pending?: Choice
  private pacer = new Pacer()
  private sequence = 0
  private remoteDelay = 1
  private warmTimer = 0
  private warming = false
  private echoes = new Set<number>()
  private lastSequence = -1
  private askForDelay = false
  private peerPressure = false
  private lastRolls = 0
  private settlingAt = 0
  private handle = 0
  private signal?: string
  private started = 0
  private loaded = false
  private lastRx = 0
  private lastTick = 0
  private waitingMs = 0
  private burstUntil = 0
  private inspectAt = 0
  private inspecting = false
  private lastApi = 0
  private sendAt = 0
  private negotiating = false
  private sentReport = false
  private failures = 0
  private awaitingAnswer = false
  private relay = false
  rtt = 0
  constructor(handlers: Handlers) {
    this.handlers = handlers
    try {
      this.rankedDirect = this.privateDirect && sessionStorage.getItem('vesper.rankedDirect') === '1'
      this.privateDirect &&= sessionStorage.getItem('vesper.direct') !== '0'
    } catch {
      /* Keep the defaults if session storage is unavailable. */
    }
  }
  switchTransport(ranked = false) {
    if (typeof RTCPeerConnection !== 'function' || this.status !== 'idle') return
    const field = ranked ? 'rankedDirect' : 'privateDirect'
    this[field] = !this[field]
    try {
      sessionStorage.setItem(ranked ? 'vesper.rankedDirect' : 'vesper.direct', this[field] ? '1' : '0')
    } catch {
      /* Current match only */
    }
  }
  get direct() {
    return !this.relay && this.channel?.readyState === 'open'
  }
  get route() {
    if (this.direct) return 'Direct'
    if (this.relay && this.preferDirect) return 'Relay fallback'
    return !this.preferDirect || this.relay ? 'Relay' : 'Trying Direct'
  }
  // The ready responses can arrive many frames apart. Catch up to inputs
  // already in hand, instead of predicting a dozen frames for the whole round.
  get catchUp() {
    const sim = this.match
    if ((!this.direct && !this.relay) || !sim || sim.done || sim.game.rate !== 1) return 0
    // One-way loss often fills the prediction window on just one device.
    // After fallback, recover that skew too, using confirmed frames only.
    const delay = this.relay ? 5 : this.remoteDelay
    return Math.max(0, Math.min(2, sim.received - sim.head - delay - 1))
  }
  private async api<T>(msg: RequestData, leave = false): Promise<T> {
    if (location.protocol === 'file:') throw Error(offlineMessage)
    let response: Response
    const timeout = leave
      ? undefined
      : AbortSignal.timeout(this.direct && this.played && msg.action === 'sync' ? 2500 : 8500)
    try {
      response = await fetch('./api/arena', {
        method: 'POST',
        credentials: 'same-origin',
        mode: 'same-origin',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json', 'X-Vesper-Player': this.player },
        body: JSON.stringify({ version: wireVersion, ...msg }),
        cache: 'no-store',
        keepalive: leave,
        signal:
          timeout && this.heartbeat && typeof AbortSignal.any === 'function'
            ? AbortSignal.any([timeout, this.heartbeat.signal])
            : timeout,
      })
    } catch {
      throw Error('Connection interrupted. Try again.')
    }
    if (!response.headers.get('content-type')?.includes('application/json')) throw Error(offlineMessage)
    const data = await response.json()
    if (!response.ok || data.error) throw Error(data.error || 'Lobby unavailable.')
    return data
  }
  async open() {
    try {
      this.listing = await this.api<Listing>({ action: 'rank' })
      this.status = 'idle'
    } catch (error) {
      this.status = 'offline'
      this.error = message(error)
      // The page is somewhere without a lobby. Don't send them there twice.
      if (this.error === offlineMessage && typeof document !== 'undefined')
        document.documentElement.setAttribute('data-solo', '')
    }
    if (this.running) this.handlers.update()
  }
  async find(action: 'queue' | 'join' | 'create', options: Find) {
    if (!this.running || this.status !== 'idle') return
    this.preferDirect = action === 'queue' ? this.rankedDirect : this.privateDirect
    this.status = 'searching'
    this.error = ''
    this.handlers.update()
    try {
      const room = await this.api<LobbyData>({ action, ...options, direct: this.preferDirect })
      if (!this.running) {
        void this.api({ action: 'leave', code: room.code, game: room.game }, true).catch(() => {})
        return
      }
      this.room = room
      this.handlers.update()
      this.timer(40)
    } catch (e) {
      this.error = message(e)
      this.status = 'idle'
      if (this.running) this.handlers.update()
    }
  }
  choose(change: Partial<Choice>) {
    if (!this.running || !this.choice || this.status !== 'result') return
    this.choice = this.pending = { ...this.choice, ...change }
    this.handlers.end(this.room, '')
    this.timer()
  }
  private resetFight() {
    this.shutdownRTC()
    this.burstUntil = this.inspectAt = 0
    this.started = this.lastTick = this.waitingMs = this.lastRx = this.sendAt = this.pingAt = 0
    this.rtt = this.settlingAt = this.sequence = this.lastRolls = 0
    this.loaded =
      this.played =
      this.relay =
      this.sentReport =
      this.awaitingAnswer =
      this.negotiating =
        false
    this.remoteDelay = 1
    this.lastSequence = -1
    this.askForDelay = this.peerPressure = false
    this.pacer = new Pacer()
    this.diagnostics = new Diagnostics()
    this.detailsOpen = false
    this.summary = this.pending = this.choice = undefined
    this.match = null
    this.status = 'joining'
  }
  private timer(ms = 0) {
    // Never lose a readiness, report or fallback event to an in-flight poll.
    if (this.busy) {
      // A slow presence check must not hold up the first Relay packet.
      if (this.relay || this.match?.done) this.heartbeat?.abort()
      this.urgent = true
      return
    }
    window.clearTimeout(this.handle)
    if (this.running) this.handle = window.setTimeout(() => void this.sync(), ms)
  }
  private async inspectPath(pc: RTCPeerConnection) {
    if (this.inspecting) return
    this.inspecting = true
    this.inspectAt = performance.now() + 2000
    try {
      const stats = await pc.getStats()
      if (this.pc !== pc) return
      stats.forEach((report) => {
        if (report.type !== 'transport' || !report.selectedCandidatePairId) return
        const pair = stats.get(report.selectedCandidatePairId)
        if (typeof pair?.currentRoundTripTime === 'number')
          this.diagnostics.ice(pair.currentRoundTripTime * 1000)
        const local = stats.get(pair?.localCandidateId)?.candidateType
        const remote = stats.get(pair?.remoteCandidateId)?.candidateType
        if (!local || !remote) return
        this.diagnostics.path =
          local === 'relay' || remote === 'relay'
            ? 'turn'
            : local === 'host' && remote === 'host'
              ? 'host'
              : 'mapped'
      })
    } catch {
      /* Candidate types aren't available on all browsers. */
    } finally {
      this.inspecting = false
    }
  }
  private ping(channel: RTCDataChannel, now: number) {
    for (const sent of this.echoes) if (now - sent > 5000) this.echoes.delete(sent)
    this.echoes.add(now)
    channel.send(probe(now))
  }
  private hook(channel: RTCDataChannel) {
    this.channel = channel
    channel.binaryType = 'arraybuffer'
    channel.onopen = () => {
      if (!this.running || this.channel !== channel || this.relay) return
      if (this.pc) void this.inspectPath(this.pc)
      // Probe the real path while the models load. Keep a bounded warm-up
      // even if a browser throttles timers or an echo never comes back.
      this.warming = true
      let probes = 0
      const calibrate = () => {
        if (!this.direct || this.channel !== channel) return
        if (probes++ === 5) {
          this.warming = false
          this.timer()
          return
        }
        try {
          this.ping(channel, performance.now())
          this.warmTimer = window.setTimeout(calibrate, 75)
        } catch {
          this.fallback('send')
        }
      }
      calibrate()
    }
    channel.onmessage = (e) => {
      if (!this.running || this.relay || this.channel !== channel) return
      const packet = unpack(e.data)
      if (!packet) return
      const now = performance.now()
      if ('stamp' in packet) {
        if (!packet.echo) {
          try {
            if (this.direct) channel.send(probe(packet.stamp, true))
          } catch {
            this.fallback('send')
          }
        } else if (this.echoes.delete(packet.stamp)) {
          const sample = now - packet.stamp
          if (sample >= 0 && sample < 5000) {
            this.rtt = Math.max(1, Math.round(sample))
            this.diagnostics.ping(this.rtt)
            const rolls = this.match?.rollbacks ?? 0
            // If we keep correcting the other seat's moves, *they* need to
            // send earlier. Piggyback one advisory bit on each input packet.
            this.askForDelay =
              !!this.match &&
              (this.match.lag > 4 || rolls - this.lastRolls >= (this.remoteDelay < 2 ? 2 : 6))
            this.lastRolls = rolls
            const delay = this.pacer.sample(this.rtt, this.warming, this.peerPressure)
            this.match?.adapt(delay)
          }
        }
        return
      }
      if (this.match?.receive(packet)) {
        this.lastRx = now
        if (packet.sequence > this.lastSequence) {
          this.lastSequence = packet.sequence
          this.remoteDelay = packet.delay
          this.peerPressure = packet.pressure
        }
        this.diagnostics.packet(packet.sequence, now)
      }
    }
    channel.onclose = () => {
      if (this.channel === channel) this.fallback('closed')
    }
    channel.onerror = () => {
      if (this.channel === channel) this.fallback('failed')
    }
  }
  private fallback(reason: Reason) {
    if (!this.running || this.relay || this.status === 'result') return
    // Normal teardown by the other seat after verification isn't a drop.
    if (this.match?.done && reason !== 'peer') {
      this.shutdownRTC()
      this.timer()
      return
    }
    this.diagnostics.fallback(reason, performance.now(), this.match?.head ?? 0)
    this.relay = true
    this.match?.bufferFor(5)
    this.rtt = 0
    this.shutdownRTC()
    if (!this.played) this.handlers.update()
    this.timer()
  }
  private shutdownRTC() {
    if (this.warmTimer) window.clearTimeout(this.warmTimer)
    this.warmTimer = 0
    this.warming = false
    this.echoes.clear()
    this.channel = undefined
    const pc = this.pc
    this.pc = undefined
    pc?.close()
    this.signal = undefined
  }
  private async negotiate(data: LobbyData) {
    if (this.negotiating || this.relay || !this.running) return
    this.negotiating = true
    try {
      if (this.pc) {
        if (this.awaitingAnswer && data.signal) {
          await this.pc.setRemoteDescription({ type: 'answer', sdp: data.signal })
          this.awaitingAnswer = false
        }
        return
      }
      if (data.seat && !data.signal) return
      const pc = (this.pc = new RTCPeerConnection({
        iceServers:
          this.localArena || ['127.0.0.1', 'localhost'].includes(location.hostname)
            ? []
            : [{ urls: 'stun:stun.cloudflare.com:3478' }],
      }))
      pc.onconnectionstatechange = () => {
        if (this.pc === pc && pc.connectionState === 'failed') this.fallback('failed')
      }
      if (data.seat === 0) {
        this.hook(pc.createDataChannel('inputs', { ordered: false, maxRetransmits: 0 }))
        this.awaitingAnswer = true
        await pc.setLocalDescription(await pc.createOffer())
      } else {
        pc.ondatachannel = (e) => {
          if (this.pc === pc && !this.channel) this.hook(e.channel)
        }
        await pc.setRemoteDescription({ type: 'offer', sdp: data.signal })
        await pc.setLocalDescription(await pc.createAnswer())
      }
      await new Promise<void>((resolve) => {
        if (pc.iceGatheringState === 'complete') return resolve()
        const stop = window.setTimeout(resolve, 1600)
        pc.onicegatheringstatechange = () => {
          if (pc.iceGatheringState === 'complete') {
            clearTimeout(stop)
            resolve()
          }
        }
      })
      if (!this.running || pc !== this.pc) return
      this.signal = pc.localDescription?.sdp
      this.timer()
    } catch {
      if (data.game === this.room?.game) this.fallback('setup')
    } finally {
      if (data.game === this.room?.game) this.negotiating = false
    }
  }
  private async sync() {
    if (!this.running || !this.room || this.busy) return
    const now = performance.now()
    this.busy = true
    this.urgent = false
    const { code, game } = this.room
    const between = this.status === 'result'
    const pending = this.pending
    const reporting = !between && this.match?.done && !this.sentReport
    const msg: RequestData = between
      ? pending
        ? { action: 'next', code, game, ...pending }
        : { action: 'sync', code, game }
      : reporting
        ? { action: 'report', code, game, tape: this.match!.inputs, summary: this.finishStats() }
        : {
            action: 'sync',
            code,
            game,
            signal: this.signal,
            connected: this.loaded && (this.relay || (this.direct && !this.warming)),
            direct: !this.relay && this.preferDirect,
            peerLive: this.direct && this.played && now - this.lastRx < 1000,
            fallback:
              this.relay && this.room.direct && this.diagnostics.startedDirect
                ? { reason: this.diagnostics.reason, ms: this.diagnostics.switchedMs }
                : undefined,
            packet:
              this.relay && this.played && !(this.match?.done && this.room.direct)
                ? this.match?.packet()
                : undefined,
          }
    if (reporting) {
      this.status = 'settling'
      this.settlingAt ||= now
    } else if (this.direct && this.status === 'playing') this.heartbeat = new AbortController()
    try {
      const room = await this.api<LobbyData>(msg)
      if (!this.running) return
      const time = performance.now()
      this.lastApi = time
      this.failures = 0
      if (reporting) this.sentReport = true
      if (msg.signal) this.signal = undefined
      if (!between && this.relay && msg.direct === false) {
        this.rtt = Math.round(time - now)
        this.diagnostics.ping(this.rtt, false)
      }
      const previous = this.room
      const changed = room.status !== previous.status
      this.room = room
      if (between) {
        if (game === room.game) {
          if (this.pending === pending) this.pending = undefined
          const refresh = JSON.stringify(room.series) !== JSON.stringify(previous.series) || this.error
          this.error = ''
          if (room.series?.departed) {
            this.choice = undefined
            this.stop(false)
          }
          if (refresh) this.handlers.end(room, '')
          return
        }
        this.error = ''
        this.resetFight()
      }
      if (room.status === 'closed' || room.status === 'done') {
        this.end(room, room.status === 'closed' ? 'Room closed. This match was not rated.' : '')
        return
      }
      if (room.status === 'paired' || room.status === 'ready') {
        if (!this.started) {
          this.started = time
          this.status = 'joining'
          this.handlers.update()
          // Keep the heartbeat alive on slow networks but signal readiness
          // only after both models are in memory on this client.
          this.handlers.prepare(room).then(
            () => {
              if (this.running) {
                this.loaded = true
                this.timer(0)
              }
            },
            () => {
              if (!this.running) return
              this.stop()
              this.handlers.end(null, 'Could not load the fighters. Check your connection and retry.')
            },
          )
        }
        if (!room.direct || !this.preferDirect)
          this.fallback(
            this.played || this.pc
              ? 'peer'
              : typeof RTCPeerConnection !== 'function'
                ? 'unsupported'
                : 'preference',
          )
        else if (!this.direct && !this.match?.done) {
          if (time - this.started > 6100) this.fallback('timeout')
          else void this.negotiate(room)
        }
      }
      if (room.status === 'ready' && this.loaded) {
        if (!this.match) {
          this.match = new Rollback(room.hero, room.seat, this.relay, room.rival, this.pacer.delay)
          this.diagnostics.start(time, this.direct, this.match.delay)
          this.played = true
          this.status = 'playing'
          this.lastRx = time
          this.handlers.begin(room, this.match)
        }
        if (this.relay && room.packet) this.match.receive(room.packet)
        if (!room.ranked && this.match.done && this.sentReport && time - this.settlingAt > 15000)
          this.end(null, 'Opponent report missing. Local result only · Unrated')
      }
      if (changed && !this.played) this.handlers.update()
    } catch (e) {
      if (!this.running || this.heartbeat?.signal.aborted) return
      this.failures++
      this.diagnostics.apiFailures++
      const time = performance.now()
      const sinceApi = this.lastApi ? time - this.lastApi : 0
      const healthy = this.direct && this.played && !this.match?.done && time - this.lastRx < 1000
      if (between) {
        this.error = sinceApi < 30000 ? 'Reconnecting to the room…' : 'Room unavailable. Return to Online.'
        if (sinceApi >= 30000) {
          this.choice = undefined
          this.stop(false)
        }
        this.handlers.end(this.room, '')
      } else if (!this.room.ranked && this.match?.done && time - this.settlingAt > 12000) {
        this.end(null, 'Lobby unavailable. Local result only · Unrated')
        return
      } else if (
        (!healthy && !this.match?.done && this.failures >= 4) ||
        (this.room.ranked && (sinceApi > 23500 || (this.match?.done && this.failures >= 4)))
      ) {
        this.end(null, message(e))
        return
      }
    } finally {
      this.busy = false
      this.heartbeat = undefined
      if (this.running)
        this.timer(this.urgent ? 0 : Math.max(12, this.interval() - (performance.now() - now)))
    }
  }
  private interval() {
    if (this.failures) return this.direct && this.played ? 1750 : 750
    if (this.status === 'result') return this.pending ? 0 : 900
    if (!this.started) return this.room?.ranked ? 1050 : 650
    if (!this.played) return 140
    if (this.match?.done) return 350
    if (!this.direct) return this.localArena && !this.room?.ranked ? 20 : 74
    // The data channel carries all live inputs. Only check on the room,
    // or poll briefly while waiting for the second player's final report.
    return this.room?.ranked ? 5000 : 20000
  }
  tick(read: () => Input) {
    const sim = this.match
    if (!sim || !this.running) return false
    const now = performance.now()
    // Keep the usual correction cap on quiet links. Only stretch after a
    // recovered input stall. Never shrink across a still-predicted frame.
    if (this.direct && !this.room?.ranked && sim.window === 18 && now >= this.burstUntil && sim.lag < 12)
      sim.window = 12
    const advanced = sim.advance(read)
    this.diagnostics.step(sim, now)
    if (sim.expired) {
      this.end(null, 'Time limit reached. This match was not rated.')
      return false
    }
    if (this.direct && this.channel) {
      // Count only time actively waiting for inputs. A long first paint or
      // suspended tab can hold both RTC events and rendering in the queue.
      // Give the other device extra time to draw its first arena frame.
      if (advanced && this.waitingMs >= 50 && !this.room?.ranked) {
        this.burstUntil = now + 6000
        sim.window = 18
        this.diagnostics.bursts++
      }
      this.waitingMs = sim.waiting ? this.waitingMs + Math.min(100, now - this.lastTick) : 0
      this.lastTick = now
      // A brief input blackout on an open private connection can recover
      // before a slow HTTP fallback would deliver even its first packet.
      const patience = sim.head < 60 ? 3500 : this.room?.ranked ? 900 : 1150
      if (this.waitingMs > patience) {
        this.fallback('silent')
      } else if (advanced || now - this.sendAt > 48) {
        try {
          if (this.pc && now >= this.inspectAt) void this.inspectPath(this.pc)
          // Each datagram repeats unacknowledged input. Coalesce when the
          // browser already has a backlog, preserving all unsent edges.
          const queued = this.channel.bufferedAmount
          this.diagnostics.queue(queued)
          if (queued < 128) {
            this.diagnostics.sent(now)
            this.channel.send(pack(sim.packet(), this.sequence++, sim.delay, this.askForDelay))
            if (now >= this.pingAt) {
              this.ping(this.channel, now)
              this.pingAt = now + (sim.head < 120 ? 200 : 650)
            }
            this.sendAt = now
          }
        } catch {
          this.fallback('send')
        }
      }
    }
    if (sim.done && this.status === 'playing') {
      this.status = 'settling'
      this.settlingAt = now
      this.timer()
    }
    return advanced
  }
  private finishStats() {
    if (this.match) this.summary ??= this.diagnostics.summary(performance.now(), this.match)
    return this.summary
  }
  private end(room: LobbyData | null, msg: string) {
    // A peer closing RTC to concede can beat the lobby response. Count a
    // switch only if the server actually moved this fight onto Relay.
    if (room?.direct && this.diagnostics.startedDirect && !this.summary) {
      this.diagnostics.reason = 'none'
      this.diagnostics.switchedMs = this.diagnostics.switchedTick = 0
    }
    const stats = this.finishStats()
    if (stats && this.room) {
      remember(this.room, stats)
      if (room && !this.sentReport)
        void this.api({ action: 'stats', code: room.code, game: room.game, summary: stats }, true).catch(
          () => {},
        )
    }
    this.status = 'result'
    if (room?.series && !room.series.departed && !msg) {
      this.shutdownRTC()
      this.choice = {
        hero: room.seat ? room.rival : room.hero,
        look: room.looks[room.seat],
        arena: room.arena,
        direct: this.preferDirect,
        ready: false,
      }
    } else this.stop(false)
    this.handlers.end(room, msg)
  }
  stop(leave = true) {
    if (!this.running) return
    this.running = false
    this.heartbeat?.abort()
    this.heartbeat = undefined
    window.clearTimeout(this.handle)
    if (leave && this.room) {
      // Record the concession first so the peer's channel-close event can
      // fetch the verdict without a spurious mid-fight fallback.
      const close = window.setTimeout(() => this.shutdownRTC(), 1800)
      void this.api(
        {
          action: 'leave',
          code: this.room.code,
          game: this.room.game,
          summary: this.status === 'result' ? undefined : this.finishStats(),
        },
        true,
      )
        .catch(() => {})
        .finally(() => {
          window.clearTimeout(close)
          this.shutdownRTC()
        })
    } else this.shutdownRTC()
  }
}
const message = (e: unknown) => (e instanceof Error ? e.message : 'Lobby unavailable.')
