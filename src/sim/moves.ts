export const identities = ['kaia', 'elara', 'rumi', 'zuri', 'veyra', 'tara'] as const
export type Identity = (typeof identities)[number]
export const isIdentity = (value: unknown): value is Identity =>
  typeof value === 'string' && (identities as readonly string[]).includes(value)
export const counterpart = (hero: Identity): Identity => identities[identities.indexOf(hero) ^ 1]
export const opponents = (hero: Identity) => identities.filter((id) => id !== hero)
export const hands = [
  'jab',
  'cross',
  'hook',
  'upper',
  'body',
  'smash',
  'hammer',
  'clinch',
  'flick',
  'straight',
  'shovel',
  'overhand',
  'gazelle',
  'corkscrew',
  'dive',
  'galopante',
  'heartbeat',
  'cabecada',
  'chop',
  'palm',
  'silk',
  'fan',
  'mirror',
  'thorn',
  'knuckle',
  'elbow',
  'sunder',
  'maul',
  'talon',
] as const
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
  'ponteira',
  'rasteira',
  'armada',
  'parafuso',
  'sunwheel',
  'au',
  'crescent',
  'lotus',
  'willow',
  'reel',
  'iris',
  'anklet',
  'tusk',
  'sickle',
  'stomp',
  'pounce',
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
  // Rumi · tight inside punching. Even C and D stay on the gloves.
  flick: attack('Flicker', 6, 3, 18, 1.008, 39, 0.14, 'high', 0.22, 14),
  straight: attack('Piston', 9, 3, 23, 1.06, 63, 0.25, 'high', 0.25, 17),
  shovel: attack('Rib dig', 10, 4, 26, 0.974, 62, 0.225, 'low', 0.33, 17),
  overhand: attack('Overhand', 13, 4, 33, 1.092, 109, 0.44, 'mid', 0.28, 24),
  gazelle: attack('Gazelle hook', 12, 4, 29, 1.053, 89, 0.354, 'high', 0.49, 19),
  corkscrew: attack('Corkscrew', 12, 4, 33, 1.052, 91, 0.3, 'mid', 0.28, 24),
  dive: attack('Comet fist', 8, 9, 25, 1.112, 112, 0, 'mid', 0.39, 24),
  // Zuri · ginga, rising spins, and inverted kicks.
  galopante: attack('Galopante', 8, 4, 21, 1.048, 48, 0.32, 'high', 0.33, 16),
  rasteira: attack('Rasteira', 12, 4, 31, 1.274, 69, 0.223, 'low', 0.51, 18),
  armada: attack('Armada', 17, 4, 37, 1.308, 116, 0.308, 'high', 0.54, 22),
  parafuso: attack('Parafuso', 15, 4, 36, 1.225, 96, 0.274, 'mid', 0.35, 23),
  sunwheel: attack('Sunwheel', 21, 6, 49, 1.395, 191, 0.57, 'mid', 0.52, 31, true),
  au: attack('Air compass', 10, 9, 27, 1.323, 119, 0, 'mid', 0.49, 23),
  crescent: attack('Queixada', 12, 4, 31, 1.256, 89, 0.321, 'high', 0.45, 21),
  // Veyra · open-palm traps and circular steps.
  chop: attack('Silk cut', 7, 3, 20, 1.064, 43, 0.126, 'high', 0.32, 15),
  palm: attack('Orchid palm', 10, 4, 26, 1.131, 71, 0.23, 'mid', 0.29, 18),
  silk: attack('Thread needle', 12, 4, 31, 1.098, 86, 0.283, 'high', 0.24, 19),
  fan: attack('Fan rise', 13, 4, 34, 1.131, 93, 0.242, 'mid', 0.36, 24),
  mirror: attack('Glass reversal', 19, 4, 46, 1.161, 173, 0.52, 'mid', 0.33, 31, true),
  thorn: attack('Falling thorn', 9, 8, 25, 1.157, 113, 0, 'mid', 0.4, 24),
  lotus: attack('Lotus rake', 11, 5, 30, 1.199, 66, 0.196, 'low', 0.47, 17),
  willow: attack('Willow heel', 14, 5, 35, 1.267, 108, 0.308, 'mid', 0.44, 23),
  reel: attack('Silk reel', 16, 4, 38, 1.243, 109, 0.24, 'low', 0.52, 22),
  iris: attack('Iris split', 13, 4, 32, 1.29, 99, 0.279, 'high', 0.4, 22),
  // Tara · a crouched animal guard that uncoils into elbows and heel strikes.
  knuckle: attack('Tiger paw', 8, 3, 22, 1.022, 52, 0.21, 'high', 0.29, 16),
  elbow: attack('Horn elbow', 11, 4, 29, 0.965, 86, 0.35, 'mid', 0.41, 19),
  sunder: attack('Citadel', 22, 5, 52, 1.097, 188, 0.734, 'mid', 0.26, 33, true),
  maul: attack('Bear maul', 14, 4, 37, 1.11, 112, 0.43, 'mid', 0.32, 24),
  talon: attack('Talon rake', 11, 4, 28, 1.107, 84, 0.239, 'high', 0.45, 19),
  anklet: attack('Ankle cut', 12, 5, 31, 1.217, 73, 0.175, 'low', 0.38, 18),
  tusk: attack('White tusk', 14, 4, 35, 1.207, 99, 0.23, 'mid', 0.36, 24),
  sickle: attack('Sickle heel', 16, 5, 39, 1.35, 126, 0.33, 'high', 0.47, 24),
  stomp: attack('Earth step', 14, 5, 36, 1.16, 98, 0.25, 'low', 0.3, 23),
  pounce: attack('Panther fall', 9, 9, 26, 1.251, 126, 0, 'mid', 0.36, 24),
  heartbeat: attack('Heartbreaker', 16, 4, 43, 1.095, 179, 0.68, 'mid', 0.31, 30, true),
  cabecada: attack('Cabeçada', 11, 4, 28, 1.003, 78, 0.352, 'mid', 0.29, 19),
  ponteira: attack('Ponteira', 12, 4, 32, 1.302, 91, 0.218, 'mid', 0.23, 21),
}
export const launches = (s: State) =>
  s === 'upper' || s === 'lift' || s === 'corkscrew' || s === 'parafuso' || s === 'fan' || s === 'tusk'
