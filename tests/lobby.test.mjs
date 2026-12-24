import test from 'node:test'
import assert from 'node:assert/strict'
import { database } from '../server/sqlite.mjs'
import { lobby } from '../server/lobby.ts'
import { wireVersion } from '../src/net/protocol.ts'
import { onlineFight, encode, netStep } from '../src/net/rollback.ts'
import { idle } from '../src/sim/fight.ts'
function server(t) {
  const db = database()
  t.after(() => db.close())
  let clock = 123456789
  const call = async (id, action, details = {}, fail = 0) => {
    const req = new Request('https://example.test/api/arena', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-vesper-player': id.repeat(48),
        origin: 'https://example.test',
      },
      body: JSON.stringify({ action, version: wireVersion, ...details }),
    })
    const res = await lobby(req, db, clock++)
    const data = await res.json()
    assert.equal(res.status, fail || 200, action + ' ' + JSON.stringify(data).slice(0, 220))
    return data
  }
  return { db, call, skip: (ms) => (clock += ms) }
}
test('room codes isolate their seats, expire and relay only the other seat’s data', async (t) => {
  const { call, skip } = server(t)
  const { code } = await call('a', 'create', { hero: 'elara', arena: 'tide', direct: true })
  assert.match(code, /^[A-Z0-9]{6}$/)
  await call('c', 'sync', { code }, 400)
  const guest = await call('b', 'join', { code, direct: true, look: { charm: true } })
  assert.equal(guest.seat, 1)
  assert.equal(guest.hero, 'elara')
  assert.equal(guest.arena, 'tide')
  assert.equal(guest.looks[1].charm, true)
  await call('c', 'join', { code }, 400)
  const signal = 'v=0\r\nm=application 9 UDP/DTLS/SCTP webrtc-datachannel'
  await call('a', 'sync', { code, signal, connected: true })
  assert.equal((await call('b', 'sync', { code })).signal, signal)
  const b = await call('b', 'sync', { code, connected: true })
  assert.equal(b.signal, undefined)
  assert.equal(b.status, 'ready')
  await call('b', 'sync', { code, signal: 'v=0\r\nm=audio' }, 400)
  await call('b', 'sync', { code, packet: { start: 0, ack: 0, inputs: [-1] } }, 400)
  const packet = { start: 0, ack: 0, inputs: [1, 2, 3] }
  await call('b', 'sync', { code, packet, direct: false })
  const a = await call('a', 'sync', { code })
  assert.deepEqual(a.packet, packet)
  assert.ok(!a.direct)
  const result = await call('b', 'leave', { code })
  assert.equal(result.winner, 0)
  assert.equal(result.change, 0)
  assert.equal((await call('a', 'rank')).profile.played, 0)
  skip(120001)
  await call('a', 'sync', { code }, 400)
  const second = await call('a', 'create')
  skip(32000)
  await call('b', 'join', { code: second.code }, 400)
})
function replay(hero) {
  const g = onlineFight(hero)
  const a = [],
    b = []
  for (let k = 0; k < 14000 && g.phase !== 'result'; k++) {
    const w = encode({ ...idle(), x: 1, buttons: k % 17 === 0 ? ['D'] : [] })
    a.push(w)
    b.push(0)
    netStep(g, w, 0)
  }
  assert.equal(g.result, 0)
  return [a, b]
}
test('ranked result is replayed, settles atomically exactly once, and accepts no client winner field', async (t) => {
  const { db, call } = server(t)
  const { code } = await call('a', 'queue', { hero: 'kaia' })
  const guest = await call('b', 'queue', { hero: 'elara' })
  assert.equal(guest.code, code)
  assert.equal(guest.seat, 1)
  assert.equal(guest.hero, 'kaia')
  const other = await call('c', 'queue')
  assert.notEqual(other.code, code)
  await call('d', 'join', { code: other.code }, 400)
  await call('a', 'sync', { code, connected: true })
  await call('b', 'sync', { code, connected: true })
  const [tape1, tape2] = replay('kaia')
  const first = await call('a', 'report', { code, tape: tape1, winner: 1 })
  assert.equal(first.winner, null)
  const [r1, r2] = await Promise.all([
    call('b', 'report', { code, tape: tape2, winner: 1 }),
    call('b', 'report', { code, tape: tape2, winner: 1 }),
  ])
  for (const r of [r1, r2]) assert.deepEqual([r.status, r.winner, r.change], ['done', 0, 16])
  await call('a', 'report', { code, tape: tape2, winner: 1 })
  const listing = await call('a', 'rank')
  assert.deepEqual(
    listing.leaders.map((x) => x.rating),
    [1216, 1184],
  )
  assert.equal(listing.profile.played, 1)
  assert.equal(listing.profile.wins, 1)
  assert.equal(db.prepare('SELECT tape_a FROM bouts WHERE code=?').bind(code).first().tape_a, null)
})
test('cross-origin traffic, version skew and unfinished matches never score', async (t) => {
  const { db, call } = server(t)
  const evil = new Request('https://test/api/arena', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      origin: 'https://other.test',
      'x-vesper-player': 'e'.repeat(48),
    },
    body: '{}',
  })
  assert.equal((await lobby(evil, db)).status, 403)
  await call('a', 'rank', { version: 0 }, 409)
  const { code } = await call('a', 'queue')
  await call('b', 'queue')
  await call('a', 'sync', { code, connected: true })
  await call('b', 'sync', { code, connected: true })
  await call('a', 'report', { code, tape: Array(100).fill(0) })
  const res = await call('b', 'report', { code, tape: Array(100).fill(0) })
  assert.equal(res.status, 'closed')
  assert.equal((await call('a', 'rank')).profile.played, 0)
})
test('two concurrent searches create only a single ranked pairing', async (t) => {
  const { call } = server(t)
  const responses = await Promise.all(['1', '2', '3', '4'].map((id) => call(id, 'queue')))
  assert.equal(new Set(responses.map((r) => r.code)).size, 2)
  assert.equal(responses.filter((r) => r.seat === 1).length, 2)
})
test('pairing preserves both choices, guest dyes and legacy defaults and rejects invalid IDs', async (t) => {
  const { call } = server(t)
  await call('a', 'create', { hero: 'not_a_fighter' }, 400)
  const { code } = await call('a', 'create', { hero: 'zuri', look: { dye: 1 } })
  await call('b', 'join', { code, hero: '__proto__' }, 400)
  const guest = await call('b', 'join', { code, hero: 'zuri', look: { dye: 3 } })
  const host = await call('a', 'sync', { code })
  for (const room of [host, guest]) {
    assert.deepEqual([room.hero, room.rival], ['zuri', 'zuri'])
    assert.deepEqual(
      room.looks.map((l) => l.dye),
      [1, 3],
    )
  }
  const another = await call('c', 'create', { hero: 'tara' })
  const automatic = await call('d', 'join', { code: another.code })
  assert.equal(automatic.rival, 'veyra')
})

