import type { State, Identity, Reaction } from '../sim/moves.ts'
import { SLAM, isAttack, moves } from '../sim/moves.ts'

// Every face is one painting in the corner of a fighter's atlas. A second sheet
// holds the same face with other lids, brows and lips, made from the painting by
// tools/faces.py. The order of both lists is the order on that sheet. The first
// entry leaves the painting as it is.
export const eyes = ['own', 'half', 'shut', 'fierce', 'wide', 'wince', 'joy', 'sorrow', 'out'] as const
export const lips = [
  'own',
  'clench',
  'shout',
  'breath',
  'gasp',
  'grin',
  'smile',
  'frown',
  'slack',
  'grimace',
] as const
export type Eyes = (typeof eyes)[number]
export type Lips = (typeof lips)[number]
export type Look = readonly [Eyes, Lips]
// Both pictures in pixels. The sheet shows a face at half its size, and the
// atlas is twice as wide as the sheet, so a step in one is a step in the other.
const ATLAS = 2048,
  SHEET = 1024
export const brow = { x: 32, y: 224, w: 960, h: 352 }
const jaw: Record<Identity, readonly [number, number]> = {
  kaia: [324, 763],
  elara: [320, 767],
  rumi: [327, 772],
  zuri: [363, 762],
  veyra: [324, 780],
  tara: [322, 780],
  vesper: [324, 780],
}
export const mouthOf = (id: Identity) => ({ x: jaw[id][0], y: jaw[id][1], w: 400, h: 240 })
export const onAtlas = (px: number) => px / ATLAS
// How far to move a texture coordinate from the painting to the chosen picture.
export function slide(id: Identity, part: 'eyes' | 'lips', i: number): [number, number, number] {
  if (i <= 0) return [0, 0, 0]
  const n = i - 1
  const [x, y] =
    part === 'eyes' ? [(n % 2) * 512, (n >> 1) * 176] : [(n % 5) * 204, 708 + (n > 4 ? 124 : 0)]
  const home = part === 'eyes' ? brow : mouthOf(id)
  return [x / SHEET - home.x / ATLAS, y / SHEET - home.y / ATLAS, 1]
}

