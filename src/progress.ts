import { crown, venues } from './arenas.ts'
import type { Arena } from './arenas.ts'
import { HP } from './sim/fight.ts'
import { levels } from './sim/levels.ts'
import type { Difficulty, Fight, Options, Cue } from './sim/fight.ts'
import type { Playable } from './sim/moves.ts'
import { counterpart, identities, isIdentity, opponents, roster, star } from './sim/moves.ts'
import type { Identity } from './sim/moves.ts'
import type { Style } from './sim/opponent.ts'
import type { Grade } from './tally.ts'
export const dyes = ['Original', 'Jade', 'Orchid', 'Solar'] as const
export const colors = ['#ff5133', '#2de7b7', '#da91ff', '#ffcb62']
// Orchid is what Veyra wears already, and Solar is Tara's own saffron. Both are
// given something they haven't got, for the same unlock.
const own: Partial<Record<Identity, [number, string, string]>> = {
  veyra: [2, 'Scarlet', '#ff4257'],
  tara: [3, 'Glacier', '#79c3ff'],
}
export function dyeFor(hero: Identity, dye: number): [name: string, color: string] {
  const [at, name, color] = own[hero] ?? [-1, '', '']
  return at === dye ? [name, color] : [dyes[dye], colors[dye]]
}
export type Look = { coat: boolean; charm: boolean; dye: number }
export const baseLook = (): Look => ({ coat: false, charm: false, dye: 0 })
// Contrast takes precedence in a mirror. Leave both saved looks alone,
// even if they use the same unlock. Change only the second seat's dye.
export function opposingLook(hero: Identity, rival: Identity, first: Look, second: Look): Look {
  if (hero !== rival || first.dye !== second.dye) return second
  const alt = hero === 'elara' ? 3 : hero === 'zuri' ? 2 : 1
  return { ...second, dye: first.dye === alt ? 0 : alt }
}
export type Track = 'arcade' | 'survival'
export type Career = {
  wins: number
  games: number
  best: number
  arcade: number
  /** Times the evening star has been beaten. The first one opens her door. */
  stars: number
  survival: number
  parries: number
  ultimates: number
  drills: string[]
  /** Finished the guided first lesson. */
  lesson: boolean
  xp: number
  look: Record<Identity, Look>
  runs: Partial<Record<`${Track}:${Identity}`, Run>>
  // The best grade earned with each fighter.
  grades: Partial<Record<Identity, Grade>>
}
const order = ['D', 'C', 'B', 'A', 'S'] as const
export const careerKey = 'vesper.career.1'
export function cleanLook(x?: Partial<Look>): Look {
  return {
    coat: x?.coat === true,
    charm: x?.charm === true,
    dye: Number.isInteger(x?.dye) && x!.dye! >= 0 && x!.dye! < dyes.length ? x!.dye! : 0,
  }
}
const initial = (): Career => ({
  wins: 0,
  games: 0,
  best: 0,
  arcade: 0,
  stars: 0,
  survival: 0,
  parries: 0,
  ultimates: 0,
  drills: [],
  lesson: false,
  xp: 0,
  // The evening star has no wardrobe. She always comes as she is.
  look: Object.fromEntries([...identities, star].map((id) => [id, baseLook()])) as Career['look'],
  runs: {},
  grades: {},
})
export function readCareer(): Career {
  const c = initial()
  try {
    const s = JSON.parse(localStorage.getItem(careerKey) ?? '{}')
    for (const k of [
      'wins',
      'games',
      'best',
      'arcade',
      'stars',
      'survival',
      'parries',
      'ultimates',
      'xp',
    ] as const)
      if (Number.isSafeInteger(s[k]) && s[k] >= 0) c[k] = s[k]
    c.lesson = s.lesson === true
    if (Array.isArray(s.drills))
      c.drills = Array.from(
        new Set<string>(
          s.drills
            .filter(
              (r: unknown) =>
                typeof r === 'string' &&
                isIdentity(r.split(/[.:]/)[0]) &&
                /^[a-z]+[.:][ABCDX^>G]{1,6}$/.test(r),
            )
            .slice(0, identities.length * 14),
        ),
      )
    for (const hero of identities) {
      c.look[hero] = cleanLook(s.look?.[hero])
      if (order.includes(s.grades?.[hero])) c.grades[hero] = s.grades[hero]
      // Trust only recognized slots and validated numbers. Never restore
      // pointers, timers, players or a partially resolved move.
      for (const track of ['arcade', 'survival'] as const) {
        const key = `${track}:${hero}` as const
        const slot = s.runs?.[key]
        if (
          !slot ||
          !levels.includes(slot.level) ||
          !Number.isSafeInteger(slot.stage) ||
          slot.stage < 1 ||
          (track === 'arcade' && slot.stage >= circuit.length)
        )
          continue
        const run = begin(track, hero, slot.level)
        run.stage = slot.stage
        if (track === 'survival') {
          // A run saved before the health bar grew keeps the same share of it.
          const full = slot.full === HP ? HP : 1000
          if (
            !Number.isInteger(slot.hp) ||
            slot.hp < 1 ||
            slot.hp > full ||
            !Number.isFinite(slot.meter) ||
            slot.meter < 0 ||
            slot.meter > 100
          )
            continue
          run.hp = Math.round((slot.hp / full) * HP)
          run.meter = slot.meter
        }
        c.runs[key] = run
      }
      if (!coatReady(c)) c.look[hero].coat = false
      if (!charmReady(c)) c.look[hero].charm = false
      if (!dyeReady(c, c.look[hero].dye)) c.look[hero].dye = 0
    }
  } catch {
    /* Storage is optional in offline and private windows. */
  }
  return c
}
export function saveCareer(c: Career) {
  try {
    localStorage.setItem(careerKey, JSON.stringify(c))
    return true
  } catch {
    return false
  }
}
export const milestones = [
  { name: 'First steps', goal: 'Finish the first lesson', done: (c: Career) => c.lesson },
  { name: 'First blood', goal: 'Win a fight', done: (c: Career) => c.wins >= 1 },
  { name: 'Break the rhythm', goal: 'Land a five-hit combo', done: (c: Career) => c.best >= 5 },
  {
    name: 'Second nature',
    goal: 'Complete three different drills',
    done: (c: Career) => c.drills.length >= 3,
  },
  { name: 'Turn the tide', goal: 'Parry three attacks', done: (c: Career) => c.parries >= 3 },
  { name: 'Showstopper', goal: 'Land a full ultimate', done: (c: Career) => c.ultimates >= 1 },
  { name: 'Iron will', goal: 'Win three Survival bouts in a row', done: (c: Career) => c.survival >= 3 },
  {
    name: 'Last train home',
    goal: 'Clear Arcade',
    done: (c: Career) => c.arcade >= 1,
  },
  {
    name: 'Evening star',
    goal: 'Beat the one who waits after the last stop',
    done: (c: Career) => c.stars >= 1,
  },
]
// Whoever has beaten her once may meet her again, and choose her arena.
export const crowned = (c: Career) => c.stars > 0
export const coatReady = (c: Career) => c.arcade > 0 || c.xp >= 240
export const charmReady = (c: Career) => c.wins > 0 || c.drills.length >= 3
export const dyeReady = (c: Career, dye: number) =>
  dye < 2 || (dye === 2 ? c.best >= 4 || c.xp >= 90 : c.survival >= 3 || c.xp >= 420)
