export type Quality = 'auto' | 'speed' | 'balanced' | 'ultra'
export const qualities: Quality[] = ['auto', 'speed', 'balanced', 'ultra']
export type Resolution = { width: number; height: number }
const tiers = [
  { density: 0.78, pixels: 460000 },
  { density: 1, pixels: 950000 },
  { density: 1.75, pixels: 1900000 },
  { density: 2.25, pixels: 3200000 },
  { density: 2.5, pixels: 5100000 },
  { density: 3, pixels: 8360000 },
]
export class Scaler {
  level = 3
  mode: Quality = 'auto'
  elapsed = 0
  frames = 0
  missed = 0
  fast = 0
  slow = 0
  grace = 1.35
  ms = 0
  promotedAt = Infinity
  recovery = 0
  software = false
  portable = false
  start(software: boolean, portable: boolean) {
    this.portable = portable
    this.software = software
    this.level = software ? 0 : portable ? 2 : 3
  }
  set(mode: Quality) {
    this.mode = mode
    this.promotedAt = Infinity
    this.recovery = 0
    this.grace = 0.95
    this.frames = 0
    this.missed = 0
    this.elapsed = 0
    this.fast = 0
    this.slow = 0
  }
  get tier() {
    return this.mode === 'auto' ? this.level : this.mode === 'ultra' ? 5 : this.mode === 'balanced' ? 2 : 0
  }
  get resolution() {
    return tiers[this.tier]
  }
  fit(w: number, h: number, ratio: number): Resolution {
    const t = this.resolution
    const scale = Math.min(t.density, ratio, Math.sqrt(t.pixels / (w * h)), 4800 / Math.max(w, h))
    return {
      width: Math.max(2, Math.round(w * scale)),
      height: Math.max(2, Math.round(h * scale)),
    }
  }
  beginOnline() {
    // Keep the learned tier between matches but ignore menu and initial uploads.
    this.elapsed = this.frames = this.missed = this.slow = this.fast = 0
    this.grace = 0.6
  }
  sample(dt: number, allowUpgrade = true, online = false) {
    if (dt <= 0 || dt > 0.45) return false
    this.promotedAt += dt
    this.recovery = Math.max(0, this.recovery - dt)
    if (this.grace > 0) {
      this.grace -= dt
      return false
    }
    this.elapsed += dt
    this.frames++
    if (dt > 0.02) this.missed++
    if (this.elapsed < (online ? 0.6 : 0.86)) return false
    this.ms = (this.elapsed * 1000) / this.frames
    const irregular = this.missed >= 3 && this.ms > 16.95
    this.elapsed = 0
    this.frames = 0
    this.missed = 0
    if (this.mode !== 'auto') return false
    // Sustained stalls trigger quick drops. Long, separate good windows
    // prevent repeated framebuffer allocations near the refresh threshold.
    this.slow = this.ms > 17.95 || irregular ? this.slow + 1 : 0
    this.fast =
      !this.software && (allowUpgrade || online) && !this.recovery && !irregular && this.ms < 17.38
        ? this.fast + 1
        : 0
    if (this.level > 0 && (this.slow >= 2 || this.ms > 31)) {
      // A failed promotion is evidence the adjacent tier is too expensive.
      // Give the current fight time to finish before probing it again.
      if (this.promotedAt < 8) this.recovery = 55
      this.promotedAt = Infinity
      this.level = Math.max(0, this.level - (this.ms > 39 ? 2 : 1))
    } else if (allowUpgrade && this.level < (this.portable ? 3 : 4) && this.fast >= (online ? 14 : 10)) {
      this.promotedAt = 0
      this.level++
    } else return false
    this.grace = 1.21
    this.fast = 0
    this.slow = 0
    return true
  }
}
