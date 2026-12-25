import { MAX_FRAMES } from './rollback.ts'
import type { Packet } from './rollback.ts'

// The lobby checks the game version. Data channels preserve message boundaries.
// The short probe and echo messages work even before simulation tick zero.
export function probe(stamp: number, echo = false) {
  const view = new DataView(new ArrayBuffer(9))
  view.setUint8(0, echo ? 2 : 1)
  view.setFloat64(1, stamp)
  return view.buffer
}

export function pack(p: Packet, sequence: number, delay: number, pressure = false) {
  const view = new DataView(new ArrayBuffer(10 + p.inputs.length * 4))
  view.setUint8(1, delay | (pressure ? 128 : 0))
  view.setUint32(2, sequence)
  view.setUint16(6, p.start)
  view.setUint16(8, p.ack)
  for (let i = 0; i < p.inputs.length; i++) view.setUint32(10 + 4 * i, p.inputs[i])
  return view.buffer
}
type Datagram =
  (Packet & { sequence: number; delay: number; pressure: boolean }) | { stamp: number; echo: boolean }
export function unpack(data: unknown): Datagram | undefined {
  if (!(data instanceof ArrayBuffer) || data.byteLength < 9 || data.byteLength > 394) return
  const view = new DataView(data)
  const kind = view.getUint8(0)
  if (kind === 1 || kind === 2) {
    const stamp = view.getFloat64(1)
    if (data.byteLength === 9 && Number.isFinite(stamp)) return { stamp, echo: kind === 2 }
    return
  }
  const delay = view.getUint8(1) & 127
  if (kind !== 0 || data.byteLength % 4 !== 2 || delay > 5) return
  const start = view.getUint16(6)
  const ack = view.getUint16(8)
  if (start > MAX_FRAMES || ack > MAX_FRAMES) return
  const inputs = []
  for (let i = 10; i < data.byteLength; i += 4) inputs.push(view.getUint32(i))
  // The same validation in Rollback.receive protects both transports.
  return { start, ack, inputs, sequence: view.getUint32(2), delay, pressure: !!(view.getUint8(1) & 128) }
}

// Adjust gradually. A spike should neither add permanent latency nor cause
// several changes back-to-back. Only a consistently quiet link earns zero.
export class Pacer {
  private recent: number[] = []
  private rising = 0
  private falling = 0
  private previous = 0
  jitter = 0
  delay = 1
  private target(ms: number) {
    const budget = ms + 2 * this.jitter
    return budget <= 7 ? 0 : budget <= 32 ? 1 : budget <= 66 ? 2 : budget <= 100 ? 3 : budget <= 134 ? 4 : 5
  }
  sample(ms: number, warming: boolean, pressure = false) {
    if (this.previous) this.jitter += (Math.min(80, Math.abs(ms - this.previous)) - this.jitter) / 8
    this.previous = ms
    this.recent.push(ms)
    if (this.recent.length > 5) this.recent.shift()
    const samples = this.recent.slice().sort((a, b) => a - b)
    const typical = samples[Math.floor((samples.length - 1) / 2)]
    const target = Math.max(pressure ? Math.min(5, this.delay + 1) : 0, this.target(typical))
    if (warming) {
      if (samples.length >= 3) this.delay = target
    } else {
      this.rising = target > this.delay ? this.rising + 1 : 0
      this.falling = target < this.delay && this.target(ms) < this.delay ? this.falling + 1 : 0
      if (this.rising >= 3) {
        this.delay++
        this.rising = 0
      } else if (this.falling >= 10) {
        this.delay--
        this.falling = 0
      }
    }
    return this.delay
  }
}
