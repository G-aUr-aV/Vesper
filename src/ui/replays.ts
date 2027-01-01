import { arenas } from '../arenas'
import { art } from '../assets'
import { Shelf } from '../replay'
import type { Tape } from '../replay'
import { roster } from '../sim/moves'
import { fighterFiles } from './fighters'
import { icon, item } from './art'
import { panel } from './screen'
import type { Print } from './cinema'

const clock = (ticks: number) => {
  const s = Math.round(ticks / 60)
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}
const kinds = {
  versus: 'Fight',
  duel: 'Local duel',
  arcade: 'Arcade',
  survival: 'Survival',
  online: 'Online',
}
const place = ({ billing: { kind, stage } }: Tape) =>
  kinds[kind] +
  (stage === undefined ? '' : kind === 'arcade' ? ' stage ' + (stage + 1) : ' bout ' + (stage + 1))
// Two people on one screen both won and lost it.
const outcome = (t: Tape) =>
  t.billing.kind === 'duel' ? 'P' + (t.end.result + 1) + ' won' : t.end.result === t.seat ? 'Won' : 'Lost'
const day = (when: number) =>
  new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(when)

function card(t: Tape, n: number) {
  const ids = [t.options.hero, t.options.rival] as const
  const face = (i: 0 | 1) =>
    `<i class="${t.end.result === i ? '' : 'lost'}" style="--team: ${fighterFiles[ids[i]].color}"><img src="${art(ids[i] + '.png')}" alt=""></i>`
  const names = ids.map((id) => roster[id].name)
  return `<article><button data-do="tape-${n}" aria-label="Watch ${names[0]} against ${names[1]}, ${place(t)}, ${outcome(t)}, ${clock(t.end.ticks)}, ${day(t.when)}">
    <span class="landscape"><img src="${art(t.arena + '-thumb.webp')}" alt="" title="${arenas[t.arena].name}"><span>
      <span class="corners">${face(0)}<span>${t.end.wins[0]} – ${t.end.wins[1]}</span>${face(1)}</span>
      <small><b>${outcome(t)}</b> · ${place(t)} · ${clock(t.end.ticks)} · ${day(t.when)}</small>
    </span></span></button>
    <button class="keep" data-do="keep-${n}" aria-pressed="${!!t.kept}" aria-label="Keep this replay" title="${t.kept ? 'Kept' : 'Keep'}">${icon('star')}</button></article>`
}
export function replaysScreen(shelf: Shelf) {
  const { tapes } = shelf
  return panel(
    'Replays',
    tapes.length
      ? `<div class="reels">${tapes.map(card).join('')}</div>
    <p class="detail">Your last ${Shelf.room} fights stay here, in this browser. Star one and it stays after that.</p>`
      : `<p class="caption">Every fight you finish is saved here. Watch it back, slow it down, walk around it and take pictures of it.</p>
    <div class="menuList">${item('versus', 'Start a fight', icon('next'))}</div>`,
    'replaysPanel',
  )
}
export function printScreen({ kind, url, file }: Print) {
  const share = !!navigator.canShare?.({ files: [file] })
  const size = file.size / 1e6
  return panel(
    kind === 'picture' ? 'Picture' : 'Film',
    `${kind === 'picture' ? `<img src="${url}" alt="The moment you stopped at">` : `<video src="${url}" controls playsinline loop></video>`}
    <div class="menuList">
      ${item('save-print', 'Save', `<b>${size < 0.95 ? Math.round(size * 1000) + ' KB' : size.toFixed(1) + ' MB'}</b>${icon('save')}`)}
      ${share ? item('share-print', 'Share', icon('share')) : ''}
      ${item('back', 'Back to the replay', icon('back'))}
    </div>`,
    'print',
  )
}
