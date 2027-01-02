// Exercise the shipped bytes in Node, or with the optional Miniflare CLI flag
// against real workerd with a disposable local D1 binding.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import path from 'node:path'
import assert from 'node:assert/strict'
import { database } from '../server/sqlite.mjs'
import { wireVersion } from '../src/net/protocol.ts'
import { encode, onlineFight, netStep } from '../src/net/rollback.ts'
import { idle } from '../src/sim/fight.ts'

const origin = 'https://play.test'
const entry = '.temp/worker-bundle/worker/index.js'
const content = execFileSync('unzip', ['-p', 'release/Vesper-Worker.zip', 'worker/index.js'], {
  maxBuffer: 32 * 1024 * 1024,
})
assert.equal(hash(content), hash(readFileSync(entry)))
function hash(bytes) {
  return createHash('sha256').update(bytes).digest('hex')
}
async function start() {
  if (process.argv.includes('workerd')) {
    const require = createRequire(import.meta.url)
    const { Miniflare } = require(process.env.MINIFLARE_PATH || 'miniflare')
    const mf = new Miniflare({
      modules: true,
      host: '127.0.0.1',
      port: 0,
      compatibilityDate: '2026-01-15',
      scriptPath: path.resolve(entry),
      d1Databases: { DB: 'vesper-local' },
      outboundService: () => new Response('No external network', { status: 403 }),
    })
    try {
      const db = await mf.getD1Database('DB')
      for (const file of readdirSync('drizzle')
        .filter((f) => f.endsWith('.sql'))
        .sort()) {
        const migration = execFileSync('unzip', ['-p', 'release/Vesper-Worker.zip', 'drizzle/' + file], {
          encoding: 'utf8',
        })
        assert.equal(migration, readFileSync('drizzle/' + file, 'utf8'))
        const steps = migration
          .split('--> statement-breakpoint')
          .map((x) => x.trim())
          .filter(Boolean)
        await db.batch(steps.map((x) => db.prepare(x)))
      }
      return {
        db,
        close: () => mf.dispose(),
        get: (url, init) => mf.dispatchFetch(origin + url, init),
        url: String(await mf.ready),
      }
    } catch (error) {
      await mf.dispose()
      throw error
    }
  }
  const local = database()
  const { default: worker } = await import('../' + entry)
  return {
    db: local,
    close: () => local.close(),
    get: (url, init) => worker.fetch(new Request(origin + url, init), { DB: local }),
  }
}
const instance = await start()
try {
  const { get } = instance
  let checked = 0
  const spared = new Set(
    ['neon', 'shrine', 'summit', 'tide', 'evenfall'].map((n) => path.join('art', n + '.mp3')),
  )
  for (const file of readdirSync('dist', { recursive: true })) {
    const p = path.join('dist', file)
    if (!statSync(p).isFile()) continue
    const key = file === 'index.html' ? '/' : '/' + file.split(path.sep).join('/') + '?v=5'
    const res = await get(key)
    if (spared.has(file) || file.endsWith('.woff')) {
      assert.equal(res.status, 404, file)
      continue
    }
    assert.equal(res.status, 200, file)
    assert.ok(res.headers.has('content-type'), file)
    const body = Buffer.from(await res.arrayBuffer())
    if (file === 'index.html') {
      const full = readFileSync(p, 'utf8')
      assert.ok(!full.includes('data-rooftop-music'))
      assert.equal(body.toString(), full.replace('<html ', '<html data-rooftop-music '))
    } else if (/(-face|mat)\.webp$/.test(file)) {
      // A lighter encoding of the same picture.
      assert.equal(body.toString('latin1', 8, 12), 'WEBP', file)
      assert.ok(body.length < readFileSync(p).length, file)
    } else assert.equal(hash(body), hash(readFileSync(p)), file)
    if (file === 'index.html') {
      const etag = res.headers.get('etag')
      assert.ok(etag)
      assert.equal((await get('/', { headers: { 'if-none-match': etag } })).status, 304)
    }
    checked++
  }
  assert.equal((await get('/.openai/hosting.json')).status, 404)
  assert.equal((await get('/index.html', { method: 'POST' })).status, 405)
  assert.equal((await get('/art/kaia.glb', { method: 'HEAD' })).status, 200)
  assert.equal((await get('/api/arena')).status, 405)
  console.log('Served', checked, 'files byte for byte. Missing files, methods and cache validation passed.')
  const send = async (actor, action, msg = {}) => {
    const response = await get('/api/arena', {
      method: 'POST',
      headers: { origin: origin, 'content-type': 'application/json', 'x-vesper-player': actor.repeat(48) },
      body: JSON.stringify({ action, version: wireVersion, ...msg }),
    })
    const data = await response.json()
    assert.equal(response.status, 200, action + ' ' + JSON.stringify(data).slice(0, 160))
    return data
  }
  const code = (await send('c', 'queue', { arena: 'tide', hero: 'zuri' })).code
  assert.equal((await send('d', 'queue', { hero: 'rumi' })).code, code)
  await send('c', 'sync', { code, connected: true })
  assert.equal((await send('d', 'sync', { code, connected: true })).status, 'ready')
  const packet = { start: 0, ack: 0, inputs: [1, 2, 3] }
  await send('c', 'sync', { code, game: 1, direct: false, packet })
  const other = await send('d', 'sync', {
    code,
    game: 1,
    direct: false,
    packet: { ...packet, inputs: [4] },
  })
  assert.deepEqual(other.packet, packet)
  assert.equal(other.peer, undefined)
  const match = onlineFight('zuri', 'rumi'),
    one = [],
    two = []
  for (let k = 0; k < 14400 && match.phase !== 'result'; k++) {
    const word = encode({ ...idle(), x: 1, buttons: k % 17 === 0 ? ['D'] : [] })
    one.push(word)
    two.push(0)
    netStep(match, word, 0)
  }
  assert.equal(match.result, 0)
  await send('c', 'report', { code, tape: one })
  const result = await send('d', 'report', { code, tape: two })
  assert.deepEqual([result.status, result.winner, result.change], ['done', 0, 16])
  assert.deepEqual(
    (await send('c', 'rank')).leaders.map((p) => p.rating),
    [1216, 1184],
  )
  console.log(
    'Ranked matchmaking, replay and score passed for',
    one.length,
    'frames in',
    instance.url ? 'workerd with local D1' : 'Node with SQLite',
  )
  if (instance.url && process.argv.includes('browser')) {
    const { playWorker } = await import('./worker-play.mjs')
    await playWorker(instance.url)
    const { results } = await instance.db
      .prepare(
        'SELECT finish,summary_a,summary_b,arena,hero,rival,winner,switch_at FROM match_stats WHERE ranked=0 ORDER BY recorded',
      )
      .all()
    assert.equal(results.length, process.argv.includes('series') ? 2 : 1)
    for (const row of results) {
      assert.equal(row.finish, 'replay')
      assert.equal(row.winner, 0)
      if (!process.argv.includes('webkit')) assert.equal(row.switch_at, null)
      for (const summary of [row.summary_a, row.summary_b]) {
        const stats = JSON.parse(summary)
        assert.ok(stats.ticks > 100 && stats.fps > 0 && stats.timeline.length)
        if (!process.argv.includes('webkit')) assert.ok(stats.startedDirect && stats.endedDirect)
      }
    }
    if (results.length === 2)
      assert.deepEqual([results[1].arena, results[1].hero, results[1].rival], ['summit', 'kaia', 'elara'])
    console.log('Verified persisted D1 summaries for both seats of', results.length, 'private game(s)')
  }
} finally {
  await instance.close()
}