export type Feeling = {
  action: State
  tick: number
  clock: number
  // What the blow that is landing did, and how long she reels from it.
  reaction?: Reaction
  impact?: number
  damage?: number
  felled?: boolean
  // 0 to 1. Under a third she has to breathe through her mouth.
  health?: number
  // Ticks since the round was decided, and for whom.
  since?: number
  outcome?: 'won' | 'lost' | 'drawn'
  // How far her own voice opens her mouth right now.
  voice?: number
}
// How each of them carries a win, an entrance, and the title screen.
const manner: Record<Identity, { win: Look; after: Look; enter: Look; ease: Look }> = {
  kaia: {
    win: ['joy', 'grin'],
    after: ['own', 'grin'],
    enter: ['fierce', 'smile'],
    ease: ['own', 'smile'],
  },
  elara: {
    win: ['shut', 'smile'],
    after: ['own', 'smile'],
    enter: ['half', 'own'],
    ease: ['half', 'smile'],
  },
  rumi: { win: ['joy', 'grin'], after: ['joy', 'smile'], enter: ['fierce', 'grin'], ease: ['joy', 'grin'] },
  zuri: { win: ['joy', 'grin'], after: ['own', 'grin'], enter: ['own', 'grin'], ease: ['joy', 'smile'] },
  veyra: {
    win: ['half', 'smile'],
    after: ['half', 'own'],
    enter: ['half', 'smile'],
    ease: ['half', 'smile'],
  },
  tara: {
    win: ['shut', 'own'],
    after: ['own', 'smile'],
    enter: ['fierce', 'own'],
    ease: ['shut', 'smile'],
  },
  vesper: {
    win: ['half', 'own'],
    after: ['half', 'smile'],
    enter: ['shut', 'own'],
    ease: ['half', 'smile'],
  },
}
const hash = (n: number) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return x - Math.floor(x)
}
const seed = { kaia: 1, elara: 2, rumi: 3, zuri: 4, veyra: 5, tara: 6, vesper: 7 }
// A blink takes a sixth of a second and comes every few. Some come in pairs.
export function blink(id: Identity, clock: number): Eyes | null {
  const beat = 3.1
  const t = clock / beat + seed[id] * 0.37
  const n = Math.floor(t)
  const into = (t - n) * beat - 0.3 - 2 * hash(n + seed[id] * 31)
  const twice = hash(n * 7 + seed[id]) > 0.78
  for (const at of twice ? [0, 0.27] : [0]) {
    const u = into - at
    if (u > 0 && u < 0.17) return u < 0.04 || u > 0.125 ? 'half' : 'shut'
  }
  return null
}
// Lips that follow a voice. Loud is open, and a word is never one shape.
function speak(voice: number, clock: number): Lips {
  if (voice < 0.1) return 'own'
  const round = hash(Math.floor(clock * 9)) > 0.62
  return voice > 0.62 ? 'shout' : voice > 0.3 ? (round ? 'gasp' : 'breath') : 'breath'
}
function feel(id: Identity, s: Feeling): Look {
  const { action, tick, clock, impact = 0.5, health = 1 } = s
  const way = manner[id]
  if (isAttack(action)) {
    const { start, active, end, power, special } = moves[action]
    const big = special || power >= 84
    if (tick < start - 2) return ['fierce', big ? 'clench' : 'own']
    if (tick < start + active + (big ? 8 : 3)) return ['fierce', big ? 'shout' : 'clench']
    return tick < end - 4 ? ['fierce', big ? 'breath' : 'own'] : ['own', 'own']
  }
  switch (action) {
    case 'hurt': {
      const reel = Math.max(10, s.damage ?? 16)
      if (tick > reel * 0.72) return ['half', 'grimace']
      if (s.reaction === 'body') return tick < 9 ? ['wide', 'gasp'] : ['wince', 'gasp']
      if (impact < 0.34) return ['wince', 'clench']
      return ['wince', s.reaction === 'chin' || impact > 0.72 ? 'shout' : 'grimace']
    }
    case 'tumble':
      return tick < 9 ? ['wide', 'shout'] : ['wince', 'grimace']
    case 'crumple':
      return tick < 8 ? ['wide', 'gasp'] : tick < 34 ? ['wince', 'gasp'] : ['shut', 'slack']
    case 'stagger':
      return ['wide', 'gasp']
    case 'caught':
      return ['wide', 'clench']
    case 'down':
      if (s.felled && tick < SLAM.down) return ['wince', 'shout']
      return tick < 26 ? ['wince', 'grimace'] : ['half', 'clench']
    case 'fall':
      if (tick < 7) return ['wince', 'shout']
      return tick < SLAM.fall - 9
        ? ['wide', 'gasp']
        : tick < SLAM.fall + 4
          ? ['wince', 'gasp']
          : ['out', 'slack']
    case 'throw':
    case 'burst':
      return ['fierce', tick < 9 && action === 'throw' ? 'clench' : 'shout']
    case 'block':
      return [impact > 0.5 && tick < 7 ? 'wince' : 'fierce', 'clench']
    case 'parry':
      return ['fierce', tick > 8 ? 'own' : 'smile']
    case 'guard':
    case 'step':
    case 'roll':
      return ['fierce', 'own']
    case 'win':
      // Whoever closes her eyes on it has them open again to say her line. The
      // clock of a match stops at 99, so that is the look she is left with.
      return tick < 16 ? ['own', 'breath'] : tick < (way.win[0] === 'shut' ? 60 : 92) ? way.win : way.after
    case 'intro':
      return tick > 18 && tick < 64 ? way.enter : ['own', 'own']
    case 'show': {
      // Once in a while the painting gives the player a look of its own.
      const turn = (clock + 4.2) % 9.4
      return turn > 6.6 && turn < 8.3 ? way.ease : ['own', 'own']
    }
  }
  if (s.outcome === 'lost') return (s.since ?? 0) > 20 ? ['sorrow', 'frown'] : ['wide', 'gasp']
  if (s.outcome === 'drawn') return ['half', 'breath']
  // Hurt and short of breath, twice a second.
  if (health < 0.33) return ['own', Math.sin(clock * 6.4) > -0.1 ? 'breath' : 'clench']
  return ['own', 'own']
}
export function expression(id: Identity, s: Feeling): Look {
  let [lid, mouth] = feel(id, s)
  const calm = lid === 'own' || lid === 'half' || lid === 'sorrow'
  const closing = calm && blink(id, s.clock)
  if (closing) lid = closing
  if (s.voice && s.voice >= 0.1 && lid !== 'wince' && lid !== 'out') mouth = speak(s.voice, s.clock)
  return [lid, mouth]
}
// The close-up that opens an ultimate, in seconds: a breath with her eyes shut, then
// they open on whoever is about to get it, and her mouth says how she feels.
export function vow(id: Identity, t: number): Look {
  const sure = {
    kaia: 'smile',
    elara: 'own',
    rumi: 'grin',
    zuri: 'grin',
    veyra: 'smile',
    tara: 'clench',
    vesper: 'own',
  }
  return [t < 0.3 ? 'shut' : t < 0.36 ? 'half' : 'fierce', t < 0.56 ? 'own' : (sure[id] as Lips)]
}
// The same face in a conversation. The script says how she feels, and the line
// she is on says what her mouth does.
export function speaking(id: Identity, look: Look, loud: number, clock: number): Look {
  let [lid, mouth] = look
  if (lid === 'own' || lid === 'half' || lid === 'sorrow') lid = blink(id, clock) ?? lid
  if (loud >= 0.1) mouth = speak(Math.min(0.6, loud), clock)
  return [lid, mouth]
}