export const inFlight = (s: State) =>
  s === 'meteor' ||
  s === 'scissor' ||
  s === 'hammer' ||
  s === 'dive' ||
  s === 'au' ||
  s === 'thorn' ||
  s === 'pounce'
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
    forward: 'knee',
    back: { A: 'hook', C: 'sweep', D: 'push' },
    tactic: 'hunter',
    tip: 'Redline drives through open space. Punish a missed kick from outside jab range.',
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
    forward: 'axe',
    back: { A: 'hook', C: 'sweep', D: 'push' },
    tactic: 'sentinel',
    tip: 'Moonfall catches sidesteps at long range. Watch for opponents who duck the high spin.',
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
  rumi: {
    name: 'Rumi',
    school: 'Peek-a-boo boxing',
    title: 'The Candy Comet',
    special: 'Heartbreaker',
    ultimate: 'Sugar Crash',
    throwName: 'Ring out',
    airKick: 'dive',
    launcher: 'corkscrew',
    forward: 'gazelle',
    back: { A: 'hook', C: 'shovel', D: 'body' },
    tactic: 'hunter',
    tip: 'Heartbreaker slips under highs and grabs as you wind up. Use it to get inside a jab.',
    moves: { A: 'flick', B: 'straight', C: 'shovel', D: 'overhand', X: 'heartbeat' },
    chain: {
      AA: 'straight',
      AB: 'straight',
      AC: 'shovel',
      AD: 'gazelle',
      BA: 'body',
      BC: 'shovel',
      CA: 'flick',
      CB: 'gazelle',
      DA: 'hook',
      AAC: 'shovel',
      ACB: 'corkscrew',
      BAD: 'overhand',
      CBA: 'body',
      CBD: 'overhand',
      AAD: 'gazelle',
      BADX: 'heartbeat',
      AADX: 'heartbeat',
      CBAD: 'straight',
      CBADB: 'corkscrew',
      CBADBX: 'heartbeat',
    },
    routes: [
      ['One two low', 'AAC'],
      ['Spring load', 'ACB'],
      ['Split decision', 'BAD'],
      ['Bell ringer', 'BADX'],
      ['Sugar high', 'CBADB'],
      ['Punch drunk', 'CBADBX'],
    ],
  },
  zuri: {
    name: 'Zuri',
    school: 'Capoeira',
    title: 'The Sun Chaser',
    special: 'Sunwheel',
    ultimate: 'Solar Spiral',
    throwName: 'Vingativa',
    airKick: 'au',
    launcher: 'parafuso',
    forward: 'ponteira',
    back: { A: 'galopante', C: 'sweep', D: 'crescent' },
    tactic: 'trickster',
    tip: 'Sunwheel vaults over lows and arcs across sidesteps. Time it against a sweep.',
    moves: { A: 'galopante', B: 'cabecada', C: 'rasteira', D: 'armada', X: 'sunwheel' },
    chain: {
      AB: 'cabecada',
      AC: 'rasteira',
      AD: 'crescent',
      BA: 'galopante',
      BD: 'ponteira',
      CA: 'galopante',
      CD: 'crescent',
      DC: 'rasteira',
      DD: 'crescent',
      ABD: 'armada',
      ACD: 'parafuso',
      DCD: 'armada',
      CDA: 'galopante',
      DCA: 'galopante',
      ABDX: 'sunwheel',
      DCDX: 'sunwheel',
      CDAC: 'rasteira',
      CDACD: 'armada',
      CDACDX: 'sunwheel',
    },
    routes: [
      ['Roda', 'ABD'],
      ['Skyline', 'ACD'],
      ['Undertow', 'DCD'],
      ['Sun shower', 'DCDX'],
      ['Boa volta', 'CDACD'],
      ['Heliotrope', 'CDACDX'],
    ],
  },
  veyra: {
    name: 'Veyra',
    school: 'Baguazhang',
    title: 'The Night Archivist',
    special: 'Glass reversal',
    ultimate: 'Black Iris',
    throwName: 'Silk knot',
    airKick: 'thorn',
    launcher: 'fan',
    forward: 'iris',
    back: { A: 'silk', C: 'reel', D: 'willow' },
    tactic: 'sentinel',
    tip: 'Glass reversal catches a high or mid strike during startup. Lows, throws and signatures beat it.',
    moves: { A: 'chop', B: 'palm', C: 'lotus', D: 'willow', X: 'mirror' },
    chain: {
      AA: 'silk',
      AB: 'palm',
      AC: 'lotus',
      BC: 'lotus',
      BD: 'iris',
      CA: 'chop',
      CB: 'palm',
      DA: 'silk',
      DC: 'lotus',
      AAB: 'fan',
      ABC: 'reel',
      BDA: 'silk',
      CBA: 'silk',
      DAB: 'palm',
      BDAX: 'mirror',
      DABX: 'mirror',
      DABC: 'lotus',
      DABCB: 'palm',
      DABCBX: 'mirror',
    },
    routes: [
      ['Petal lift', 'AAB'],
      ['Loose thread', 'ABC'],
      ['Still water', 'BDA'],
      ['Obsidian', 'BDAX'],
      ['Infinity knot', 'DABCB'],
      ['Looking glass', 'DABCBX'],
    ],
  },
  tara: {
    name: 'Tara',
    school: 'Kalaripayattu',
    title: 'The Last Sentinel',
    special: 'Citadel',
    ultimate: 'Temple Quake',
    throwName: 'Pillar fall',
    airKick: 'pounce',
    launcher: 'tusk',
    forward: 'maul',
    back: { A: 'talon', C: 'stomp', D: 'push' },
    tactic: 'hunter',
    tip: 'Citadel breaks a held guard in one hit. Commit when your rival is too late to step aside or parry.',
    moves: { A: 'knuckle', B: 'elbow', C: 'anklet', D: 'sickle', X: 'sunder' },
    chain: {
      AA: 'talon',
      AB: 'elbow',
      AD: 'sickle',
      BA: 'knuckle',
      BC: 'anklet',
      CA: 'talon',
      CD: 'sickle',
      DB: 'elbow',
      DC: 'stomp',
      AAD: 'maul',
      ABD: 'tusk',
      BCB: 'elbow',
      CAB: 'elbow',
      DBC: 'stomp',
      AADX: 'sunder',
      DBCX: 'sunder',
      BCBA: 'talon',
      BCBAD: 'maul',
      BCBADX: 'sunder',
    },
    routes: [
      ['Twin claws', 'AAD'],
      ['Sky tusk', 'ABD'],
      ['Broken step', 'DBC'],
      ['Gatecrash', 'DBCX'],
      ['Lion march', 'BCBAD'],
      ['Monsoon', 'BCBADX'],
    ],
  },
} as const
// These windows are shared by collision detection and the CPU's delayed
// response to an observed windup. A throw can be slipped but never parried.
export function intercept(stance: State, tick: number, incoming: Strike) {
  switch (stance) {
    case 'heartbeat':
      if (tick >= 2 && tick <= 12 && moves[incoming].level === 'high') return 'slip'
      break
    case 'sunwheel':
      if (tick >= 5 && tick <= 21 && moves[incoming].level === 'low') return 'vault'
      break
    case 'mirror':
      if (
        tick >= 3 &&
        tick <= 13 &&
        incoming !== 'clinch' &&
        moves[incoming].level !== 'low' &&
        !moves[incoming].special
      )
        return 'parry'
  }
}
// Captured when a button goes down, so movement during recovery can't
// change a queued technique. A named string always has priority over a turn.
export function directional(id: Identity, button: Button, toward: number): Strike | undefined {
  if (toward > 0.66) {
    if (button === 'B') return roster[id].launcher
    if (button === 'D') return roster[id].forward
  } else if (toward < -0.66) {
    if (button === 'A' || button === 'C' || button === 'D') return roster[id].back[button]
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
  rumi: [
    ['flick', 29],
    ['shovel', 49],
    ['gazelle', 63],
    ['heartbeat', 128],
  ],
  zuri: [
    ['crescent', 57],
    ['armada', 74],
    ['sunwheel', 138],
  ],
  veyra: [
    ['chop', 39],
    ['iris', 68],
    ['silk', 49],
    ['mirror', 113],
  ],
  tara: [
    ['elbow', 68],
    ['tusk', 75],
    ['sunder', 126],
  ],
}
export function nextStrike(id: Identity, string: string, input: Button): Strike {
  return (roster[id].chain as Partial<Record<string, Strike>>)[string + input] ?? roster[id].moves[input]
}
export const isAttack = (a: State): a is Strike => Object.hasOwn(moves, a)
