// Assemble the complete browser game and the same authoritative lobby used
// in development. The Worker does not depend on an external file service.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { gzipSync } from 'node:zlib'
import { build } from 'esbuild'
import sharp from 'sharp'
import { identities } from '../src/sim/moves.ts'
import { themes } from '../src/sound.ts'
const release = path.resolve('release')
const dest = path.resolve('.temp/worker-bundle')
fs.mkdirSync(release, { recursive: true })
fs.mkdirSync(path.join(dest, 'worker'), { recursive: true })
fs.mkdirSync(path.join(dest, 'drizzle'), { recursive: true })
const types = {
  html: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  woff: 'font/woff',
  woff2: 'font/woff2',
  glb: 'model/gltf-binary',
  webp: 'image/webp',
  mp3: 'audio/mpeg',
  png: 'image/png',
  jpg: 'image/jpeg',
  webmanifest: 'application/manifest+json',
}
const etagOf = (data) => '"' + createHash('sha256').update(data).digest('hex').slice(0, 20) + '"'
function resource(type, data) {
  const gz = gzipSync(data, { level: 9 })
  const zip = gz.byteLength < data.byteLength * 0.9
  const etag = etagOf(data)
  return [type, zip, etag, (zip ? gz : data).toString('base64')]
}
const files = {}
for (const file of fs.readdirSync('dist', { recursive: true }).sort()) {
  const abs = path.join('dist', file)
  const info = fs.lstatSync(abs)
  if (info.isDirectory()) continue
  assert.ok(
    info.isFile() && !file.split(path.sep).some((n) => n.startsWith('.')),
    'Unexpected build input ' + file,
  )
  const type = types[path.extname(file).slice(1)]
  assert.ok(type, 'Unknown content type for ' + file)
  const data = fs.readFileSync(abs)
  files['/' + file.split(path.sep).join('/')] = resource(type, data)
}
assert.ok(files['/index.html'] && files['/credits.txt'])
for (const hero of identities) {
  for (const suffix of [
    '.glb',
    '.webp',
    '-art.mp3',
    '-intro.mp3',
    '-attack.mp3',
    '-hurt.mp3',
    '-ult.mp3',
    '-win.mp3',
  ]) {
    const url = '/art/' + hero + suffix
    assert.ok(files[url], 'Missing ' + url)
  }
}
const {
  outputFiles: [worker],
} = await build({
  entryPoints: ['server/worker.ts'],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  platform: 'browser',
  minify: true,
  legalComments: 'inline',
  write: false,
})
// A hosted Worker may weigh 10 MB. The newer arena themes alone take 4, so they
// stay out of it and the game plays the rooftop theme there. The LAN kit has
// no such limit and gets the whole game.
const lan = path.resolve('.temp/lan-arena.mjs')
fs.writeFileSync(lan, 'const RESOURCE_FILES=' + JSON.stringify(files) + ';\n' + worker.text)
// Tell only the reduced build to use Midnight from the start. Probing for
// the omitted tracks would otherwise cause a 404 on every new arena.
const html = fs.readFileSync('dist/index.html', 'utf8').replace('<html ', '<html data-rooftop-music ')
assert.ok(html.includes('<html data-rooftop-music '))
files['/index.html'] = resource(types.html, Buffer.from(html))
for (const [venue, { clip }] of Object.entries(themes)) {
  const url = '/art/' + clip + '.mp3'
  assert.ok(files[url], 'Missing ' + url)
  if (venue !== 'panorama') delete files[url]
}
// The second faces and the floors are pictures nobody reads up close on the
// hosted page, so they travel there in a smaller encoding. Every browser that
// can draw the game reads WOFF2, so the older copies of the fonts stay home.
const light = (url) => /^\/art\/(\w+-face|(\w+-)?mat)\.webp$/.test(url)
for (const url of Object.keys(files)) {
  if (url.endsWith('.woff')) delete files[url]
  if (!light(url)) continue
  const data = await sharp(Buffer.from(files[url][3], 'base64')).webp({ quality: 60, effort: 6 }).toBuffer()
  files[url] = [types.webp, false, etagOf(data), data.toString('base64')]
}
assert.equal(Object.keys(files).filter(light).length, identities.length + Object.keys(themes).length)
const moduleText = 'const RESOURCE_FILES=' + JSON.stringify(files) + ';\n' + worker.text
const size = gzipSync(moduleText, { level: 9 }).length
console.log(
  'Worker bundle',
  Object.keys(files).length,
  'files,',
  Buffer.byteLength(moduleText),
  'bytes,',
  size,
  'gzip bytes',
)
assert.ok(size < 10 * 1024 * 1024, 'Worker exceeds the release size budget')
fs.writeFileSync(path.join(dest, 'worker/index.js'), moduleText)
const migrations = fs
  .readdirSync('drizzle')
  .filter((n) => /^\d+[-_a-z0-9]*\.sql$/i.test(n))
  .sort()
  .map((file) => 'drizzle/' + file)
assert.ok(migrations.length > 0)
for (const file of migrations) fs.copyFileSync(file, path.join(dest, file))
fs.writeFileSync(
  path.join(dest, 'README.md'),
  `# Vesper Aftershock · Worker

Includes all local gameplay, graphics, sound, fonts and online matchmaking.
The single module at \`worker/index.js\` exports an ES module fetch handler.
Bind a D1 database named \`DB\`, then apply pending migrations in \`drizzle/\` in order.
For a database on 0002, apply only 0003_series.sql. Have both
players reload after the upgrade so the clients use the same protocol.
Keep the audience private for playtests. No access tokens, database IDs or
Site identity are included. A static web server alone cannot run this backend.
The client and server share the same origin. See /credits.txt for asset notices.
`,
)
const zip = path.join(release, 'Vesper-Worker.zip'),
  scratch = zip + '.part.zip'
assert.ok(!fs.existsSync(scratch), 'An incomplete Worker archive exists at ' + scratch)
execFileSync('zip', ['-q', '-X', '-9', scratch, 'worker/index.js', ...migrations, 'README.md'], {
  cwd: dest,
})
execFileSync('unzip', ['-tq', scratch])
fs.renameSync(scratch, zip)
