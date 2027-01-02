// The six who can be chosen. The evening star only comes to those who climb to
// her, so nothing that picks a fighter, online or off, can pick her.
export const identities = ['kaia', 'elara', 'rumi', 'zuri', 'veyra', 'tara'] as const
export type Playable = (typeof identities)[number]
export const star = 'vesper'
export type Identity = Playable | typeof star
export const isIdentity = (value: unknown): value is Playable =>
  typeof value === 'string' && (identities as readonly string[]).includes(value)
export const counterpart = (hero: Identity): Playable =>
  hero === star ? 'kaia' : identities[identities.indexOf(hero) ^ 1]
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
  'ember',
  'dempsey',
  'spiral',
  'ram',
  'nightfall',
  'eventide',
  'moonrise',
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
  'glide',
  'compass',
  'comet',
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
  | 'crumple'
  | 'burst'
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
  jab: attack('Jab', 7, 3, 18, 1.05, 46, 0.24, 'high', 0.24, 15),
  cross: attack('Cross', 10, 4, 25, 1.085, 88, 0.23, 'high', 0.25),
  hook: attack('Check hook', 11, 4, 27, 1.16, 89, 0.24, 'high', 0.48, 20),
  upper: attack('Rising fist', 13, 4, 33, 1.09, 122, 0.265, 'mid', 0.25, 25),
  body: attack('Liver shot', 9, 4, 23, 1.08, 86, 0.23),
  smash: attack('Redline', 18, 5, 44, 1.13, 184, 0.67, 'mid', 0.31, 31, true),
  low: attack('Low kick', 11, 4, 27, 1.22, 71, 0.15, 'low', 0.45),
  push: attack('Teep', 12, 4, 32, 1.287, 70, 0.2, 'mid', 0.28, 21),
  round: attack('Roundhouse', 13, 4, 33, 1.29, 116, 0.3, 'high', 0.4, 22),
  axe: attack('Axe kick', 15, 4, 35, 1.17, 92, 0.38, 'mid', 0.32, 22),
  wheel: attack('Moonfall', 21, 5, 49, 1.36, 254, 0.56, 'high', 0.57, 31, true),
  side: attack('Side kick', 12, 4, 31, 1.257, 90, 0.22, 'mid', 0.24, 22),
  sweep: attack('Reap', 15, 5, 39, 1.29, 111, 0.24, 'low', 0.53, 23),
  knee: attack('Knee', 11, 5, 29, 0.97, 126, 0.41, 'mid', 0.29, 24),
  lift: attack('Sky arc', 14, 4, 35, 1.24, 84, 0.214, 'mid', 0.31, 23),
  hammer: attack('Hammer fist', 7, 7, 23, 1.113, 78, 0.0, 'mid', 0.33, 20),
  meteor: attack('Tiger knee', 8, 9, 25, 1.057, 119, 0.0, 'mid', 0.38, 23),
  scissor: attack('Starfall', 10, 8, 26, 1.34, 150, 0.0, 'mid', 0.49, 23),
  // Rumi · tight inside punching. Even C and D stay on the gloves.
  flick: attack('Flicker', 7, 3, 19, 1.07, 51, 0.2, 'high', 0.22, 14),
  straight: attack('Piston', 10, 3, 25, 1.17, 76, 0.28, 'high', 0.25, 17),
  shovel: attack('Rib dig', 13, 4, 27, 1.2, 78, 0.26, 'low', 0.33, 17),
  overhand: attack('Overhand', 13, 4, 35, 1.185, 118, 0.46, 'mid', 0.28, 24),
  gazelle: attack('Gazelle hook', 12, 4, 29, 1.17, 80, 0.354, 'high', 0.49, 19),
  corkscrew: attack('Corkscrew', 12, 4, 33, 1.052, 80, 0.3, 'mid', 0.28, 24),
  dive: attack('Comet fist', 8, 9, 25, 1.112, 129, 0, 'mid', 0.39, 24),
  // Zuri · ginga, rising spins, and inverted kicks.
  galopante: attack('Galopante', 7, 4, 20, 1.058, 57, 0.32, 'high', 0.33, 16),
  rasteira: attack('Rasteira', 11, 4, 29, 1.23, 74, 0.223, 'low', 0.51, 19),
  armada: attack('Armada', 14, 4, 34, 1.24, 100, 0.308, 'high', 0.54, 22),
  parafuso: attack('Parafuso', 14, 4, 34, 1.225, 94, 0.274, 'mid', 0.35, 23),
  sunwheel: attack('Sunwheel', 21, 6, 49, 1.395, 152, 0.57, 'mid', 0.52, 31, true),
  au: attack('Air compass', 10, 9, 27, 1.28, 81, 0, 'mid', 0.49, 23),
  crescent: attack('Queixada', 11, 4, 31, 1.256, 94, 0.321, 'high', 0.45, 21),
  // Veyra · open-palm traps and circular steps.
  chop: attack('Silk cut', 7, 3, 19, 1.08, 57, 0.17, 'high', 0.32, 15),
  palm: attack('Orchid palm', 10, 4, 25, 1.131, 86, 0.23, 'mid', 0.29, 18),
  silk: attack('Thread needle', 11, 4, 31, 1.098, 99, 0.283, 'high', 0.24, 19),
  fan: attack('Fan rise', 13, 4, 34, 1.131, 104, 0.242, 'mid', 0.36, 24),
  mirror: attack('Glass reversal', 19, 4, 46, 1.161, 164, 0.52, 'mid', 0.33, 31, true),
  thorn: attack('Falling thorn', 9, 8, 25, 1.157, 108, 0, 'mid', 0.4, 24),
  lotus: attack('Lotus rake', 11, 5, 28, 1.199, 82, 0.196, 'low', 0.47, 17),
  willow: attack('Willow heel', 12, 5, 32, 1.24, 108, 0.308, 'mid', 0.44, 23),
  reel: attack('Silk reel', 15, 4, 38, 1.243, 119, 0.24, 'low', 0.52, 22),
  iris: attack('Iris split', 13, 4, 32, 1.29, 116, 0.279, 'high', 0.4, 22),
  // Tara · a crouched animal guard that uncoils into elbows and heel strikes.
  knuckle: attack('Tiger paw', 7, 3, 20, 1.06, 57, 0.155, 'high', 0.29, 16),
  elbow: attack('Horn elbow', 11, 4, 30, 1.0, 92, 0.42, 'mid', 0.41, 19),
  sunder: attack('Citadel', 22, 5, 52, 1.097, 155, 0.734, 'mid', 0.26, 33, true),
  maul: attack('Bear maul', 14, 4, 37, 1.11, 130, 0.43, 'mid', 0.32, 24),
  talon: attack('Talon rake', 11, 4, 28, 1.107, 98, 0.239, 'high', 0.45, 19),
  anklet: attack('Ankle cut', 11, 5, 30, 1.217, 78, 0.175, 'low', 0.38, 18),
  tusk: attack('White tusk', 14, 4, 35, 1.207, 93, 0.23, 'mid', 0.36, 24),
  sickle: attack('Sickle heel', 14, 5, 35, 1.31, 103, 0.33, 'high', 0.47, 24),
  stomp: attack('Earth step', 14, 5, 36, 1.16, 116, 0.25, 'low', 0.3, 23),
  pounce: attack('Panther fall', 9, 9, 26, 1.251, 113, 0, 'mid', 0.36, 24),
  heartbeat: attack('Heartbreaker', 16, 4, 43, 1.095, 180, 0.68, 'mid', 0.31, 30, true),
  cabecada: attack('Cabeçada', 10, 4, 26, 1.06, 86, 0.352, 'mid', 0.29, 19),
  ponteira: attack('Ponteira', 12, 4, 32, 1.302, 117, 0.218, 'mid', 0.23, 21),
  // Rush strikes · each school's answer to open space. Dash forward, then D.
  ember: attack('Flashpoint', 14, 4, 35, 1.19, 128, 0.62, 'mid', 0.27, 24),
  glide: attack('Icebreaker', 13, 6, 36, 1.32, 80, 0.7, 'low', 0.3, 21),
  dempsey: attack('Dempsey roll', 11, 6, 31, 1.14, 100, 0.5, 'mid', 0.42, 24),
  compass: attack('Meia lua', 14, 6, 35, 1.32, 109, 0.42, 'high', 0.58, 24),
  spiral: attack('Ink spiral', 13, 4, 33, 1.17, 116, 0.5, 'mid', 0.47, 23),
  ram: attack('Gate ram', 15, 6, 39, 1.02, 145, 0.82, 'mid', 0.24, 26),
  // Vesper · what the evening star adds to six borrowed schools. A falling sky
  // no side step gets round, a kick from across the ring, a long shadow along
  // the boards, and the palm that lifts.
  nightfall: attack('Nightfall', 25, 6, 58, 1.6, 196, 0.34, 'mid', 1.3, 33, true),
  comet: attack('Comet', 17, 6, 42, 1.4, 124, 0.94, 'mid', 0.3, 25),
  eventide: attack('Eventide', 13, 5, 31, 1.42, 84, 0.2, 'low', 0.66, 19),
  moonrise: attack('Moonrise', 14, 5, 37, 1.17, 104, 0.25, 'mid', 0.4, 24),
}
// Where a clean strike lands decides how the body takes it. The renderer
// reads this, and combat never does, so a look can change without a rule.
export type Reaction = 'head' | 'body' | 'legs' | 'chin' | 'spin' | 'crown'
const gut = new Set<Strike>([
  'body',
  'knee',
  'push',
  'side',
  'elbow',
  'palm',
  'maul',
  'ponteira',
  'cabecada',
  'willow',
  'meteor',
  'dempsey',
  'spiral',
  'ram',
  'smash',
  'sunder',
  'comet',
  'mirror',
])
const turning = new Set<Strike>([
  'hook',
  'round',
  'gazelle',
  'armada',
  'crescent',
  'sickle',
  'wheel',
  'sunwheel',
  'iris',
  'overhand',
  'compass',
  'au',
  'scissor',
])
// Blows that come down on her from above.
const falling = new Set<Strike>(['axe', 'hammer', 'nightfall'])
// The tick on which a falling body meets the floor.
export const SLAM = { fall: 25, down: 15 }
export function reaction(move: Strike): Reaction {
  if (moves[move].level === 'low') return 'legs'
  if (launches(move) || move === 'heartbeat') return 'chin'
  if (falling.has(move)) return 'crown'
  return gut.has(move) ? 'body' : turning.has(move) ? 'spin' : 'head'
}
// Blows that travel from the lead side across the body. Everything else comes
// over from the rear. Mirrored stances make this the same for both seats.
const leading = new Set<Strike>([
  'hook',
  'gazelle',
  'talon',
  'galopante',
  'dempsey',
  'chop',
  'silk',
  'side',
  'axe',
  'low',
  'lotus',
  'willow',
  'anklet',
  'crescent',
  'iris',
])
export const fromLead = (s: Strike) => leading.has(s)
// One committed strike per school folds a rival who was mid-swing. The
// reward for reading a windup is a full combo, not only a bigger number.
const crushers = new Set<Strike>([
  'hook',
  'ember',
  'axe',
  'overhand',
  'body',
  'armada',
  'silk',
  'spiral',
  'maul',
  'ram',
])
export const crushes = (s: State) => crushers.has(s as Strike)
// A clean one of these puts her on the floor.
export const fells = (s: Strike) => moves[s].special || s === 'sweep' || s === 'reel'
// How long a break that met a guard leaves its spender standing there.
export const EMPTY = 38
/** How long a guarded blow holds the guard that met it. */
export const guardStun = (s: Strike) => Math.max(6, Math.round(0.36 * moves[s].stun))
// Every heavy blow that meets a guard hands the turn over: any first strike let
// go right then gets there before she can guard or swing again.
export const yields = (s: Strike) => !inFlight(s) && guardStun(s) - (moves[s].end - moves[s].start) <= -9
// A signature also shoves her back, out of reach of all but a Kick.
export const answer = (s: Strike) => (moves[s].special ? 'D' : 'A')
// Tara walks through one blow while these wind up. See Fight.absorbs.
export const armored = (s: State) =>
  s === 'elbow' || s === 'maul' || s === 'tusk' || s === 'ram' || s === 'sunder'