test('private series retains seats, changes fighters and host arena, isolates late messages and resets both votes', async (t) => {
  const { call, db, skip } = server(t)
  const { code, trace } = await call('a', 'create', { hero: 'kaia', direct: true })
  await call('b', 'join', { code, hero: 'elara', direct: true })
  const complete = async (game, hero, direct) => {
    const request = { code, game, connected: true, direct }
    await call('a', 'sync', request)
    const joined = await call('b', 'sync', request)
    assert.equal(joined.status, 'ready')
    const [a, b] = replay(hero)
    await call('a', 'report', { code, game, tape: a })
    return call('b', 'report', { code, game, tape: b })
  }
  const first = await complete(1, 'kaia', true)
  assert.deepEqual(first.series.wins, [1, 0])
  assert.equal(first.trace, trace)
  const host = {
    code,
    game: 1,
    hero: 'elara',
    arena: 'summit',
    ready: true,
    direct: true,
    look: { dye: 2 },
  }
  const guest = {
    code,
    game: 1,
    hero: 'kaia',
    arena: 'neon',
    ready: true,
    direct: false,
    look: { charm: true },
  }
  await call('c', 'next', guest, 400)
  await call('b', 'next', { ...guest, hero: 'invalid' }, 400)
  await call('a', 'next', { ...host, arena: 'invalid' }, 400)
  await call('b', 'next', guest)
  await call('b', 'next', { ...guest, ready: false })
  const waiting = await call('a', 'next', host)
  assert.equal(waiting.status, 'done')
  assert.equal(waiting.series.choices[1].ready, false)
  assert.equal(waiting.hero, 'kaia')
  assert.equal(waiting.series.choices[0].hero, 'elara')
  for (let i = 0; i < 4; i++) {
    skip(65000)
    for (const id of ['a', 'b']) assert.equal((await call(id, 'sync', { code })).status, 'done')
  }
  const second = await call('b', 'next', guest)
  assert.deepEqual(
    [
      second.seat,
      second.code,
      second.game,
      second.status,
      second.arena,
      second.hero,
      second.rival,
      second.direct,
    ],
    [1, code, 2, 'paired', 'summit', 'elara', 'kaia', false],
  )
  assert.equal(second.looks[1].charm, true)
  assert.equal(second.looks[0].dye, 2)
  assert.notEqual(second.trace, trace)
  await call('a', 'next', host)
  await call('a', 'report', { code, game: 1, tape: Array(300).fill(0) })
  await call('b', 'leave', { code })
  await call('a', 'sync', { code, game: 1, packet: { start: 0, inputs: [1], ack: 0 }, connected: true })
  const after = await call('b', 'sync', { code, game: 2 })
  assert.equal(after.status, 'paired')
  assert.equal(after.packet, undefined)
  assert.equal(after.winner, null)
  const again = await complete(2, 'elara', false)
  assert.deepEqual(again.series.wins, [2, 0])
  assert.deepEqual(again.series.choices, [null, null])
  const both = await Promise.all([
    call('a', 'next', { ...host, game: 2 }),
    call('b', 'next', { ...guest, direct: true, game: 2 }),
  ])
  // Either seat may win the race to commit the second vote.
  assert.equal(Math.max(...both.map((r) => r.game)), 3)
  assert.equal((await call('b', 'sync', { code, game: 2 })).game, 3)
  const third = await call('a', 'sync', { code, game: 3 })
  assert.equal(third.status, 'paired')
  assert.equal(third.direct, true)
  const end = await complete(3, 'elara', true)
  assert.deepEqual(end.series.wins, [3, 0])
  await call('b', 'leave', { code, game: 3 })
  assert.equal((await call('a', 'next', { ...host, game: 3 })).series.departed, true)
  assert.equal((await call('a', 'rank')).profile.played, 0)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM match_stats').first().n, 3)
})

