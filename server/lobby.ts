import { cleanReason, cleanSummary, count, week } from './stats.ts'
import { arenas } from '../src/arenas.ts'
import type { Arena } from '../src/arenas.ts'
import { cleanLook } from '../src/progress.ts'
import { counterpart, isIdentity } from '../src/sim/moves.ts'
import type { Identity } from '../src/sim/moves.ts'
import type { Side } from '../src/sim/fight.ts'
import { validPacket, verifyTape, MAX_FRAMES } from '../src/net/rollback.ts'
import { alphabet, codePattern, wireVersion } from '../src/net/protocol.ts'
import type { LobbyData, Listing, RequestData, Rank } from '../src/net/protocol.ts'

export interface Statement {
  bind(...values: (string | number | null)[]): Statement
  first<T>(): Promise<T | null>
  all<T>(): Promise<{ results: T[] }>
  run(): Promise<unknown>
}
export interface Database {
  prepare(sql: string): Statement
  batch(statements: Statement[]): Promise<unknown>
}
interface Row {
  code: string
  game_no: number
  trace: string
  choice_a: string | null
  choice_b: string | null
  wins_a: number
  wins_b: number
  departed: number
  created: number
  expires: number
  ranked: number
  host: string
  guest: string | null
  status: LobbyData['status']
  hero: Identity
  rival: Identity | null
  arena: Arena
  direct: number
  active_a: number
  active_b: number
  ready_a: number
  ready_b: number
  costume_a: string
  costume_b: string | null
  offer: string | null
  answer: string | null
  relay_a: string | null
  relay_b: string | null
  tape_a: string | null
  tape_b: string | null
  outcome: Side | null
  change: number | null
}
class Rejected extends Error {}
const reject = (msg: string): never => {
  throw new Rejected(msg)
}
function roomCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(6))
  return Array.from(bytes, (n) => alphabet[n % alphabet.length]).join('')
}
const profile = 'SELECT handle,rating,wins,played FROM fighters'
const names = [
  'Zenith',
  'Lynx',
  'Osprey',
  'Wave',
  'Striker',
  'Mistral',
  'Kite',
  'Flare',
  'Comet',
  'Echo',
  'Koi',
  'Raven',
  'Tiger',
  'Swift',
  'Finch',
  'Luna',
]
const handle = (pid: string) => names[parseInt(pid[0], 16)] + ' ' + pid.slice(1, 6).toUpperCase()
const result = (obj: unknown, status = 200) =>
  Response.json(obj, {
    status,
    headers: {
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
async function run(db: Database, pid: string, msg: RequestData, now: number) {
  const query = (sql: string, ...args: (string | number | null)[]) => db.prepare(sql).bind(...args)
  const row = async (code: string): Promise<Row> => {
    const room = await query(
      'SELECT * FROM bouts WHERE code=? AND (host=? OR guest=?) AND expires>?',
      code,
      pid,
      pid,
      now,
    ).first<Row>()
    return room ?? reject('Room closed or expired.')
  }
  const card = async (id: string) =>
    (await query(profile + ' WHERE pid=?', id).first<Rank>()) ?? reject('Player unavailable.')
  const present = async (r: Row, includeProfile = true): Promise<LobbyData> => {
    const seat = r.host === pid ? 0 : 1
    const peer = seat ? r.host : r.guest
    const packet = seat ? r.relay_a : r.relay_b
    return {
      code: r.code,
      game: r.game_no,
      trace: r.trace,
      series:
        !r.ranked && r.status === 'done'
          ? {
              wins: [r.wins_a, r.wins_b],
              choices: [
                r.choice_a ? JSON.parse(r.choice_a) : null,
                r.choice_b ? JSON.parse(r.choice_b) : null,
              ],
              departed: !!r.departed,
            }
          : undefined,
      seat,
      hero: r.hero,
      rival: r.rival ?? counterpart(r.hero),
      arena: r.arena,
      status: r.status,
      ranked: !!r.ranked,
      direct: !!r.direct,
      looks: [
        cleanLook(JSON.parse(r.costume_a)),
        cleanLook(r.costume_b ? JSON.parse(r.costume_b) : undefined),
      ],
      peer: peer && includeProfile ? await card(peer) : undefined,
      packet: packet ? JSON.parse(packet) : undefined,
      // A description is only useful while negotiating. Do not keep sending
      // either player's network candidates once the transport is settled.
      signal: r.direct && r.status === 'paired' ? ((seat ? r.offer : r.answer) ?? undefined) : undefined,
      winner: r.outcome,
      change: r.change,
    }
  }
  const action = msg.action
  if (['rank', 'queue', 'create', 'join'].includes(action)) {
    await db.batch([
      query('INSERT OR IGNORE INTO fighters(pid,handle,joined) VALUES(?,?,?)', pid, handle(pid), now),
      query('DELETE FROM match_stats WHERE recorded<=?', now - week),
      query('DELETE FROM bouts WHERE code IN (SELECT code FROM bouts WHERE expires<=? LIMIT 40)', now),
    ])
  }
  if (action === 'rank') {
    const leaders = await query(
      profile + ' WHERE played>0 ORDER BY rating DESC,wins DESC,joined LIMIT 10',
    ).all<Rank>()
    return { profile: await card(pid), leaders: leaders.results } satisfies Listing
  }
  const direct = msg.direct === true ? 1 : 0
  if (action === 'queue' || action === 'create' || action === 'join') {
    const ranked = action === 'queue' ? 1 : 0
    const outfit = JSON.stringify(cleanLook(msg.look))
    if (action === 'join' && !codePattern.test(msg.code ?? '')) reject('Enter the six-character room code.')
    const code = action === 'join' ? msg.code! : roomCode()
    const stage = typeof msg.arena === 'string' && Object.hasOwn(arenas, msg.arena) ? msg.arena : 'panorama'
    if (msg.hero !== undefined && !isIdentity(msg.hero)) reject('Unknown fighter.')
    const hero = msg.hero ?? 'kaia'
    const ops = [
      query(`UPDATE bouts SET status='closed',expires=? WHERE host=? AND status='open'`, now, pid),
    ]
    if (action !== 'create') {
      // D1 batches are atomic. Claim one waiting seat, prioritising nearby
      // ratings, or create exactly one listing when nobody was available.
      const target = ranked
        ? `(SELECT b.code FROM bouts b JOIN fighters f ON f.pid=b.host
        WHERE b.status='open' AND b.ranked=1 AND b.host<>? AND b.expires>? AND b.active_a>?
        ORDER BY abs(f.rating-(SELECT rating FROM fighters WHERE pid=?)),b.created LIMIT 1)`
        : '?'
      ops.push(
        query(
          `UPDATE bouts SET guest=?,costume_b=?,rival=?,direct=MIN(direct,?),status='paired',
        active_b=?,expires=? WHERE status='open' AND ranked=? AND host<>? AND expires>? AND code=${target}
        AND NOT EXISTS(SELECT 1 FROM bouts WHERE status IN ('paired','ready') AND expires>? AND (host=? OR guest=?))`,
          pid,
          outfit,
          msg.hero ?? null,
          direct,
          now,
          now + 60000,
          ranked,
          pid,
          now,
          ...(ranked ? [pid, now, now - 12000, pid] : [code]),
          now,
          pid,
          pid,
        ),
      )
    }
    if (action !== 'join') {
      ops.push(
        query(
          `INSERT INTO bouts(code,created,expires,ranked,host,active_a,hero,arena,costume_a,direct,trace)
        SELECT ?,?,?,?,?,?,?,?,?,?,lower(hex(randomblob(8))) WHERE NOT EXISTS(SELECT 1 FROM bouts WHERE status IN ('paired','ready') AND expires>? AND (host=? OR guest=?))`,
          code,
          now,
          now + 30000,
          ranked,
          pid,
          now,
          hero,
          stage,
          outfit,
          direct,
          now,
          pid,
          pid,
        ),
      )
    }
    await db.batch(ops)
    if (action === 'join') {
      const found = await row(code)
      if (found.guest !== pid || found.status !== 'paired')
        reject('Room unavailable. Check the code or make a new room.')
      return present(found)
    }
    const active = await query(
      `SELECT * FROM bouts WHERE status IN ('open','paired','ready') AND expires>? AND (host=? OR guest=?) LIMIT 1`,
      now,
      pid,
      pid,
    ).first<Row>()
    if (
      !active ||
      active.status === 'ready' ||
      active.ranked !== ranked ||
      (active.host !== pid && active.active_b !== now)
    )
      return reject('A match is already active. Leave it or wait a minute.')
    return present(active)
  }
  if (!msg.code || !codePattern.test(msg.code)) return reject('Invalid room code.')
  const code = msg.code
  // Established Relay only. Authorize, publish and read the opposing
  // packet atomically. Transitions, timeouts and scoring need the full path.
  if (
    action === 'sync' &&
    msg.direct === false &&
    msg.signal === undefined &&
    Number.isSafeInteger(msg.game) &&
    validPacket(msg.packet)
  ) {
    const packet = JSON.stringify(msg.packet)
    const current = await query(
      `UPDATE bouts SET
        active_a=CASE WHEN host=? THEN ? ELSE active_a END,
        active_b=CASE WHEN guest=? THEN ? ELSE active_b END,
        relay_a=CASE WHEN host=? THEN ? ELSE relay_a END,
        relay_b=CASE WHEN guest=? THEN ? ELSE relay_b END,
        expires=?
      WHERE code=? AND game_no=? AND status='ready' AND direct=0
        AND expires>? AND tape_a IS NULL AND tape_b IS NULL
        AND ((host=? AND active_b>=?) OR (guest=? AND active_a>=?))
      RETURNING *`,
      pid,
      now,
      pid,
      now,
      pid,
      packet,
      pid,
      packet,
      now + 60000,
      code,
      msg.game!,
      now,
      pid,
      now - 30000,
      pid,
      now - 30000,
    ).first<Row>()
    if (current) return present(current, false)
  }
  const room = await row(code)
  const seat: Side = room.host === pid ? 0 : 1
  // Clients without a generation can only act on the first fight. A delayed
  // report, ready signal, choice or leave must never affect the next one.
  if ((msg.game ?? 1) !== room.game_no) return present(room)
  const game = room.game_no
  const suffix = seat ? 'b' : 'a'
  const stats = (summary = false) => {
    if (!room.trace || room.status !== 'ready') return []
    const data = summary ? cleanSummary(msg.summary) : null
    const ops = [
      query(
        `INSERT OR IGNORE INTO match_stats(trace,recorded,ranked,hero,rival,arena)
        SELECT trace,?,ranked,hero,rival,arena FROM bouts WHERE code=? AND game_no=?`,
        now,
        code,
        game,
      ),
    ]
    if (data)
      ops.push(
        query(
          `UPDATE match_stats SET summary_${suffix}=COALESCE(summary_${suffix},?) WHERE trace=?`,
          data,
          room.trace,
        ),
      )
    if (msg.direct === false && room.direct && action === 'sync') {
      const reason = cleanReason(msg.fallback?.reason ?? 'none')
      ops.push(
        query(
          `UPDATE match_stats SET switch_at=?,switch_reason=? WHERE trace=? AND switch_at IS NULL`,
          count(msg.fallback?.ms),
          reason === 'none' ? 'peer' : reason,
          room.trace,
        ),
      )
    }
    return ops
  }
  const settle = async (winner: Side | null, score?: number[]) => {
    const a = await card(room.host),
      b = await card(room.guest!)
    const expected = 1 / (1 + 10 ** ((b.rating - a.rating) / 400))
    const change =
      winner === null || !room.ranked ? 0 : Math.round(32 * ((winner === 0 ? 1 : 0) - expected))
    const ops: Statement[] = stats(action === 'leave')
    if (room.trace && room.status === 'ready')
      ops.push(
        query(
          `UPDATE match_stats SET winner=?,finish=?,rounds_a=?,rounds_b=?
       WHERE trace=? AND finish IS NULL AND EXISTS (SELECT 1 FROM bouts WHERE code=? AND game_no=? AND status='ready')`,
          winner,
          winner === null ? 'closed' : score ? 'replay' : 'conceded',
          score?.[0] ?? null,
          score?.[1] ?? null,
          room.trace,
          code,
          game,
        ),
      )
    if (winner !== null && room.ranked) {
      for (const i of [0, 1]) {
        ops.push(
          query(
            `UPDATE fighters SET rating=rating+?, played=played+1, wins=wins+?
          WHERE pid=? AND EXISTS(SELECT 1 FROM bouts WHERE code=? AND status='ready')`,
            i ? -change : change,
            Number(i === winner),
            i ? room.guest : room.host,
            code,
          ),
        )
      }
    }
    // Same transaction as the score updates. Concurrent reports see the
    // completed status and cannot rate the same game twice.
    ops.push(
      query(
        `UPDATE bouts SET status=?,outcome=?,change=?,expires=?,offer=NULL,answer=NULL,
       relay_a=NULL,relay_b=NULL,tape_a=NULL,tape_b=NULL,wins_a=wins_a+?,wins_b=wins_b+?,
       active_a=?,active_b=?,departed=? WHERE code=? AND game_no=? AND status IN ('open','paired','ready')`,
        winner === null ? 'closed' : 'done',
        winner,
        change,
        now + 120000,
        Number(winner === 0),
        Number(winner === 1),
        now,
        now,
        Number(action === 'leave'),
        code,
        game,
      ),
    )
    await db.batch(ops)
    return present(await row(code))
  }
  // A concession or timeout may end the match before the other seat can
  // attach its summary to a replay. Fill only that seat's empty slot.
  if (action === 'stats') {
    const summary = cleanSummary(msg.summary)
    if (room.trace && summary && (room.status === 'done' || room.status === 'closed')) {
      await query(
        `UPDATE match_stats SET summary_${suffix}=? WHERE trace=? AND summary_${suffix} IS NULL AND recorded>?`,
        summary,
        room.trace,
        now - week,
      ).run()
    }
    return {}
  }
  if (room.status === 'closed') return present(room)
  if (room.status === 'done') {
    if (room.ranked || room.departed || !['sync', 'next', 'leave'].includes(action)) return present(room)
    const where = `WHERE code=? AND game_no=? AND status='done' AND departed=0 AND ranked=0`
    if (action === 'leave' || now - (seat ? room.active_a : room.active_b) >= 120000) {
      await query(`UPDATE bouts SET departed=1 ${where}`, code, game).run()
      return present(await row(code))
    }
    if (action === 'sync') {
      await query(
        `UPDATE bouts SET active_${suffix}=?,expires=? ${where}`,
        now,
        now + 120000,
        code,
        game,
      ).run()
      return present(await row(code))
    }
    if (!isIdentity(msg.hero) || typeof msg.ready !== 'boolean') return reject('Choose a fighter.')
    if (!seat && (typeof msg.arena !== 'string' || !Object.hasOwn(arenas, msg.arena)))
      return reject('Choose an arena.')
    const choice = JSON.stringify({
      hero: msg.hero,
      look: cleanLook(msg.look),
      arena: seat ? room.arena : msg.arena,
      direct: msg.direct === true,
      ready: msg.ready,
    })
    // Keep the completed result intact until both seats explicitly opt in.
    // The conditional transition in this same transaction also handles
    // simultaneous ready taps and retries after a lost response.
    await db.batch([
      query(
        `UPDATE bouts SET choice_${suffix}=?,active_${suffix}=?,expires=? ${where}`,
        choice,
        now,
        now + 120000,
        code,
        game,
      ),
      query(
        `UPDATE bouts SET game_no=game_no+1,trace=lower(hex(randomblob(8))),
        hero=json_extract(choice_a,'$.hero'),rival=json_extract(choice_b,'$.hero'),
        costume_a=json_extract(choice_a,'$.look'),costume_b=json_extract(choice_b,'$.look'),
        arena=json_extract(choice_a,'$.arena'),
        direct=MIN(json_extract(choice_a,'$.direct'),json_extract(choice_b,'$.direct')),
        ready_a=0,ready_b=0,choice_a=NULL,choice_b=NULL,outcome=NULL,change=NULL,
        offer=NULL,answer=NULL,tape_a=NULL,tape_b=NULL,relay_a=NULL,relay_b=NULL,
        active_a=?,active_b=?,expires=?,status='paired'
        ${where} AND json_extract(choice_a,'$.ready')=1 AND json_extract(choice_b,'$.ready')=1
        AND NOT EXISTS (SELECT 1 FROM bouts WHERE code<>? AND status IN ('open','paired','ready')
        AND expires>? AND (host IN (?,?) OR guest IN (?,?)))`,
        now,
        now,
        now + 60000,
        code,
        game,
        code,
        now,
        room.host,
        room.guest,
        room.host,
        room.guest,
      ),
    ])
    return present(await row(code))
  }
  if (action === 'next') return reject('Finish this match first.')
  if (action === 'leave') {
    if (room.status === 'ready' && room.guest) return settle(seat ? 0 : 1)
    await query(
      `UPDATE bouts SET status='closed',offer=NULL,answer=NULL,expires=? WHERE code=? AND game_no=? AND status IN ('paired','open')`,
      now + 20000,
      code,
      game,
    ).run()
    return present(await row(code))
  }
  if (action === 'report') {
    const tape = msg.tape
    if (room.status !== 'ready' || !Array.isArray(tape) || tape.length > MAX_FRAMES || tape.length < 100)
      return reject('Incomplete match record.')
    // Each player may contribute their own inputs once. No client can
    // claim a winner, send the other fighter's tape, or choose the rating.
    const field = seat ? 'tape_b' : 'tape_a'
    await db.batch([
      ...stats(true),
      query(
        `UPDATE bouts SET ${field}=COALESCE(${field},?),active_${suffix}=?,expires=?
        WHERE code=? AND game_no=? AND status='ready'`,
        JSON.stringify(tape),
        now,
        now + 95000,
        code,
        game,
      ),
    ])
  } else if (action === 'sync') {
    if (
      msg.signal !== undefined &&
      (typeof msg.signal !== 'string' ||
        msg.signal.length > 12288 ||
        !msg.signal.startsWith('v=0') ||
        !msg.signal.includes('m=application') ||
        /m=(video|audio)/.test(msg.signal))
    )
      reject('Invalid connection offer.')
    if (msg.packet !== undefined && !validPacket(msg.packet)) reject('Invalid input packet.')
    const signal = seat ? 'answer' : 'offer'
    const statements = [
      ...(room.direct && msg.direct === false ? stats() : []),
      query(
        `UPDATE bouts SET active_${suffix}=?,expires=?,
        direct=MIN(direct,?),ready_${suffix}=MAX(ready_${suffix},?),
        ${signal}=CASE WHEN status='paired' AND direct=1 THEN COALESCE(${signal},?) ELSE NULL END,
        relay_${suffix}=COALESCE(?,relay_${suffix})
        WHERE code=? AND game_no=? AND status IN ('open','paired','ready')`,
        now,
        now + (room.status === 'open' ? 30000 : room.direct && !room.ranked ? 95000 : 60000),
        msg.direct === false ? 0 : 1,
        room.guest && msg.connected ? 1 : 0,
        room.direct && room.guest ? (msg.signal ?? null) : null,
        msg.packet ? JSON.stringify(msg.packet) : null,
        code,
        game,
      ),
    ]
    if (room.status === 'paired')
      statements.push(
        query(
          `UPDATE bouts SET status='ready',offer=NULL,answer=NULL WHERE code=? AND game_no=? AND ready_a=1 AND ready_b=1 AND status='paired'`,
          code,
          game,
        ),
      )
    await db.batch(statements)
  } else return reject('Unknown operation.')
  const updated = await row(code)
  if (updated.game_no !== game) return present(updated)
  if (updated.status === 'ready' && updated.tape_a && updated.tape_b) {
    const verdict = verifyTape(
      room.hero,
      JSON.parse(updated.tape_a),
      JSON.parse(updated.tape_b),
      room.rival ?? counterpart(room.hero),
    )
    return settle(verdict?.winner ?? null, verdict?.score)
  }
  if (
    updated.guest &&
    (updated.status === 'ready' || updated.status === 'paired') &&
    // A private peer can lose its route to this server while the two
    // browsers still exchange inputs. Never accept this hint for ranked.
    !(updated.status === 'ready' && updated.direct && !updated.ranked && msg.peerLive === true) &&
    now - (seat ? updated.active_a : updated.active_b) >
      (updated.status === 'ready' && updated.direct && !updated.ranked ? 85000 : 30000)
  )
    return settle(null)
  return present(updated)
}
export async function lobby(request: Request, db: Database, now = Date.now()) {
  if (request.method !== 'POST') return result({ error: 'Use POST.' }, 405)
  const origin = request.headers.get('origin')
  const player = request.headers.get('x-vesper-player')
  if (
    (origin && origin !== new URL(request.url).origin) ||
    request.headers.get('sec-fetch-site') === 'cross-site' ||
    !request.headers.get('content-type')?.startsWith('application/json') ||
    !player ||
    !/^[a-f0-9]{48}$/.test(player)
  )
    return result({ error: 'Reopen Online from Vesper.' }, 403)
  try {
    const length = Number(request.headers.get('content-length') ?? 0)
    const max = 148000
    if (length > max) return result({ error: 'Request too large.' }, 413)
    const stream = request.body?.getReader()
    if (!stream) return result({ error: 'Missing operation.' }, 400)
    let data = '',
      size = 0
    const utf8 = new TextDecoder()
    while (true) {
      const { done, value } = await stream.read()
      if (done) break
      if ((size += value.byteLength) > max) {
        await stream.cancel()
        return result({ error: 'Request too large.' }, 413)
      }
      data += utf8.decode(value, { stream: true })
    }
    const msg = JSON.parse(data + utf8.decode())
    if (msg?.version !== wireVersion)
      return result({ error: 'Reload to match the current game version.' }, 409)
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(player))
    const pid = Array.from(new Uint8Array(digest), (n) => n.toString(16).padStart(2, '0')).join('')
    return result(await run(db, pid, msg, now))
  } catch (e) {
    if (e instanceof Rejected) return result({ error: e.message }, 400)
    if (e instanceof SyntaxError) return result({ error: 'Invalid format.' }, 400)
    return result({ error: 'The lobby is temporarily unavailable.' }, 503)
  }
}