export function awards(c: Career) {
  const list = milestones.filter((m) => m.done(c)).map((m) => m.name)
  if (coatReady(c)) list.push('Ceremony coat')
  if (charmReady(c)) list.push('Headpieces')
  if (dyeReady(c, 2)) list.push('Orchid')
  if (dyeReady(c, 3)) list.push('Solar')
  if (crowned(c)) list.push('Vesper', 'Evenfall')
  return list
}
export const circuit = [
  {
    arena: 'tide',
    style: 'hunter',
    title: 'First light',
    hint: 'The gym is closed for summer. The whole crew has a better idea. Five stops, one last fight on the roof.',
  },
  {
    arena: 'summit',
    style: 'sentinel',
    title: 'Thin air',
    hint: 'The cold shortens your breath. Bait a kick and step inside before your rival can reset.',
  },
  {
    arena: 'neon',
    style: 'trickster',
    title: 'Last express',
    hint: 'One train left tonight. Catch a sidestep with a low kick, or turn a missed punch into a throw.',
  },
  {
    arena: 'shrine',
    style: 'sentinel',
    title: 'Still water',
    hint: 'A familiar guard. Use a throw to open it, then hold your ground for a parry.',
  },
  {
    arena: 'panorama',
    style: 'hunter',
    title: 'Same roof',
    hint: 'The old receipt is still tucked inside a glove. One fight left. Loser buys noodles.',
  },
  // No one told them about this one.
  {
    arena: crown,
    style: 'trickster',
    title: 'Evening star',
    hint: 'The others went ahead for noodles. The sun went down, and the light stayed.',
  },
] as const
// Survival goes round the five places on the map.
const rota = circuit.slice(0, venues.length)
const finals = {
  rumi: 'The docks are quiet. Zuri taps four beats against her heart. Rumi answers, glove to glove. This time the whole roof keeps count.',
  zuri: 'Rumi left an empty chair by the ring for the drummer they lost. Zuri lays her scarf over it and takes the first step.',
  veyra: 'Tara holds up the missing page. “The last move was never written down.” Veyra closes the book.',
  tara: 'The archive is safe. Veyra wants one last thing for the record. A lesson, full speed, from the last keeper of the gate.',
}
export type Run = {
  track: Track
  stage: number
  hero: Playable
  level: Difficulty
  hp: number
  meter: number
  out: boolean
  cleared: boolean
  /** How much health a full bar held when this run was saved. */
  full?: number
}
// What a Survival win gives back.
export const MEND = 480
export function begin(track: Track, hero: Playable, level: Difficulty): Run {
  return { track, stage: 0, hero, level, hp: HP, meter: 24, out: false, cleared: false }
}
export function bout(run: Run): {
  arena: Arena
  options: Options & { rival: Identity }
  style: Style
  title: string
  hint: string
} {
  const { stage, hero, track, level } = run
  const endless = track === 'survival'
  const slot = endless ? rota[stage % rota.length] : circuit[stage]
  // Put each fighter's personal rivalry on the rooftop. Survival rotates
  // the order every five fights without repeating the last opponent.
  const last = counterpart(hero)
  const ladder = [...opponents(hero).filter((id) => id !== last), last]
  const lap = endless ? Math.floor(stage / ladder.length) : 0
  const summit = !endless && slot.arena === crown
  const rival = summit ? star : ladder[(stage + lap) % ladder.length]
  const style = endless && lap > 0 ? slot.style : roster[rival].tactic
  // Each stop is a step up, and the evening star is the last of them. She
  // brings a kit of her own, so her step is a small one.
  const table: Record<Difficulty, number[]> = {
    rookie: [0, 0.1, 0.25, 0.45, 0.7, 0.9],
    rival: [0.1, 0.3, 0.55, 0.8, 1.15, 1.75],
    veteran: [1.2, 1.5, 1.7, 1.85, 2, 2.3],
    ace: [2.35, 2.55, 2.8, 3, 3, 3.6],
  }
  const climb = table[level][summit ? 5 : Math.min(4, endless ? Math.floor(stage / 2) : stage)]
  // A Rookie pulls her punches on purpose. Past the easiest climb nobody does,
  // so the first stops are a Rival at half strength instead.
  const rung = Math.max(level === 'rookie' ? 0 : 1, Math.floor(climb))
  const difficulty = levels[rung]
  const edge = Math.round((climb - rung) * 100) / 100
  return {
    arena: endless ? venues[stage % venues.length] : slot.arena,
    style,
    title: slot.title,
    hint: stage === 4 && hero in finals ? finals[hero as keyof typeof finals] : slot.hint,
    options: {
      hero,
      rival,
      mode: 'versus',
      // Two quick stops to warm up. After that somebody has to win twice.
      rounds: endless || stage < 2 ? 1 : 2,
      health: run.hp,
      meter: run.meter,
      difficulty,
      ...(edge && { edge }),
      style,
      entrance: stage === 0,
    },
  }
}
export class Progress {
  career = readCareer()
  run: Run | null = null
  saved = true
  rewards: string[] = []
  xp = 0
  // Whether the last fight beat the best grade with that fighter.
  record = false
  private scored: Fight | null = null
  private startAwards: string[] = []
  private parries = 0
  private ultimates = 0
  resume(track: Track, hero: Identity): Run | null {
    const slot = this.career.runs[`${track}:${hero}`]
    return slot ? { ...slot } : null
  }
  start() {
    this.rewards = []
    this.xp = 0
    this.scored = null
    this.record = false
    this.parries = this.ultimates = 0
    this.startAwards = awards(this.career)
  }
  drill(hero: Identity, route: string) {
    const key = hero + ':' + route
    if (this.career.drills.includes(key)) return false
    this.startAwards = awards(this.career)
    this.career.drills.push(key)
    this.career.xp += 15
    this.save()
    return true
  }
  learn() {
    if (this.career.lesson) return false
    this.startAwards = awards(this.career)
    this.career.lesson = true
    this.career.xp += 60
    this.save()
    return true
  }
  tally(g: Fight, cues: Cue[]) {
    for (const c of cues) {
      if (c.side !== 0) continue
      if (c.event === 'parry') this.parries++
      if (c.event === 'hit' && c.chain === 'G+X' && !g.sequence) this.ultimates++
    }
  }
  finish(g: Fight, grade?: Grade) {
    if (g.phase !== 'result' || g.options.mode !== 'versus' || this.scored === g) return
    this.scored = g
    const won = g.result === 0,
      c = this.career,
      run = this.run
    c.games++
    c.parries += this.parries
    c.ultimates += this.ultimates
    c.best = Math.max(c.best, g.best)
    if (won) c.wins++
    const hero = g.players[0].id
    if (won && grade && order.indexOf(grade) > order.indexOf(c.grades[hero]!)) {
      c.grades[hero] = grade
      this.record = true
    }
    this.xp =
      (won ? 40 : 12) +
      Math.min(15, g.best * 3) +
      (won ? { rookie: 0, rival: 0, veteran: 8, ace: 15 }[g.options.difficulty] : 0)
    if (run) {
      run.out = !won
      if (won) {
        run.stage++
        if (run.track === 'survival') {
          c.survival = Math.max(c.survival, run.stage)
          run.hp = Math.min(HP, g.players[0].health + MEND)
          run.meter = g.players[0].power
        } else if (run.stage >= circuit.length) {
          run.cleared = true
          c.arcade++
          c.stars++
          this.xp += 80
        }
      }
      const key = `${run.track}:${run.hero}` as const
      if (run.cleared || (run.out && run.track === 'survival') || run.stage === 0) delete c.runs[key]
      else c.runs[key] = { ...run, out: false, full: HP }
    }
    c.xp += this.xp
    this.save()
  }
  save() {
    this.saved = saveCareer(this.career)
    this.rewards = awards(this.career).filter((name) => !this.startAwards.includes(name))
  }
}