test('both reports and a mid-fight switch survive room cleanup without storing room codes, handles or arbitrary text', async (t) => {
  const { call, db, skip } = server(t)
  const { code, trace } = await call('a', 'create', { direct: true })
  await call('b', 'join', { code, direct: true })
  for (const player of ['a', 'b']) await call(player, 'sync', { code, connected: true })
  skip(42000)
  assert.equal((await call('a', 'sync', { code })).status, 'ready')
  await call('b', 'sync', { code })
  await call('a', 'sync', { code, direct: false, fallback: { ms: 42100, reason: 'silent' } })
  const read = () => db.prepare('SELECT * FROM match_stats WHERE trace=?').bind(trace).first()
  assert.equal(read().switch_at, 42100)
  await call('b', 'sync', { code, direct: false, fallback: { ms: 43000, reason: 'peer' } })
  const [a, b] = replay('kaia')
  const summary = {
    startedDirect: true,
    endedDirect: false,
    reason: 'silent',
    switchedMs: 42100,
    path: 'host',
    fps: 59.7,
    rollbacks: 21,
    secret: 'do-not-persist',
    peakQueued: 310,
    maxSendGap: 63,
    maxIceMs: 18.3,
    iceSamples: 4,
    bursts: 1,
    timeline: [{ fps: 55, gap: 125, iceMs: 15, queued: 54, sendGap: 22, secret: 'do-not-persist' }],
  }
  await call('a', 'report', { code, tape: a, summary })
  const result = await call('b', 'report', {
    code,
    tape: b,
    summary: { ...summary, reason: 'do-not-persist', backend: 'do-not-persist', fps: -1 },
  })
  assert.equal(result.status, 'done')
  assert.equal(result.summary, undefined)
  const row = read()
  assert.equal(row.switch_reason, 'silent')
  assert.equal(row.winner, 0)
  assert.equal(row.rounds_a, 2)
  assert.equal(row.finish, 'replay')
  assert.ok(!JSON.stringify(row).includes('do-not-persist'))
  assert.ok(!Object.hasOwn(row, 'code') && !Object.hasOwn(row, 'pid'))
  assert.equal(JSON.parse(row.summary_a).timeline[0].gap, 125)
  const detail = JSON.parse(row.summary_a)
  assert.deepEqual(
    [detail.peakQueued, detail.maxSendGap, detail.maxIceMs, detail.iceSamples, detail.bursts],
    [310, 63, 18.3, 4, 1],
  )
  const sample = detail.timeline[0]
  assert.deepEqual([sample.iceMs, sample.queued, sample.sendGap], [15, 54, 22])
  assert.equal(JSON.parse(row.summary_b).fps, 0)
  skip(130000)
  await call('a', 'rank')
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM bouts').first().n, 0)
  assert.deepEqual(read(), row)
  skip(7 * 86400000)
  await call('a', 'rank')
  assert.equal(read(), null)
})

