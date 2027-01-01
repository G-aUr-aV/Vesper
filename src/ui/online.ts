import { arenas } from '../arenas'
import type { Arena } from '../arenas'
const arenaLabel = (id: Arena) => arenas[id].name
const safe = (value: string) =>
  String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
import type { Link } from '../net/client'
import type { LobbyData } from '../net/protocol'
import { panel, parting } from './screen'
import { icon, item } from './art'
import { fighterFiles } from './fighters'
import { art } from '../assets'
import { recent, receipt, routeLine } from '../net/recent'
import { identities, roster } from '../sim/moves'
import type { Identity } from '../sim/moves'

export function onlineScreen(link: Link, hero: Identity) {
  if (link.status === 'offline')
    return panel(
      'Online',
      `<p class="caption">${safe(link.error)}</p><div class="menuList">${item('online', 'Retry', icon('reload'))}${item('duel', 'Play a local duel', icon('people'))}</div>`,
      'net',
    )
  if (link.status === 'fetching')
    return panel('Online', '<p class="caption" role="status">Connecting to the lobby…</p>', 'net')
  if (link.status === 'searching' || link.status === 'joining') {
    const r = link.room
    const waiting = r?.status === 'open'
    const code = waiting && !r?.ranked
    const id = r?.seat ? r.rival : r?.hero
    return panel(
      r?.ranked ? 'Ranked' : 'Private room',
      `<p class="caption" role="status">${waiting ? (code ? 'Share this code with another player who can open the same Site.' : 'Looking for another player…') : !r ? 'Opening lobby…' : 'Connecting your match…'}</p>
      ${code ? `<button id="share" data-do="copy" title="Copy room code"><span id="roomCode">${safe(r.code)}</span>${icon('copy')}</button>` : ''}
      ${
        r && id
          ? `<div class="guideRow">You<b>${roster[id].name} · P${r.seat + 1}</b></div>
      <div class="guideRow">Arena<b>${arenaLabel(r.arena)}</b></div>
      <div class="guideRow">Connection<b>${link.route}</b></div>`
          : ''
      }
      ${r?.peer ? `<div class="guideRow">Opponent<b>${safe(r.peer.handle)} · ${roster[r.seat ? r.hero : r.rival].name}</b></div>` : ''}
      <div class="menuList">${item('back', 'Cancel', icon('close'))}</div>`,
      'net',
    )
  }
  const { profile, leaders } = link.listing!
  const history = recent()
  const supported = typeof RTCPeerConnection === 'function'
  const mode = (id: string, direct: boolean) =>
    supported
      ? item(
          id,
          id === 'transport' ? 'Private link' : 'Ranked link',
          `<b>${direct ? 'Direct' : 'Relay'}</b>${icon('switch')}`,
        )
      : '<p class="detail">Relay only on this browser.</p>'
  const privacy = 'Direct may reveal your IP to your opponent. Choose Relay for privacy.'
  return panel(
    'Online',
    `${link.error ? `<p class="netError" role="alert">${safe(link.error)}</p>` : ''}
    <div class="roomChoices">
      <section>
        <h3>Private room · ${roster[hero].name}</h3>
        ${mode('transport', link.privateDirect)}
        <p class="detail">${link.localArena ? 'Nearby play · Both Direct and Relay stay on this network.' : link.privateDirect ? 'Best on shared Wi-Fi. Falls back to Relay automatically. ' + privacy : 'Controls go through the server. Either player can choose Relay.'}</p>
        ${item('room', 'Create private room', icon('people'))}
        <div class="joinRow"><input id="roomInput" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" inputmode="text" placeholder="Room code" aria-label="Six-character room code"><button data-do="join">Join</button></div>
      </section>
      <section>
        <h3>Ranked match</h3>
        <div class="rankCard"><div><b>${safe(profile.handle)}</b><small>${profile.wins} wins · ${profile.played} ranked</small></div><strong>${profile.rating} <small>Rating</small></strong></div>
        ${mode('ranked-transport', link.rankedDirect)}
        <p class="detail">${link.rankedDirect ? privacy : 'Relay hides your IP from opponents. Your rating is linked to this browser.'}</p>
        ${item('queue', 'Find ranked match', icon('world'))}
      </section>
    </div>
    ${
      history.length
        ? `<button class="netReadout" data-do="recent" aria-expanded="${link.historyOpen}">${icon('info')} Recent fights · ${history.length}${icon('right')}</button>
      ${
        link.historyOpen
          ? history
              .map(
                (entry) => `<div class="netBreakdown"><b>${safe(entry.title)}</b>
      <small>${new Date(entry.time).toLocaleString()}</small>${lines(entry.lines)}</div>`,
              )
              .join('')
          : ''
      }`
        : ''
    }
    <p class="detail retention">${link.localArena ? 'Server reports clear when the local host stops.' : 'Online saves performance reports for 7 days.'} This browser keeps up to 8 recent results. No recordings.</p>
    <h3>Standings</h3>
    ${leaders.length ? leaders.map((r, i) => `<div class="guideRow">${i + 1}. ${safe(r.handle)}<b>${r.rating}</b></div>`).join('') : '<p class="detail">Finish a ranked match to enter the standings.</p>'}`,
    'net lobby',
  )
}
const lines = (rows: string[]) => rows.map((row) => `<span>${safe(row)}</span>`).join('')

