import type { Arena } from './arenas.ts'

// What an arena sounds like when nobody is hitting anybody. Each bed is worked
// out here instead of being downloaded: noise, a few filters and a clock. All
// slow movement in it fits a whole number of times into the loop.
export type Bed = Arena | 'train'
type Stereo = [left: number, right: number]
type Voice = (t: number, out: Stereo) => void

/** Seconds before a bed starts over, and how long its two ends overlap. */
export const beds: Record<Bed, number> = {
  panorama: 12,
  shrine: 12,
  neon: 8,
  summit: 12,
  tide: 13,
  evenfall: 12,
  train: 4,
}
const overlap = 0.5
const TAU = Math.PI * 2

function dice(seed: number) {
  let s = seed
  return () => {
    s ^= s << 13
    s ^= s >>> 17
    s ^= s << 5
    return (s >>> 0) / 4294967296
  }
}
/** A filter whose pitch can move while it runs. Returns its low, band and high. */
function filter(rate: number) {
  let low = 0,
    band = 0
  const out = { low: 0, band: 0, high: 0 }
  return (x: number, hz: number, damp: number) => {
    const g = Math.tan((Math.PI * Math.min(hz, rate * 0.45)) / rate),
      high = (x - (2 * damp + g) * band - low) / (1 + 2 * damp * g + g * g)
    const b = g * high + band,
      l = g * b + low
    band = g * high + b
    low = g * b + l
    out.low = l
    out.band = b
    out.high = high
    return out
  }
}

const voices: Record<Bed, (rate: number, span: number, rnd: () => number) => Voice> = {
  // Far below the roof: a city that never quite stops, and now and then a car.
  panorama(rate, span, rnd) {
    const hum = [filter(rate), filter(rate)],
      road = filter(rate)
    return (t, out) => {
      const swell = 0.8 + 0.2 * Math.sin((TAU * 2 * t) / span)
      for (let i = 0; i < 2; i++) out[i] = hum[i](rnd() - 0.5, 210 + 40 * i, 0.9).low * 3.6 * swell
      const at = t / span,
        pass = Math.exp(-(((at - 0.55) * 7) ** 2))
      const car = road(rnd() - 0.5, 420 + 260 * (0.55 - at), 0.7).band * pass * 0.5
      const side = Math.max(0, Math.min(1, (at - 0.3) * 2))
      out[0] += car * (1 - side)
      out[1] += car * side
    }
  },
  // Two bell crickets in the reeds, leaves, and a lake against the stones.
  shrine(rate, span, rnd) {
    const leaf = [filter(rate), filter(rate)],
      lap = filter(rate)
    const song = (t: number, hz: number, every: number, from: number, length: number) => {
      const at = (((t - from) % every) + every) % every
      if (at > length) return 0
      const swell = Math.sin((Math.PI * at) / length) ** 0.7
      const beat = 0.5 - 0.5 * Math.cos(TAU * 27 * at)
      return Math.sin(TAU * hz * at) * swell * beat * beat
    }
    return (t, out) => {
      const breeze = 0.55 + 0.45 * Math.sin((TAU * t) / span) * Math.sin((TAU * 2 * t) / span + 1)
      for (let i = 0; i < 2; i++) out[i] = leaf[i](rnd() - 0.5, 1500 + 500 * breeze, 1).band * 0.14 * breeze
      const wash = Math.max(0, Math.sin((TAU * 5 * t) / span) * Math.sin((TAU * 3 * t) / span + 0.6))
      const water = lap(rnd() - 0.5, 260 + 320 * wash, 0.55).band * wash * 0.2
      const near = song(t, 3900, 3, 0.4, 1.3) * 0.022,
        far = song(t, 4270, 4, 1.9, 1.7) * 0.012
      out[0] += water * 0.9 + near * 0.9 + far * 0.25
      out[1] += water * 0.6 + near * 0.3 + far * 0.9
    }
  },
  // Drizzle on iron and concrete, and single drops from the wires.
  neon(rate, span, rnd) {
    const sheet = [filter(rate), filter(rate)],
      gutter = filter(rate)
    const drops = Array.from({ length: 7 }, () => ({ age: 1, hz: 2000, pan: 0.5, loud: 0 }))
    return (t, out) => {
      const gust = 0.85 + 0.15 * Math.sin((TAU * 2 * t) / span)
      for (let i = 0; i < 2; i++) out[i] = sheet[i](rnd() - 0.5, 4200, 0.9).band * 0.3 * gust
      const run = gutter(rnd() - 0.5, 620, 0.35).band * 0.1
      out[0] += run
      out[1] += run * 0.6
      for (const drop of drops) {
        drop.age += 1 / rate
        if (drop.age > 0.03 && rnd() < 7 / rate) {
          drop.age = 0
          drop.hz = 1300 + 2600 * rnd()
          drop.pan = rnd()
          drop.loud = 0.05 + 0.16 * rnd() ** 3
        }
        if (drop.age > 0.03) continue
        const s =
          Math.sin(TAU * drop.hz * (1 + 5 * drop.age) * drop.age) * Math.exp(-drop.age * 190) * drop.loud
        out[0] += s * (1 - drop.pan)
        out[1] += s * drop.pan
      }
    }
  },
  // Thin air over a ridge. It finds a note and slides off it again.
  summit(rate, span, rnd) {
    const ridge = [filter(rate), filter(rate)],
      body = [filter(rate), filter(rate)]
    return (t, out) => {
      for (let i = 0; i < 2; i++) {
        const a = (TAU * t) / span + i * 0.9
        const force = 0.5 + 0.28 * Math.sin(a) + 0.22 * Math.sin(3 * a + 1.3)
        const x = rnd() - 0.5
        out[i] =
          ridge[i](x, 430 + 260 * force + 60 * Math.sin(5 * a), 0.16).band * 0.34 * force ** 1.6 +
          body[i](x, 190, 0.8).low * 0.9 * (0.35 + 0.65 * force)
      }
    }
  },
  // Two waves to a loop. Each gathers, breaks and draws back through the sand.
  tide(rate, span, rnd) {
    const swash = [filter(rate), filter(rate)],
      deep = filter(rate)
    const wave = (at: number) => (at < 0 ? Math.exp(-((at / 1.15) ** 2)) : Math.exp(-at / 1.9))
    return (t, out) => {
      for (let i = 0; i < 2; i++) {
        let force = 0
        for (const [from, size] of [
          [2.4, 1],
          [8.9, 0.74],
        ]) {
          // The break runs along the beach from one side to the other.
          const at = t - from - i * 0.28
          force += size * Math.max(wave(at), wave(at + span) * 0.9, wave(at - span))
        }
        const { band, low } = swash[i](rnd() - 0.5, 330 + 2300 * force * force, 0.8)
        out[i] = band * (0.06 + 0.7 * force) + low * 0.35 * force
      }
      const roll = deep(rnd() - 0.5, 95, 0.8).low * 2.2
      out[0] += roll
      out[1] += roll
    }
  },
  // No weather reaches this high. Only the open fifth that her theme stands on.
  evenfall(rate, span, rnd) {
    const hush = [filter(rate), filter(rate)]
    const whole = (hz: number) => Math.round(hz * span) / span
    const tones = [185, 277.18, 369.99, 554.37, 739.99, 1108.73].map((hz, i) => ({
      left: whole(hz * 0.9985),
      right: whole(hz * 1.0015),
      loud: 0.05 / (1 + i * 0.9),
      turn: 1 + (i % 3),
      start: i * 1.7,
    }))
    return (t, out) => {
      for (let i = 0; i < 2; i++) out[i] = hush[i](rnd() - 0.5, 520, 0.5).band * 0.09
      for (const { left, right, loud, turn, start } of tones) {
        const swell = loud * (0.6 + 0.4 * Math.sin((TAU * turn * t) / span + start))
        out[0] += Math.sin(TAU * left * t) * swell
        out[1] += Math.sin(TAU * right * t + start) * swell
      }
    }
  },
  // Wheels over the joints of a bridge, two pairs to a car.
  train(rate, span, rnd) {
    const floor = [filter(rate), filter(rate)],
      side = [filter(rate), filter(rate)],
      joint = filter(rate)
    const beats = [0, 0.15, 0.5, 0.65]
    return (t, out) => {
      const at = t % (span / 4)
      let hit = 0
      for (const beat of beats) if (at >= beat) hit = Math.max(hit, Math.exp(-(at - beat) * 34))
      const knock = joint(rnd() - 0.5, 210 + 240 * hit, 0.28).band * hit * 1.5
      for (let i = 0; i < 2; i++) {
        const x = rnd() - 0.5
        out[i] = floor[i](x, 105, 0.7).low * 4.2 + side[i](x, 900, 0.7).band * 0.13 + knock
      }
    }
  },
}

