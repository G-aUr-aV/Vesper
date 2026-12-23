export type Identity = 'kaia' | 'elara'
export const hands = ['jab', 'cross', 'hook', 'upper', 'body', 'smash', 'hammer', 'clinch'] as const
export const legs = [
  'low',
  'push',
  'round',
  'axe',
  'wheel',
  'side',
  'sweep',
  'knee',
  'lift',
  'meteor',
  'scissor',
] as const
export type Strike = (typeof hands)[number] | (typeof legs)[number]
export type State =
  | 'ready'
  | 'step'
  | 'jump'
  | 'roll'
  | 'parry'
  | 'throw'
  | 'caught'
  | 'down'
  | 'stagger'
  | 'landing'
  | 'tumble'
  | 'guard'
  | 'hurt'
  | 'block'
  | 'fall'
  | 'win'
  | 'intro'
  | 'show'
  | Strike
export type Button = 'A' | 'B' | 'C' | 'D' | 'X'
export type Height = 'high' | 'mid' | 'low'
export type Move = {
  name: string
  start: number
  active: number
  end: number
  range: number
  power: number
  travel: number
  level: Height
  tracking: number
  stun: number
  special: boolean
}
function attack(
  name: string,
  start: number,
  active: number,
  end: number,
  range: number,
  power: number,
  travel: number,
  level: Height = 'mid',
  tracking = 0.32,
  stun = 17,
  special = false,
): Move {
  return { name, start, active, end, range, power, travel, level, tracking, stun, special }
}
// Distances in metres, time in 60 Hz combat ticks.
export const moves: Record<Strike, Move> = {
  clinch: attack('Throw', 10, 3, 36, 1.025, 131, 0.113, 'high', 0.23, 24),
  jab: attack('Jab', 7, 3, 19, 1.02, 44, 0.13, 'high', 0.24, 15),
  cross: attack('Cross', 10, 4, 26, 1.085, 72, 0.23, 'high', 0.25),
  hook: attack('Check hook', 11, 4, 27, 0.96, 89, 0.1, 'high', 0.48, 20),
  upper: attack('Rising fist', 13, 4, 34, 1.071, 95, 0.265, 'mid', 0.25, 25),
  body: attack('Liver shot', 9, 4, 24, 0.992, 72, 0.23),
  smash: attack('Redline', 18, 5, 44, 1.13, 194, 0.67, 'mid', 0.31, 31, true),
  low: attack('Low kick', 11, 4, 27, 1.22, 66, 0.12, 'low', 0.45),
  push: attack('Teep', 12, 4, 32, 1.287, 88, 0.2, 'mid', 0.28, 21),
  round: attack('Roundhouse', 14, 4, 35, 1.29, 123, 0.3, 'high', 0.4, 22),
  axe: attack('Axe kick', 16, 4, 37, 1.2, 133, 0.23, 'mid', 0.32, 22),
  wheel: attack('Moonfall', 21, 5, 49, 1.41, 201, 0.56, 'high', 0.57, 31, true),
  side: attack('Side kick', 12, 4, 33, 1.297, 99, 0.22, 'mid', 0.24, 22),
  sweep: attack('Reap', 15, 5, 39, 1.29, 111, 0.24, 'low', 0.53, 23),
  knee: attack('Knee', 11, 5, 30, 0.953, 106, 0.32, 'mid', 0.29, 24),
  lift: attack('Sky arc', 14, 4, 35, 1.22, 91, 0.214, 'mid', 0.31, 23),
  hammer: attack('Hammer fist', 7, 7, 23, 1.113, 78, 0.0, 'mid', 0.33, 20),
  meteor: attack('Tiger knee', 8, 9, 25, 1.057, 119, 0.0, 'mid', 0.38, 23),
  scissor: attack('Starfall', 10, 8, 26, 1.34, 117, 0.0, 'mid', 0.49, 23),
}
export const launches = (s: State) => s === 'upper' || s === 'lift'
export const inFlight = (s: State) => s === 'meteor' || s === 'scissor' || s === 'hammer'
export const roster = {
  kaia: {
    name: 'Kaia',
    school: 'Kickboxing',
    title: 'The Redshift',
    special: 'Redline',
    ultimate: 'Scarlet Rush',
    throwName: 'Cinder drop',
    airKick: 'meteor',
    launcher: 'upper',
    moves: { A: 'jab', B: 'cross', C: 'low', D: 'round', X: 'smash' },
    chain: {
      AA: 'body',
      AB: 'cross',
      AC: 'low',
      AD: 'knee',
      BA: 'hook',
      BC: 'push',
      CB: 'upper',
      AAB: 'upper',
      ABC: 'sweep',
      ABD: 'round',
      BAD: 'knee',
      BCA: 'hook',
      CBA: 'hook',
      ABDX: 'smash',
      AABX: 'smash',
      AAD: 'knee',
      AADA: 'cross',
      AADAB: 'upper',
      AADABX: 'smash',
    },
    routes: [
      ['Ignition', 'AAB'],
      ['Flare kick', 'ABD'],
      ['Switchback', 'ABC'],
      ['Overdrive', 'ABDX'],
      ['Afterburn', 'AADAB'],
      ['Supernova', 'AADABX'],
    ],
  },
  elara: {
    name: 'Elara',
    school: 'Taekwondo',
    title: 'The Afterglow',
    special: 'Moonfall',
    ultimate: 'Lunar Eclipse',
    throwName: 'Silk reaper',
    airKick: 'scissor',
    launcher: 'lift',
    moves: { A: 'jab', B: 'cross', C: 'low', D: 'side', X: 'wheel' },
    chain: {
      AA: 'hook',
      AC: 'low',
      AD: 'side',
      BA: 'body',
      BD: 'push',
      CD: 'round',
      CC: 'low',
      DC: 'low',
      DD: 'round',
      ACC: 'sweep',
      ACD: 'axe',
      CDA: 'hook',
      CDD: 'axe',
      DCA: 'hook',
      BDB: 'cross',
      CDDX: 'wheel',
      ACDX: 'wheel',
      ADA: 'cross',
      ADAB: 'push',
      ADABD: 'axe',
      ADABDX: 'wheel',
    },
    routes: [
      ['Blue hour', 'ACD'],
      ['Crescent', 'CDD'],
      ['High tide', 'ACC'],
      ['Eclipse', 'CDDX'],
      ['Nightfall', 'ADABD'],
      ['Blue nova', 'ADABDX'],
    ],
  },
} as const
// Captured when a button goes down, so movement during recovery can't
// change a queued technique. A named string always has priority over a turn.
export function directional(id: Identity, button: Button, toward: number): Strike | undefined {
  if (toward > 0.66) {
    if (button === 'B') return roster[id].launcher
    if (button === 'D') return id === 'kaia' ? 'knee' : 'axe'
  } else if (toward < -0.66) {
    if (button === 'A') return 'hook'
    if (button === 'C') return 'sweep'
    if (button === 'D') return 'push'
  }
}
export const finales: Record<Identity, readonly [Strike, number][]> = {
  kaia: [
    ['body', 47],
    ['knee', 64],
    ['smash', 158],
  ],
  elara: [
    ['side', 47],
    ['axe', 64],
    ['wheel', 158],
  ],
}
export function nextStrike(id: Identity, string: string, input: Button): Strike {
  return (roster[id].chain as Partial<Record<string, Strike>>)[string + input] ?? roster[id].moves[input]
}
export const isAttack = (a: State): a is Strike => Object.hasOwn(moves, a)
