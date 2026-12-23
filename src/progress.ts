import { venues } from './arenas.ts'
import type { Arena } from './arenas.ts'
import type { Difficulty, Fight, Options, Cue } from './sim/fight.ts'
import type { Identity } from './sim/moves.ts'
import type { Style } from './sim/opponent.ts'
export const dyes = ['Original', 'Jade', 'Orchid', 'Solar'] as const
export const colors = ['#ff5133', '#2de7b7', '#da91ff', '#ffcb62']
export type Look = { coat: boolean; charm: boolean; dye: number }
export const baseLook = (): Look => ({ coat: false, charm: false, dye: 0 })
export type Track = 'arcade' | 'survival'
export type Career = {
  wins: number
  games: number
  best: number
  arcade: number
  survival: number
  parries: number
  ultimates: number
  drills: string[]
  xp: number
  look: Record<Identity, Look>
  runs: Partial<Record<`${Track}:${Identity}`, Run>>
}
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
  survival: 0,
  parries: 0,
  ultimates: 0,
  drills: [],
  xp: 0,
  look: { kaia: baseLook(), elara: baseLook() },
  runs: {},
})
export function readCareer(): Career {
  const c = initial()
  try {
    const s = JSON.parse(localStorage.getItem(careerKey) ?? '{}')
    for (const k of ['wins', 'games', 'best', 'arcade', 'survival', 'parries', 'ultimates', 'xp'] as const)
      if (Number.isSafeInteger(s[k]) && s[k] >= 0) c[k] = s[k]
    if (Array.isArray(s.drills))
      c.drills = Array.from(
        new Set<string>(
          s.drills
            .filter((r: unknown) => typeof r === 'string' && /^(kaia|elara)[.:][ABCDX^>G]+$/.test(r))
            .slice(0, 30),
        ),
      )
    for (const hero of ['kaia', 'elara'] as const) {
      c.look[hero] = cleanLook(s.look?.[hero])
      // Trust only recognized slots and validated numbers. Never restore
      // pointers, timers, players or a partially resolved move.
      for (const track of ['arcade', 'survival'] as const) {
        const key = `${track}:${hero}` as const
        const slot = s.runs?.[key]
        if (
          !slot ||
          !['rookie', 'rival', 'ace'].includes(slot.level) ||
          !Number.isSafeInteger(slot.stage) ||
          slot.stage < 1 ||
          (track === 'arcade' && slot.stage >= circuit.length)
        )
          continue
        const run = begin(track, hero, slot.level)
        run.stage = slot.stage
        if (track === 'survival') {
          if (
            !Number.isInteger(slot.hp) ||
            slot.hp < 1 ||
            slot.hp > 1000 ||
            !Number.isFinite(slot.meter) ||
            slot.meter < 0 ||
            slot.meter > 100
          )
            continue
          run.hp = slot.hp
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
    goal: 'Clear the five-stage arcade ladder',
    done: (c: Career) => c.arcade >= 1,
  },
]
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
  return list
}
export const circuit = [
  {
    arena: 'tide',
    style: 'hunter',
    title: 'First light',
    hint: 'The gym is closed for summer. Your old sparring partner has a better idea. Five stops, one last fight on the roof.',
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
] as const
export const styles: Record<Style, string> = {
  hunter: 'Pressure',
  sentinel: 'Counter',
  trickster: 'Evasion',
}
export type Run = {
  track: Track
  stage: number
  hero: Identity
  level: Difficulty
  hp: number
  meter: number
  out: boolean
  cleared: boolean
}
export function begin(track: Track, hero: Identity, level: Difficulty): Run {
  return { track, stage: 0, hero, level, hp: 1000, meter: 24, out: false, cleared: false }
}
export function bout(run: Run): {
  arena: Arena
  options: Options
  style: Style
  title: string
  hint: string
} {
  const { stage, hero, track, level } = run
  const slot = circuit[stage % circuit.length]
  const endless = track === 'survival'
  const style = slot.style
  const table: Record<Difficulty, Difficulty[]> = {
    rookie: ['rookie', 'rookie', 'rookie', 'rival', 'rival'],
    rival: ['rookie', 'rival', 'rival', 'rival', 'ace'],
    ace: ['rival', 'ace', 'ace', 'ace', 'ace'],
  }
  const difficulty = table[level][Math.min(4, endless ? Math.floor(stage / 2) : stage)]
  return {
    arena: endless ? venues[stage % venues.length] : slot.arena,
    style,
    title: slot.title,
    hint: slot.hint,
    options: {
      hero,
      mode: 'versus',
      rounds: 1,
      health: run.hp,
      meter: run.meter,
      difficulty,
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
  tally(g: Fight, cues: Cue[]) {
    for (const c of cues) {
      if (c.side !== 0) continue
      if (c.event === 'parry') this.parries++
      if (c.event === 'hit' && c.chain === 'G+X' && !g.sequence) this.ultimates++
    }
  }
  finish(g: Fight) {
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
    this.xp = (won ? 40 : 12) + Math.min(15, g.best * 3) + (won && g.options.difficulty === 'ace' ? 15 : 0)
    if (run) {
      run.out = !won
      if (won) {
        run.stage++
        if (run.track === 'survival') {
          c.survival = Math.max(c.survival, run.stage)
          run.hp = Math.min(1000, g.players[0].health + 190)
          run.meter = g.players[0].power
        } else if (run.stage >= circuit.length) {
          run.cleared = true
          c.arcade++
          this.xp += 80
        }
      }
      const key = `${run.track}:${run.hero}` as const
      if (run.cleared || (run.out && run.track === 'survival') || run.stage === 0) delete c.runs[key]
      else c.runs[key] = { ...run, out: false }
    }
    c.xp += this.xp
    this.save()
  }
  save() {
    this.saved = saveCareer(this.career)
    this.rewards = awards(this.career).filter((name) => !this.startAwards.includes(name))
  }
}
