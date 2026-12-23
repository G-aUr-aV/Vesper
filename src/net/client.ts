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
  // Relay is the default. Direct is a deliberate choice in this tab.
  fast = false
  match: Rollback | null = null
  played = false
  private handlers: Handlers
  private player = identity()
  private pc?: RTCPeerConnection
  private channel?: RTCDataChannel
  private running = true
  private busy = false
  private handle = 0
  private signal?: string
  private started = 0
  private loaded = false
  private lastRx = 0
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
      this.fast =
        typeof RTCPeerConnection !== 'undefined' && sessionStorage.getItem('vesper.direct') === '1'
    } catch {
      /* Relay without storage */
    }
  }
  switchTransport() {
    this.fast = !this.fast
    try {
      sessionStorage.setItem('vesper.direct', this.fast ? '1' : '0')
    } catch {
      /* Current match only */
    }
  }
  get direct() {
    return !this.relay && this.channel?.readyState === 'open'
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
        signal: leave ? undefined : AbortSignal.timeout(8500),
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
    this.status = 'searching'
    this.error = ''
    this.handlers.update()
    try {
      const room = await this.api<LobbyData>({ action, ...options, direct: this.fast })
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
          if (sample > 0 && sample < 5000) this.rtt = Math.round(sample)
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
    this.rtt = 0
    this.shutdownRTC()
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
    const { code } = this.room
    const reporting = this.match?.done && !this.sentReport
    const msg: RequestData = reporting
      ? { action: 'report', code, tape: this.match!.inputs }
      : {
          action: 'sync',
          code,
          signal: this.signal,
          connected: this.loaded && (this.relay || this.direct),
          direct: !this.relay && this.fast,
          packet: this.relay && this.played ? this.match?.packet() : undefined,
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
      if (this.relay) this.rtt = Math.round(time - now)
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
        if (!room.direct || !this.fast || (!this.direct && time - this.started > 6100)) this.fallback()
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
      if (this.failures >= 4 || (this.lastApi && performance.now() - this.lastApi > 23500)) {
        this.end(null, message(e))
        return
      }
    } finally {
      this.busy = false
    }
    const cadence = this.failures
      ? 750
      : !this.started
        ? 1050
        : !this.played
          ? 220
          : this.direct
            ? 1750
            : 74
    this.timer(Math.max(12, cadence - (performance.now() - now)))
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
      if (now - this.lastRx > 1900) {
        this.fallback()
      } else if (advanced || now - this.sendAt > 48) {
        try {
          const ping = sim.head % 45 === 1 ? now : undefined
          if (this.channel.bufferedAmount < 24576)
            this.channel.send(JSON.stringify({ ...sim.packet(), ping }))
          this.sendAt = now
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
