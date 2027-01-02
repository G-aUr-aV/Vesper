import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'

const types = {
  '.glb': 'model/gltf-binary',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
}
const inline = (file) => {
  const type = types[path.extname(file)]
  assert.ok(type, 'Unknown asset ' + file)
  return 'data:' + type + ';base64,' + fs.readFileSync(file).toString('base64')
}
const assets = Object.fromEntries(
  fs
    .readdirSync('dist/art')
    .sort()
    .map((name) => [name, inline('dist/art/' + name)]),
)
const output = 'release'
fs.mkdirSync(output, { recursive: true })
let doc = fs.readFileSync('dist/index.html', 'utf8')
doc = doc.replace(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/g, (_, file) => {
  const source = path.join('dist', file)
  const css = fs
    .readFileSync(source, 'utf8')
    .replace(
      /url\(([^)]+)\)/g,
      (_, f) => 'url(' + inline(path.join(path.dirname(source), f.replace(/['"]/g, ''))) + ')',
    )
  return '<style>' + css + '</style>'
})
// A file opened from disk has no home screen to go to and nothing beside it.
doc = doc.replace(/\s*<link\s[^>]*rel="(?:manifest|apple-touch-icon)"[^>]*>/g, '')
// Vite produces one module for this single-page build. Fail closed if the
// entry format changes instead of trying to strip arbitrary HTML tags.
const entries = fs.readdirSync('dist/assets').filter((name) => /^index-[a-zA-Z0-9_-]+\.js$/.test(name))
assert.equal(entries.length, 1, 'Expected one Vite entry point')
const entry = entries[0]
const tag = `<script type="module" crossorigin src="./assets/${entry}"></script>`
const parts = doc.split(tag)
assert.equal(parts.length, 2, 'Unexpected Vite module tag')
doc = parts.join('')
assert.ok(!doc.toLowerCase().includes('<script'), 'Unexpected additional script')
const script = fs.readFileSync(path.join('dist/assets', entry), 'utf8')
assert.ok(script.length > 10000)
assert.ok(doc.includes('data:font/woff2;base64,'))
assert.ok(!doc.includes('src="./assets/'))
assert.ok(!doc.includes('href="./'))
const safe = (x) => x.replace(/<\/script/gi, '<\\/script')
const notice = fs.readFileSync('dist/credits.txt', 'utf8').replaceAll('--', '- -')
doc = doc.replace(
  '</body>',
  () =>
    `<!--\n${notice}\n--><script>window.vesperArt=${safe(JSON.stringify(assets))}</script><script type="module">${safe(script)}</script></body>`,
)
const html = path.join(output, 'Vesper.html')
fs.writeFileSync(html, doc)
const zip = path.resolve(output, 'Vesper-Sites.zip')
const tmp = zip + '.part.zip'
if (fs.existsSync(tmp)) throw new Error('Incomplete ZIP from an earlier run: ' + tmp)
execFileSync('zip', ['-q', '-r', '-X', '-9', tmp, '.'], { cwd: 'dist' })
execFileSync('unzip', ['-tq', tmp])
fs.renameSync(tmp, zip)
// Ship only a named set of project sources. No local environment, private
// settings, browser cache or deployment identity should enter the handoff.
const source = path.resolve(output, 'Vesper-Source.zip')
const files = [
  '.gitignore',
  '.prettierrc.json',
  'package.json',
  'package-lock.json',
  'vite.config.ts',
  'tsconfig.json',
  'LICENSE',
  'README.md',
  'CONTRIBUTING.md',
  'SECURITY.md',
  'index.html',
]
const include = (dir, pattern) => {
  for (const name of fs.readdirSync(dir, { recursive: true }).sort()) {
    if (pattern.test(name) && !name.split(path.sep).some((p) => p.startsWith('.'))) {
      const file = path.join(dir, name)
      if (fs.lstatSync(file).isFile()) files.push(file)
    }
  }
}
include('src', /\.(ts|js|css)$/)
include('server', /\.(ts|mjs)$/)
include('drizzle', /\.sql$/)
include('tests', /\.mjs$/)
include('tools', /\.(mjs|py|txt)$/)
include('docs', /\.(md|jpg|mp4)$/)
include('public', /\.(webp|glb|png|txt|mp3|jpg|webmanifest)$/)
for (const file of [
  '.studio/duo.png',
  '.studio/challengers.png',
  '.studio/shrine.png',
  '.studio/neon.png',
  '.studio/summit.png',
  '.studio/tide.png',
  '.studio/insignia.png',
  '.studio/sunset.png',
  '.studio/nightfall.png',
  '.studio/hair-sample-female.vrm',
]) {
  if (fs.existsSync(file) && fs.lstatSync(file).isFile()) files.push(file)
}
const scratch = source + '.part.zip'
if (fs.existsSync(scratch)) throw new Error('Incomplete ZIP from an earlier run: ' + scratch)
execFileSync('zip', ['-q', '-X', '-6', scratch, ...files])
execFileSync('unzip', ['-tq', scratch])
fs.renameSync(scratch, source)
const films = ['Vesper-Exhibition.mp4', 'Vesper-Challengers.mp4'].map((file) => path.join(output, file))
const report =
  [html, zip, path.join(output, 'Vesper-Worker.zip'), source, ...films]
    .filter((f) => fs.existsSync(f))
    .map((f) => {
      const content = fs.readFileSync(f)
      return createHash('sha256').update(content).digest('hex') + '  ' + path.basename(f)
    })
    .join('\n') + '\n'
fs.writeFileSync(output + '/SHA256SUMS', report)
console.log(report)