test('a private Direct peer can miss lobby check-ins and resume but ranked expires despite a live hint', async (t) => {
  const { call, skip } = server(t)
  for (const ranked of [false, true]) {
    const { code } = await call('a', ranked ? 'queue' : 'create', { direct: true })
    await call('b', ranked ? 'queue' : 'join', { code, direct: true })
    for (const id of ['a', 'b']) await call(id, 'sync', { code, connected: true })
    for (let i = 0; i < 6; i++) {
      skip(20000)
      const r = await call('a', 'sync', { code, peerLive: true })
      if (ranked && i === 1) {
        assert.equal(r.status, 'closed')
        break
      }
      assert.equal(r.status, 'ready')
    }
    if (!ranked) {
      assert.equal((await call('b', 'sync', { code })).status, 'ready')
      await call('b', 'leave', { code })
    }
  }
})

test('active Relay exchanges use one database operation and enforce membership, game and expiry', async (t) => {
  const { db, call, skip } = server(t)
  const { code } = await call('a', 'create', { hero: 'kaia', direct: false })
  await call('b', 'join', { code, direct: false })
  for (const id of ['a', 'b']) await call(id, 'sync', { code, connected: true, direct: false })
  const send = (id, n, game = 1, fail = 0) =>
    call(id, 'sync', { code, game, direct: false, packet: { start: 0, ack: 0, inputs: [n] } }, fail)
  const prepare = db.prepare.bind(db)
  let calls = 0
  db.prepare = (sql) => {
    calls++
    return prepare(sql)
  }
  await send('a', 1)
  assert.equal(calls, 1)
  calls = 0
  const reply = await send('b', 2)
  assert.equal(calls, 1)
  assert.equal(reply.seat, 1)
  assert.deepEqual(reply.packet.inputs, [1])
  await send('c', 3, 1, 400)
  await send('b', 4, 2)
  assert.deepEqual((await send('a', 5)).packet.inputs, [2])
  skip(31000)
  assert.equal((await send('a', 6)).status, 'closed')
  skip(200000)
  await send('b', 7, 1, 400)
})