/** Work a bed out a slice at a time. `done` is true once both channels are ready. */
export function bed(name: Bed, rate: number, seed = 20617) {
  const span = beds[name],
    size = Math.round(span * rate),
    tail = Math.round(overlap * rate)
  const left = new Float32Array(size),
    right = new Float32Array(size)
  const speak = voices[name](rate, span, dice(seed)),
    out: Stereo = [0, 0]
  let i = -tail
  return {
    size,
    channels: [left, right] as const,
    /** Carry on for this many samples. */
    fill(count: number) {
      const end = Math.min(size, i + count)
      for (; i < end; i++) {
        speak((i < 0 ? i + size : i) / rate, out)
        // The run-up before the start is laid over the end, so the loop closes.
        if (i < 0) {
          const grow = Math.sin(((i + tail) / tail) * Math.PI * 0.5)
          left[size + i] = out[0] * grow
          right[size + i] = out[1] * grow
        } else if (i >= size - tail) {
          const fall = Math.cos(((i - size + tail) / tail) * Math.PI * 0.5)
          left[i] += out[0] * fall
          right[i] += out[1] * fall
        } else {
          left[i] = out[0]
          right[i] = out[1]
        }
      }
      if (i < size) return false
      level(left, right)
      return true
    },
  }
}
/** Every bed leaves here equally loud, and never anywhere near clipping. */
function level(left: Float32Array, right: Float32Array) {
  let sum = 0,
    peak = 0
  for (const side of [left, right])
    for (const v of side) {
      sum += v * v
      peak = Math.max(peak, Math.abs(v))
    }
  const gain = Math.min(0.1 / Math.sqrt(sum / (left.length * 2)), 0.9 / peak)
  for (const side of [left, right]) for (let i = 0; i < side.length; i++) side[i] *= gain
}
