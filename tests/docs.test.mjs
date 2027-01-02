import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import { page, play } from '../tools/movelist.mjs'
import { roster } from '../src/sim/moves.ts'

const pages = [
  'README.md',
  'CONTRIBUTING.md',
  'SECURITY.md',
  ...readdirSync('docs')
    .filter((f) => f.endsWith('.md'))
    .map((f) => 'docs/' + f),
]
// The way GitHub turns a heading into an address.
const slug = (heading) =>
  heading
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/\s/g, '-')
const prose = (file) => readFileSync(file, 'utf8').replace(/^```[\s\S]*?^```$/gm, '')
const anchors = (file) => {
  const seen = new Map()
  return new Set(
    [...prose(file).matchAll(/^#{1,6} (.+)$/gm)].map(([, heading]) => {
      const name = slug(heading)
      const n = seen.get(name) ?? 0
      seen.set(name, n + 1)
      return n ? `${name}-${n}` : name
    }),
  )
}
test('the move lists say what the game does', async () => {
  assert.equal(readFileSync('docs/Moves.md', 'utf8'), await page(), 'run npm run docs')
})
test('every string in the move lists lands in full', () => {
  for (const [hero, { routes }] of Object.entries(roster))
    for (const [name, route] of routes)
      assert.equal(play(hero, route).hits, route.length, `${hero}: ${name}`)
})
test('every link and picture in the docs leads somewhere', () => {
  let links = 0
  for (const file of pages)
    for (const [, target] of prose(file).matchAll(/\]\(([^)\s]+)\)/g)) {
      if (/^[a-z]+:/.test(target)) continue
      links++
      const [path, anchor] = target.split('#')
      const to = path ? normalize(join(dirname(file), path)) : file
      assert.ok(existsSync(to), `${file} points at ${target}`)
      if (anchor) assert.ok(anchors(to).has(anchor), `${file} points at ${target}`)
    }
  assert.ok(links > 40, String(links))
})