// Heavy contact carries a body into the ring's light fence.
export const heavy = (s: Strike) => moves[s].special || moves[s].power >= 96 || s === 'sickle'
export const launches = (s: State) =>
  s === 'upper' ||
  s === 'lift' ||
  s === 'corkscrew' ||
  s === 'parafuso' ||
  s === 'fan' ||
  s === 'tusk' ||
  s === 'moonrise'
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
    rush: 'ember',
    trait: { name: 'Redshift', line: 'Every clean hit stokes an ember. Each one adds power and pace.' },
    build: { forward: 2.72, back: 2.17, side: 2.29, dash: 1.04, retreat: 1, slip: 1, jump: 0.087 },
    grab: 122,
    moves: { A: 'jab', B: 'cross', C: 'low', D: 'round', X: 'smash' },
    chain: {
      AA: 'body',
      AB: 'cross',
      AC: 'low',
      AD: 'knee',
      BA: 'hook',
      BC: 'push',
      CB: 'upper',
      CD: 'round',
      DA: 'hook',
      AAB: 'upper',
      ABC: 'sweep',
      ABD: 'round',
      BAD: 'knee',
      BCA: 'hook',
      CBA: 'hook',
      ABDX: 'smash',
      AABX: 'smash',
      AAD: 'knee',
      AADA: 'jab',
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
    rush: 'glide',
    trait: { name: 'Afterglow', line: 'Kicks that land on the very tip of their reach hit much harder.' },
    build: { forward: 2.54, back: 2.38, side: 2.2, dash: 1, retreat: 1.1, slip: 1, jump: 0.091 },
    grab: 119,
    moves: { A: 'jab', B: 'cross', C: 'low', D: 'side', X: 'wheel' },
    chain: {
      AA: 'hook',
      AC: 'low',
      AD: 'side',
      BA: 'body',
      BD: 'push',
      CD: 'side',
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
    throwName: 'Corner lift',
    airKick: 'dive',
    launcher: 'corkscrew',
    forward: 'gazelle',
    back: { A: 'hook', C: 'shovel', D: 'body' },
    tactic: 'hunter',
    tip: 'Heartbreaker slips under highs and grabs as you wind up. Use it to get inside a jab.',
    rush: 'dempsey',
    trait: {
      name: 'Sugar step',
      line: 'A step slips high attacks. The punch that follows it hits harder.',
    },
    build: { forward: 2.96, back: 2.05, side: 2.34, dash: 1.1, retreat: 1, slip: 1.02, jump: 0.087 },
    grab: 125,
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
      AAC: 'body',
      ACB: 'corkscrew',
      BAD: 'overhand',
      CBA: 'body',
      CBD: 'overhand',
      AAD: 'gazelle',
      AACB: 'corkscrew',
      AACX: 'heartbeat',
      BADX: 'heartbeat',
      AADX: 'heartbeat',
      CBAD: 'straight',
      CBADB: 'corkscrew',
      CBADBX: 'heartbeat',
    },
    routes: [
      ['One two low', 'AAC'],
      ['Spring load', 'AACB'],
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
    rush: 'compass',
    trait: {
      name: 'Ginga',
      line: 'Make a rival miss and your next strike lands as a crushing counter-hit.',
    },
    build: { forward: 2.76, back: 2.22, side: 2.58, dash: 1.04, retreat: 1.02, slip: 1.07, jump: 0.09 },
    grab: 127,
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
    rush: 'spiral',
    trait: {
      name: 'Petals',
      line: 'Perfect guards and parries store petals. The next clean hit spends them all.',
    },
    build: { forward: 2.5, back: 2.17, side: 2.52, dash: 1, retreat: 1, slip: 1.06, jump: 0.086 },
    grab: 117,
    moves: { A: 'chop', B: 'palm', C: 'lotus', D: 'willow', X: 'mirror' },
    chain: {
      AA: 'silk',
      AB: 'palm',
      AC: 'lotus',
      AD: 'iris',
      BC: 'lotus',
      BD: 'iris',
      CA: 'chop',
      CB: 'palm',
      CD: 'willow',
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
    rush: 'ram',
    trait: {
      name: 'Bastion',
      line: 'Once her heavy strikes are moving, they walk through one blow. Lows, throws and signatures go straight through.',
    },
    build: { forward: 2.44, back: 1.98, side: 2.1, dash: 1, retreat: 0.94, slip: 0.96, jump: 0.085 },
    grab: 142,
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
  // The last opponent. One strike from every school, and four of her own.
  vesper: {
    name: 'Vesper',
    school: 'Every school',
    title: 'The Evening Star',
    special: 'Nightfall',
    ultimate: 'Every Last Round',
    throwName: 'Event horizon',
    airKick: 'scissor',
    launcher: 'moonrise',
    forward: 'ponteira',
    back: { A: 'silk', C: 'reel', D: 'willow' },
    tactic: 'trickster',
    tip: 'Nightfall lands all around her. Guard it or back away, because a side step stays inside it.',
    rush: 'comet',
    trait: {
      name: 'Afterlight',
      line: 'At half health she puts the sky out. From then on her clean hits land twice.',
    },
    build: { forward: 2.6, back: 2.25, side: 2.6, dash: 1.12, retreat: 1.1, slip: 1.1, jump: 0.088 },
    grab: 126,
    moves: { A: 'chop', B: 'cross', C: 'eventide', D: 'crescent', X: 'nightfall' },
    chain: {
      AA: 'hook',
      AB: 'cross',
      AC: 'eventide',
      AD: 'side',
      BA: 'gazelle',
      BC: 'eventide',
      BD: 'axe',
      CA: 'chop',
      CD: 'crescent',
      DA: 'silk',
      DB: 'elbow',
      DD: 'armada',
      AAB: 'elbow',
      ABD: 'axe',
      BAD: 'iris',
      DDB: 'overhand',
      BADX: 'nightfall',
      DDBX: 'nightfall',
      AABD: 'sickle',
      AABDX: 'nightfall',
    },
    routes: [
      ['First light', 'AAB'],
      ['Golden hour', 'ABD'],
      ['Long shadow', 'BAD'],
      ['Blue hour', 'DDB'],
      ['Dead of night', 'DDBX'],
      ['Small hours', 'AABDX'],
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
    ['body', 77],
    ['knee', 108],
    ['smash', 264],
  ],
  elara: [
    ['side', 77],
    ['axe', 108],
    ['wheel', 264],
  ],
  rumi: [
    ['flick', 49],
    ['shovel', 82],
    ['gazelle', 105],
    ['heartbeat', 212],
  ],
  zuri: [
    ['crescent', 95],
    ['armada', 123],
    ['sunwheel', 230],
  ],
  veyra: [
    ['chop', 65],
    ['iris', 113],
    ['silk', 82],
    ['mirror', 188],
  ],
  tara: [
    ['elbow', 113],
    ['tusk', 125],
    ['sunder', 210],
  ],
  // The signature of each of the six, in the order they signed the book.
  vesper: [
    ['smash', 45],
    ['wheel', 51],
    ['heartbeat', 49],
    ['sunwheel', 51],
    ['mirror', 49],
    ['sunder', 59],
    ['nightfall', 173],
  ],
}
export function nextStrike(id: Identity, string: string, input: Button): Strike {
  return (roster[id].chain as Partial<Record<string, Strike>>)[string + input] ?? roster[id].moves[input]
}
// True when no named string carries on from here, so this strike may send a
// body across the ring instead of holding it in place for the next link.
export const closes = (id: Identity, string: string) =>
  !Object.keys(roster[id].chain).some((s) => s.length > string.length && s.startsWith(string))
export const isAttack = (a: State): a is Strike => Object.hasOwn(moves, a)
