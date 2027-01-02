import { readFile, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { HP, Fight, idle } from '../src/sim/fight.ts'
import {
  armored,
  crushes,
  finales,
  identities,
  inFlight,
  launches,
  moves,
  roster,
  star,
  yields,
} from '../src/sim/moves.ts'
import { command, duration, outcome, techniques } from '../src/training.ts'

// Writes docs/Moves.md from the rules the game itself plays by, so the list
// can't drift away from the fight. tests/docs.test.mjs fails when it has.
//   npm run docs

const keys = { A: 'J', B: 'K', C: 'U', D: 'I', X: 'L' }
const minus = (v) => (v > 0 ? '+' + v : String(v).replace('-', '−'))
const press = (route) => Array.from(route, (b) => keys[b]).join(' ')

/** Plays a route on a rival who stands still, and adds up what it did to her. */
export function play(hero, route) {
  const g = new Fight({ hero, rival: 'kaia', mode: 'lab', difficulty: 'rival', seed: 1 })
  for (let i = 0; i < duration(route) + 90 || g.sequence; i++) g.step(command(route, i) ?? idle())
  return { hits: g.best, damage: g.scored[0] }
}

/** Every way to get a strike out, in the order a player would try them. */
function ways(id) {
  const f = roster[id]
  const list = [
    ...Object.entries(f.moves).map(([b, s]) => [s, `**${keys[b]}**`]),
    [f.launcher, '→ + **K**'],
    [f.forward, '→ + **I**'],
    ...Object.entries(f.back).map(([b, s]) => [s, `← + **${keys[b]}**`]),
    [f.rush, 'Dash in, **I**'],
    ['clinch', 'Guard + **J**'],
    ['hammer', 'Jump, **J** or **K**'],
    [f.airKick, 'Jump, **U** or **I**'],
  ]
  // What only comes out of a string goes last.
  const order = (strike) => list.findIndex(([s]) => s === strike) + 1 || Infinity
  return {
    strikes: techniques(id).sort((a, b) => order(a) - order(b) || 0),
    way: (strike) =>
      list
        .filter(([s]) => s === strike)
        .map(([, way]) => way)
        .join(' · ') || 'In a string',
  }
}

function notes(s) {
  const list = []
  if (launches(s)) list.push('Launches')
  if (crushes(s)) list.push('Crumples')
  if (armored(s)) list.push('Armored')
  if (moves[s].special) list.push('Full bar, spends half')
  if (s !== 'sunder' && yields(s)) list.push(moves[s].special ? 'Your turn with **I**' : 'Your turn')
  return list.join(', ') || '·'
}

const table = (head, rows) =>
  [head, head.map(() => '---'), ...rows].map((r) => `| ${r.join(' | ')} |`).join('\n')

function section(id) {
  const f = roster[id]
  const { strikes: every, way } = ways(id)
  const ultimate = finales[id].map(([s]) => moves[s].name).join(', ')
  const strings = f.routes.map(([name, route]) => {
    const { hits, damage } = play(id, route)
    return [`**${name}**`, press(route), hits, damage, Math.round((100 * damage) / HP) + '%']
  })
  const total = play(id, 'GX').damage
  const strikes = every.map((s) => {
    const m = moves[s]
    const grab = s === 'clinch'
    const after = outcome(s)
    const cell = (v) => (typeof v === 'number' ? minus(v) : v)
    return [
      grab ? f.throwName : m.name,
      way(s),
      grab ? 'Throw' : m.level[0].toUpperCase() + m.level.slice(1),
      m.start,
      grab ? 'Down' : cell(after.clean),
      grab || inFlight(s) ? '·' : cell(after.guarded),
      grab ? f.grab : m.power,
      m.range.toFixed(2),
      grab ? 'Ground only' : notes(s),
    ]
  })
  return `## ${f.name}

**${f.school} · ${f.title}**

- **Trait, ${f.trait.name}:** ${f.trait.line}
- **Signature, ${f.special}** (L): ${f.tip}
- **Ultimate, ${f.ultimate}** (Guard + L): ${ultimate}. ${total} damage, ${Math.round((100 * total) / HP)}% of a full health bar.

${table(['String', 'Keys', 'Hits', 'Damage', 'Of a full bar'], strings)}

${table(['Strike', 'How', 'Height', 'Starts', 'On hit', 'On guard', 'Damage', 'Reach', 'Notes'], strikes)}`
}

export function movelist() {
  return `# Move lists

Every string and every strike in Vesper, with its numbers. This page is written by \`npm run docs\` from the same files the game plays by, and a test fails if the two ever disagree. For what the words mean, see [The game](Game.md#words-worth-knowing). For when to use what, see the [player’s guide](Guide.md).

**Jump to** ${[...identities, star].map((id) => `[${roster[id].name}](#${id})`).join(' · ')}

## How to read it

Keys are the keyboard’s. The same buttons elsewhere:

| | First strike | Second strike | Low | Heavy | Arts | Guard | Dash | Jump |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **Keyboard** | J | K | U | I | L | Space | Shift | E |
| **Second player** | 1 | 2 | 4 | 5 | 3 | 6 | 7 | 8 |
| **Controller** | X | Y | A | B | RB | LT | RT | Up |
| **Touch** | Jab | Cross | Low | Kick | Arts | Guard | Dash | Stick up |

On a phone some fighters have names of their own for the first, second and heavy buttons. → means toward your rival and ← away from her.

- **Strings** are measured on a rival who stands still, landed from the first hit to the last. Strings with an **L** need a full power bar. A full health bar is ${HP.toLocaleString('en-US')}.
- **Height:** a standing guard stops high and mid, a low guard stops low and ducks high. A throw goes through a standing guard. Duck it, jump, hit first or break free.
- **Starts** is how many frames pass before the strike can land. A frame is a sixtieth of a second.
- **On hit** and **On guard** say how many frames sooner you can move than your rival. A minus means she moves first. A miss costs 6 to 12 frames more.
- **Damage** is one clean hit on its own. Later hits of a combo pay less, and counter-hits pay more.
- **Reach** is in metres, from one fighter’s center to the other’s.
- **Launches** sends her up for an air juggle. **Crumples** folds a rival who is caught in the middle of an attack. **Armored** walks through one high or mid blow while Tara’s trait is ready. **Your turn** means that whoever guards it gets to hit back first with **J**, or with **I** after a signature.

${[...identities].map(section).join('\n\n')}

## ${roster[star].name}

*The last opponent. You meet her at the end of Arcade, and nobody can pick her.*

${section(star).split('\n').slice(2).join('\n')}
`
}

/** The page as it should stand on disk. */
export async function page(file = 'docs/Moves.md') {
  const { format, resolveConfig } = await import('prettier')
  return format(movelist(), { ...(await resolveConfig(file)), parser: 'markdown' })
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const file = 'docs/Moves.md'
  const text = await page(file)
  if (text === (await readFile(file, 'utf8').catch(() => ''))) console.log(file, 'is up to date')
  else {
    await writeFile(file, text)
    console.log('Wrote', file)
  }
}
