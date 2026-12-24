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