function nextFight(link: Link, room: LobbyData) {
  const pick = link.choice!
  const series = room.series!
  const opponent = room.seat ? 0 : 1
  const peer = series.choices[opponent]
  const other = peer?.hero ?? (room.seat ? room.hero : room.rival)
  const arena = room.seat ? (series.choices[0]?.arena ?? room.arena) : pick.arena
  const venue = `<img src="${art(arena + '-thumb.webp')}" alt=""><span><small>${room.seat ? 'Host arena' : 'Change arena'}</small>${arenaLabel(arena)}</span>`
  return `<div class="seriesScore"><span>You <b>${series.wins[room.seat]}</b></span>
    <small>Room score</small><span><b>${series.wins[opponent]}</b> Rival</span></div>
    <div class="seriesStatus" role="status"><span>You · ${roster[pick.hero].name}</span>
      <span class="${peer?.ready ? 'locked' : ''}">${roster[other].name} · ${peer?.ready ? 'Ready' : 'Choosing'}</span></div>
    <div class="seriesCast">${identities
      .map(
        (id) =>
          `<button data-do="pick-${id}" aria-pressed="${id === pick.hero}" aria-label="Play as ${roster[id].name}" style="--team:${fighterFiles[id].color}" ${pick.ready ? 'disabled' : ''}>
         <img src="${art(id + '.png')}" alt=""><span>${roster[id].name}</span></button>`,
      )
      .join('')}</div>
    ${
      room.seat
        ? `<div class="seriesArena">${venue}${icon('lock')}</div>`
        : `<button class="seriesArena" data-do="next-arena" ${pick.ready ? 'disabled' : ''}>${venue}${icon('switch')}</button>`
    }
    <div class="seriesActions">
      <button data-do="rematch" aria-pressed="${pick.ready}">${pick.ready ? 'Ready · Undo' : 'Fight again'}${icon(pick.ready ? 'check' : 'next')}</button>
      <button data-do="online">Leave room</button>
    </div>`
}

export function onlineEnd(link: Link, room: LobbyData | null, error: string) {
  const rated = room?.ranked && room.winner != null
  const change = room?.change && room.seat ? -room.change : (room?.change ?? 0)
  const local = !room && link.match?.done && !link.room?.ranked
  const won = local ? link.match?.game.result === link.room?.seat : room?.winner === room?.seat
  const verdict = error && !local ? 'Match closed' : won ? 'Victory' : 'Defeat'
  const replay = room?.series && link.choice && !error
  const summary = link.summary
  const caption =
    safe(error) ||
    (rated
      ? `${change >= 0 ? '+' : ''}${change} rating · ${safe(room!.peer?.handle ?? 'Ranked')}`
      : 'Private room · Unrated')
  const report =
    summary && link.room
      ? `<button class="netReadout" data-do="details" aria-expanded="${link.detailsOpen}">
      ${icon('info')}${routeLine(summary)} · ${Math.round(summary.fps)} FPS${icon('right')}</button>
      ${link.detailsOpen ? `<div class="netBreakdown">${lines(receipt(link.room, summary))}</div>` : ''}`
      : ''
  const word = link.match?.done && !error ? parting(link.match.game) : ''
  return (
    word +
    panel(
      verdict,
      `<p class="caption">${caption}</p>
    ${link.error ? `<p class="netError" role="status">${safe(link.error)}</p>` : ''}
    ${room?.series?.departed ? '<p class="caption" role="status">Your rival left the room.</p>' : ''}
    ${replay ? nextFight(link, room!) : `<div class="menuList">${item('online', 'Back to Online', icon('world'))}${item('home', 'Main menu', icon('back'))}</div>`}
    ${report}`,
      'result netResult' + (replay ? ' series' : ''),
      false,
    )
  )
}
