// Presentation timing is independent of the fixed-step fight. An input turn
// can cover zero or several simulation steps but is only ever one RAF sample.
export class FrameRun {
  intervals: number[] = []
  seconds = 0
  nextDisplay = 0.46
  ticks = 0
  duration = 0
  firstSize = ''
  resized = false
  lastSize = ''
  frame(dt: number, size: string) {
    if (!(dt > 0 && Number.isFinite(dt))) return
    if (!this.firstSize) this.firstSize = size
    if (this.firstSize !== size) this.resized = true
    this.lastSize = size
    this.seconds += dt
    this.intervals.push(dt * 1000)
    this.duration += dt
    this.ticks++
    if (this.seconds < this.nextDisplay) return
    const fps = this.ticks / this.duration
    this.ticks = this.duration = 0
    this.nextDisplay = this.seconds + 0.46
    return fps
  }
  summary() {
    const sorted = this.intervals.slice().sort((a, b) => a - b)
    const frames = sorted.length
    if (!frames) return null
    const p95 = sorted[Math.ceil(0.95 * frames) - 1]
    const slow = sorted.filter((dt) => dt > 20).length
    return {
      fps: frames / this.seconds,
      frames,
      seconds: this.seconds,
      p95,
      slow,
      resized: this.resized,
      first: this.firstSize,
      last: this.lastSize,
    }
  }
}
export type RunStats = NonNullable<ReturnType<FrameRun['summary']>>
