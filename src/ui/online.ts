import { arenas } from '../arenas'
import type { Arena } from '../arenas'
const arenaLabel = (id: Arena) => arenas[id].name
const safe = (value: string) =>
  String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
import type { Link } from '../net/client'
import type { LobbyData } from '../net/protocol'
import { panel } from './screen'
import { icon, item } from './art'
import { roster } from '../sim/moves'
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
    const first = r?.hero
    const id = first && r?.seat ? (first === 'kaia' ? 'elara' : 'kaia') : first
    return panel(
      r?.ranked ? 'Ranked' : 'Private room',
      `<p class="caption" role="status">${waiting ? (code ? 'Share this code with another player who can open the same Site.' : 'Looking for another player…') : !r ? 'Opening lobby…' : 'Connecting your match…'}</p>
      ${code ? `<button id="share" data-do="copy" title="Copy room code"><span id="roomCode">${safe(r.code)}</span>${icon('copy')}</button>` : ''}
      ${
        r && id
          ? `<div class="guideRow">You<b>${roster[id].name} · P${r.seat + 1}</b></div>
      <div class="guideRow">Arena<b>${arenaLabel(r.arena)}</b></div>`
          : ''
      }
      ${r?.peer ? `<div class="guideRow">Opponent<b>${safe(r.peer.handle)}</b></div>` : ''}
      <div class="menuList">${item('back', 'Cancel', icon('close'))}</div>`,
      'net',
    )
  }
  const { profile, leaders } = link.listing!
  return panel(
    'Online',
    `<div class="rankCard"><div><b>${safe(profile.handle)}</b><small>${profile.wins} wins · ${profile.played} ranked</small></div><strong>${profile.rating} <small>Rating</small></strong></div>
    ${link.error ? `<p class="netError" role="alert">${safe(link.error)}</p>` : ''}
    <div class="menuList">
      ${item('queue', 'Find ranked match', icon('world'))}
      ${item('room', 'Create private room', icon('people'))}
    </div>
    <div class="joinRow"><input id="roomInput" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" inputmode="text" placeholder="Room code" aria-label="Six-character room code"><button data-do="join">Join</button></div>
    <p class="detail">Host as ${roster[hero].name}. Guests play the other fighter. Both players need access to this Site.</p>
    <div class="menuList">${item('transport', 'Connection', `<b>${link.fast ? 'Direct' : 'Relay'}</b>${icon('switch')}`)}</div>
    <p class="detail">${link.fast ? 'Direct can reduce delay. It uses Cloudflare STUN and may reveal your network address to your opponent.' : 'Relay sends inputs through the game server. Switch to Direct for lower delay with someone you trust.'} A player ID stored here links to your rating on this server.</p>
    <h3>Standings</h3>
    ${leaders.length ? leaders.map((r, i) => `<div class="guideRow">${i + 1}. ${safe(r.handle)}<b>${r.rating}</b></div>`).join('') : '<p class="detail">Finish a ranked match to enter the standings.</p>'}`,
    'net',
  )
}
export function onlineEnd(room: LobbyData | null, error: string) {
  const rated = room?.ranked && room.winner != null
  const change = room?.change && room.seat ? -room.change : (room?.change ?? 0)
  const won = room?.winner === room?.seat
  const verdict = error ? 'Match closed' : won ? 'Victory' : 'Defeat'
  return panel(
    verdict,
    `<p class="caption">${safe(error) || (rated ? `${change >= 0 ? '+' : ''}${change} rating · ${safe(room!.peer?.handle ?? 'Ranked')}` : 'Private room · Unrated')}</p><div class="menuList">${item('online', 'Back to Online', icon('world'))}${item('home', 'Main menu', icon('back'))}</div>`,
    'result',
    false,
  )
}
