import { wireVersion } from './protocol.ts'
import type { Listing, LobbyData, RequestData } from './protocol.ts'
import { Rollback } from './rollback.ts'
import type { Packet } from './rollback.ts'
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
  status: LinkStatus = 'fetching'
  room: LobbyData | null = null
  listing?: Listing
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
  private urgent = false
  private pingAt = 0
  private slowSamples = 0
  private handle = 0
  private signal?: string
  private started = 0
  private loaded = false
  private lastRx = 0
  private lastTick = 0
  private waitingMs = 0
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
    if (!this.direct || !sim || sim.done || sim.game.rate !== 1) return 0
    return Math.max(0, Math.min(2, sim.received - sim.head - sim.delay - 1))
  }
  private async api<T>(msg: RequestData, leave = false): Promise<T> {
    if (location.protocol === 'file:') throw Error(offlineMessage)
    let response: Response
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
        signal: leave
          ? undefined
          : AbortSignal.timeout(this.direct && this.played && msg.action === 'sync' ? 2500 : 8500),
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
        void this.api({ action: 'leave', code: room.code }, true).catch(() => {})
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
  private timer(ms = 0) {
    // Never lose a readiness, report or fallback event to an in-flight poll.
    if (this.busy) {
      this.urgent = true
      return
    }
    window.clearTimeout(this.handle)
    if (this.running) this.handle = window.setTimeout(() => void this.sync(), ms)
  }
  private hook(channel: RTCDataChannel) {
    this.channel = channel
    channel.onopen = () => {
      if (!this.running || this.relay) return
      this.lastRx = performance.now()
      this.timer()
    }
    channel.onmessage = (e) => {
      if (!this.running || this.relay || typeof e.data !== 'string' || e.data.length > 2300) return
      try {
        const packet = JSON.parse(e.data) as Packet & { ping?: number; echo?: number }
        const now = performance.now()
        if (Number.isFinite(packet.echo)) {
          const sample = now - packet.echo!
          if (sample > 0 && sample < 5000) {
            this.rtt = Math.max(1, Math.round(sample))
            // One frame on fast links. Keep the larger buffer for distant
            // peers without penalizing a single scheduling hiccup.
            this.slowSamples = sample > 32 ? this.slowSamples + 1 : 0
            if (this.slowSamples >= 3) this.match?.bufferFor(2)
          }
          return
        }
        if (this.match?.receive(packet)) {
          this.lastRx = now
          if (Number.isFinite(packet.ping) && channel.readyState === 'open')
            channel.send(JSON.stringify({ echo: packet.ping }))
        }
      } catch {
        /* Ignore malformed peer data. */
      }
    }
    channel.onclose = () => {
      if (this.running && !this.relay) this.fallback()
    }
    channel.onerror = () => this.fallback()
  }
  private fallback() {
    if (!this.running || this.relay) return
    this.relay = true
    this.match?.bufferFor(5)
    this.rtt = 0
    this.shutdownRTC()
    if (!this.played) this.handlers.update()
    this.timer()
  }
  private shutdownRTC() {
    this.pc?.close()
    this.pc = undefined
    this.channel = undefined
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
        iceServers: ['127.0.0.1', 'localhost'].includes(location.hostname)
          ? []
          : [{ urls: 'stun:stun.cloudflare.com:3478' }],
      }))
      pc.onconnectionstatechange = () => {
        if (this.pc === pc && pc.connectionState === 'failed') this.fallback()
      }
      if (data.seat === 0) {
        this.hook(pc.createDataChannel('inputs', { ordered: false, maxRetransmits: 0 }))
        this.awaitingAnswer = true
        await pc.setLocalDescription(await pc.createOffer())
      } else {
        pc.ondatachannel = (e) => this.hook(e.channel)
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
      this.fallback()
    } finally {
      this.negotiating = false
    }
  }
  private async sync() {
    if (!this.running || !this.room || this.busy) return
    const now = performance.now()
    this.busy = true
    this.urgent = false
    const { code } = this.room
    const reporting = this.match?.done && !this.sentReport
    const msg: RequestData = reporting
      ? { action: 'report', code, tape: this.match!.inputs }
      : {
          action: 'sync',
          code,
          signal: this.signal,
          connected: this.loaded && (this.relay || this.direct),
          direct: !this.relay && this.preferDirect,
          // The other peer may close its channel after receiving the final
          // verdict. Check the room before relaying any last unconfirmed input.
          packet:
            this.relay && this.played && !(this.match?.done && this.room.direct)
              ? this.match?.packet()
              : undefined,
        }
    if (reporting) this.status = 'settling'
    try {
      const room = await this.api<LobbyData>(msg)
      if (!this.running) return
      const time = performance.now()
      this.lastApi = time
      this.failures = 0
      if (reporting) this.sentReport = true
      if (msg.signal) this.signal = undefined
      if (this.relay && msg.direct === false) this.rtt = Math.round(time - now)
      const changed = room.status !== this.room.status
      this.room = room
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
        if (!room.direct || !this.preferDirect || (!this.direct && time - this.started > 6100))
          this.fallback()
        else if (!this.direct) void this.negotiate(room)
      }
      if (room.status === 'ready' && this.loaded) {
        if (!this.match) {
          this.match = new Rollback(room.hero, room.seat, this.relay, room.rival)
          this.played = true
          this.status = 'playing'
          this.lastRx = time
          this.handlers.begin(room, this.match)
        }
        if (this.relay && room.packet) this.match.receive(room.packet)
      }
      if (changed && !this.played) this.handlers.update()
    } catch (e) {
      if (!this.running) return
      this.failures++
      // A short outage of the lobby should not stop two healthy peers.
      // Stay below the server's 30 s inactivity limit and keep results authoritative.
      const healthy =
        this.direct && this.played && (this.match?.done || performance.now() - this.lastRx < 1000)
      if ((!healthy && this.failures >= 4) || (this.lastApi && performance.now() - this.lastApi > 23500)) {
        this.end(null, message(e))
        return
      }
    } finally {
      this.busy = false
    }
    this.timer(this.urgent ? 0 : Math.max(12, this.interval() - (performance.now() - now)))
  }
  private interval() {
    if (this.failures) return this.direct && this.played ? 1750 : 750
    if (!this.started) return this.room?.ranked ? 1050 : 650
    if (!this.played) return 140
    if (!this.direct) return 74
    // The data channel carries all live inputs. Only check on the room,
    // or poll briefly while waiting for the second player's final report.
    return this.match?.done ? 350 : 5000
  }
  tick(read: () => Input) {
    const sim = this.match
    if (!sim || !this.running) return false
    const now = performance.now()
    const advanced = sim.advance(read)
    if (sim.expired) {
      this.end(null, 'Time limit reached. This match was not rated.')
      return false
    }
    if (this.direct && this.channel) {
      // Count only time actively waiting for inputs. A long first paint or
      // suspended tab can hold both RTC events and rendering in the queue.
      // Give the other device extra time to draw its first arena frame.
      this.waitingMs = sim.waiting ? this.waitingMs + Math.min(100, now - this.lastTick) : 0
      this.lastTick = now
      if (this.waitingMs > (sim.head < 60 ? 3500 : 900)) {
        this.fallback()
      } else if (advanced || now - this.sendAt > 48) {
        try {
          if (this.channel.bufferedAmount < 4096) {
            const ping = now >= this.pingAt ? now : undefined
            this.channel.send(JSON.stringify({ ...sim.packet(), ping }))
            if (ping !== undefined) this.pingAt = now + (sim.head < 120 ? 200 : 750)
            this.sendAt = now
          }
        } catch {
          this.fallback()
        }
      }
    }
    if (sim.done && this.status === 'playing') {
      this.status = 'settling'
      this.timer()
    }
    return advanced
  }
  private end(room: LobbyData | null, msg: string) {
    this.status = 'result'
    this.stop(false)
    this.handlers.end(room, msg)
  }
  stop(leave = true) {
    if (!this.running) return
    this.running = false
    window.clearTimeout(this.handle)
    this.shutdownRTC()
    if (leave && this.room) {
      void this.api({ action: 'leave', code: this.room.code }, true).catch(() => {})
    }
  }
}
const message = (e: unknown) => (e instanceof Error ? e.message : 'Lobby unavailable.')
