import { art } from '../assets'
import { arenas, crown, venues } from '../arenas'
import type { Arena } from '../arenas'
import type { Identity } from '../sim/moves'
import { identities, roster } from '../sim/moves'
import {
  dyes,
  dyeFor,
  milestones,
  coatReady,
  charmReady,
  dyeReady,
  circuit,
  crowned,
  bout,
  MEND,
} from '../progress'
import type { Progress, Look, Run } from '../progress'
import { HP } from '../sim/fight'
import type { Fight } from '../sim/fight'
import type { Tally } from '../tally'
import { fighterFiles } from './fighters'
import { panel, tape } from './screen'
import { icon, square, item } from './art'

export function banner(id: Arena, name: string, sub: string) {
  return `<span class="landscape"><img src="${art(id + '-thumb.webp')}" alt=""><span><small>${sub}</small><strong>${name}</strong></span></span>`
}
// Five stops are on the poster. The sixth keeps its mouth shut until somebody
// has got that far.
const posted = venues.length
const stops = (run: Run) => (run.stage < posted ? `${run.stage + 1}/${posted}` : 'Evening star')
export const place = (run: Run) =>
  run.track === 'survival' ? `Survival · ${run.stage + 1}` : `Arcade · ${stops(run)}`
export function arenaScreen(selected: Arena, open = false) {
  return panel(
    'Arena',
    `<div class="venuelist">${(open ? [...venues, crown as Arena] : venues)
      .map(
        (id) => `<button data-do="map-${id}" aria-pressed="${id === selected}">
  ${banner(id, arenas[id].name, arenas[id].place)}${id === selected ? icon('check') : ''}</button>`,
      )
      .join('')}</div>
  <p class="detail">Your arena, and its music, for Fight, Practice, Local duel${open ? '' : ' and private rooms'}. ${open ? 'Private rooms have their own pick. ' : ''}The circuit has its own stops.</p>`,
    'venuePanel',
  )
}
export function circuitScreen(p: Progress, hero: Identity, tapes = 0) {
  const c = p.career
  const victories = c.wins === 1 ? 'win' : 'wins'
  const saved = p.resume('arcade', hero),
    streak = p.resume('survival', hero)
  const arcade = saved ? circuit[saved.stage].arena : 'tide'
  const survival = streak ? bout(streak).arena : 'neon'
  return panel(
    'The circuit',
    `<div class="routes">
  <button data-do="arcade"> ${banner(arcade, 'Arcade', saved ? 'Resume · ' + stops(saved) : crowned(c) ? 'Six stages' : 'Five stages')}<span>${saved ? `Continue with ${roster[hero].name} at ${arenas[arcade].name}.` : `Follow ${roster[hero].name} from the coast to the rooftop${crowned(c) ? ', and past it' : ''}. One round decides the first two stops, then it’s best of three.`}</span></button>
  <button data-do="survival">${banner(survival, 'Survival', streak ? 'Resume · Bout ' + (streak.stage + 1) : 'Best streak · ' + c.survival)}<span>${streak ? `Continue with ${roster[hero].name} at ${streak.hp} HP and ${streak.meter}% meter.` : `Your health and meter carry over, and a win gives back ${MEND} HP. One loss ends the run.`}</span></button>
  </div><div class="menuList">
  ${item('records', 'Medals', `<b>${c.wins} ${victories} · ${c.xp} XP</b>${icon('right')}`)}
  ${item('replays', 'Replays', `<b>${tapes || ''}</b>${icon('film')}`)}
  ${item('wardrobe', 'Outfits & colors', icon('wardrobe'))}
  </div>`,
    'circuitPanel',
  )
}
export function recordsScreen(p: Progress) {
  const c = p.career
  return panel(
    'Records',
    `<div class="statsRow">${[
      [c.wins, 'Wins'],
      [c.best, 'Best combo'],
      [c.survival, 'Survival'],
      [c.arcade, 'Clears'],
    ]
      .map(([n, label]) => `<span><strong>${n}</strong>${label}</span>`)
      .join('')}</div>
  <div class="trophyHead"><h3>Medals</h3><b>${c.xp} XP</b></div>
  <div class="ranks" aria-label="Best grade with each fighter">${identities
    .map(
      (id) =>
        `<span class="${c.grades[id] ? '' : 'none'}" style="--team: ${fighterFiles[id].color}" title="${roster[id].name}"><img src="${art(id + '.png')}" alt=""><b data-grade="${c.grades[id] ?? ''}">${c.grades[id] ?? '–'}</b><small>${roster[id].name}</small></span>`,
    )
    .join('')}</div>
  ${milestones.map((m) => `<div class="milestone ${m.done(c) ? 'earned' : ''}">${icon(m.done(c) ? 'cup' : 'lock')}<span><b>${m.name}</b><small>${m.goal}</small></span>${m.done(c) ? icon('check') : ''}</div>`).join('')}
  <p class="detail">${p.saved ? 'Saved in this browser. Practice drills and solo fights earn XP.' : 'Storage unavailable. Records last for this session only.'}</p>
  <div class="menuList">${item('wardrobe', 'Outfits & colors', icon('wardrobe'))}</div>`,
    'recordsPanel',
  )
}
const pairing = (hero: Identity, rival: Identity, middle: string) => {
  const face = (id: Identity, way: string) =>
    `<span class="${way}" style="--team: ${fighterFiles[id].color}"><i><img src="${art(id + '.png')}" alt=""></i><b>${roster[id].name}</b></span>`
  return `<div class="pairing">${face(hero, 'one')}<strong>${middle}</strong>${face(rival, 'two')}</div>`
}
export function cardScreen(p: Progress) {
  const r = p.run!,
    stage = bout(r),
    endless = r.track === 'survival',
    n = r.stage + 1
  const last = stage.arena === crown && !endless
  const trail = `<div class="trail">${circuit
    .slice(0, last || crowned(p.career) ? undefined : posted)
    .map((stop, index) => {
      const state = index < r.stage ? 'won' : index === r.stage ? 'live' : ''
      const mark = index < r.stage ? icon('check') : index < posted ? index + 1 : icon('star')
      return `<span class="${state}${index < posted ? '' : ' beyond'}" title="${arenas[stop.arena].name}">${mark}</span>`
    })
    .join('')}</div>`
  return panel(
    endless ? 'Survival' : 'Arcade',
    `<div class="bill"><div>${endless ? '' : trail}${banner(stage.arena, arenas[stage.arena].name, last ? stage.title : (endless ? 'Bout ' : 'Stage ') + n + ' · ' + (endless ? arenas[stage.arena].place : stage.title))}
    <p class="caption">${endless ? `Your health and meter carry over, and a win gives back ${MEND} HP.` : stage.hint}</p></div>
    <div>${pairing(r.hero, stage.options.rival, endless ? `<b>${Math.round((100 * r.hp) / HP)}%</b><small>health</small>` : '<b>VS</b>')}
    <p class="scout"><b>${roster[stage.options.rival].name}</b> ${fighterFiles[stage.options.rival].habit}</p>
    <div class="menuList">${item('enter-bout', endless ? 'Start bout' : 'Start stage', icon('play'))}${r.stage ? item('begin-again', endless ? 'Go to bout 1' : 'Go to stage 1', icon('reload')) : ''}</div></div></div>`,
    'boutPanel',
  )
}
export function wardrobeScreen(p: Progress, hero: Identity, view: Look) {
  const c = p.career,
    coat = coatReady(c),
    charm = charmReady(c)
  const blocked =
    !coat && view.coat
      ? 'Clear Arcade or earn 240 XP to wear this coat.'
      : !charm && view.charm
        ? 'Win a fight or finish three drills to wear this headpiece.'
        : !dyeReady(c, view.dye)
          ? view.dye === 2
            ? `Land a four-hit combo or earn 90 XP for ${dyeFor(hero, 2)[0]}.`
            : `Survive three bouts or earn 420 XP for ${dyeFor(hero, 3)[0]}.`
          : ''
  const mark = (ready: boolean) => icon(ready ? 'switch' : 'lock')
  return `<div id="turntable" aria-hidden="true"></div>
    <div class="viewer fashion"><div class="fighterFile">
    <div class="ribbon">${roster[hero].name} · ${c.xp} XP</div><h2 id="panelTitle">Outfits</h2>
    <div class="menuList">
      ${item('coat', 'Cut', `<b>${view.coat ? 'Ceremony' : 'Classic'}</b>${mark(coat)}`)}
      ${item('charm', 'Gear', `<b>${view.charm ? fighterFiles[hero].gear : 'None'}</b>${mark(charm)}`)}
    </div>
    <div class="swatches">${dyes
      .map((_, i) => dyeFor(hero, i))
      .map(
        ([n, tint], i) =>
          `<button aria-label="${n}" aria-pressed="${view.dye === i}" style="--swatch:${i === 0 ? fighterFiles[hero].color : tint}" title="${n}" data-do="dye-${i}">${!dyeReady(c, i) ? icon('lock') : view.dye === i ? icon('check') : ''}</button>`,
      )
      .join('')}<span>${dyeFor(hero, view.dye)[0]}</span></div>
    <p class="detail" role="status">${blocked || 'Drag to rotate. Your look carries into fights.'}</p>
    <div class="bioActions"${view.dye ? ` style="--highlight-bg:${dyeFor(hero, view.dye)[1]};--button-ink:#1a1022"` : ''}><button data-do="wear" ${blocked ? 'disabled' : ''}>${icon(blocked ? 'lock' : 'check')}Equip</button><button data-do="reset-look">Reset</button></div>
    </div></div>
    <div class="orbitKeys">${square('left', 'Rotate left', 'back')}<span>${icon('orbit')} Drag to rotate</span>${square('right', 'Rotate right', 'right')}</div>
    ${square('back', 'Close outfits', 'close')}`
}
export function summaryScreen(
  p: Progress,
  g: Fight,
  tally: Tally,
  medal: string,
  taped = false,
  advice = '',
) {
  const r = p.run!
  const won = g.result === 0
  const endless = r.track === 'survival'
  const played = Math.min(won ? r.stage - 1 : r.stage, circuit.length - 1)
  const lead = r.cleared ? 'Circuit clear' : r.out ? (endless ? 'Run over' : 'Defeat') : 'Victory'
  const sub = r.cleared
    ? fighterFiles[r.hero].ending
    : endless
      ? `${r.stage} ${r.stage === 1 ? 'win' : 'wins'} · Best ${p.career.survival}`
      : `${played < posted ? `Stage ${played + 1} of ${posted}` : circuit[played].title} · ${arenas[circuit[played].arena].name}`
  const again =
    r.cleared || (r.out && endless)
      ? 'New run'
      : r.out
        ? 'Retry stage'
        : endless
          ? 'Next bout'
          : r.stage === posted
            ? 'Look up'
            : 'Next stage'
  return panel(
    lead,
    `${medal}<p class="caption">${sub}</p>${r.cleared ? '' : tape(tally, g.players[0].id, g.players[1].id)}${r.cleared ? '' : advice}${rewards(p)}<div class="menuList">
  ${item('advance', again, icon('play'))}${taped ? item('watch-last', 'Watch replay', icon('film')) : ''}${item('home', 'Main menu', icon('back'))}</div>`,
    'result' + (r.cleared ? ' cleared' : ''),
    false,
  )
}
export function rewards(p: Progress) {
  return `<div class="rewardStrip"><b>+${p.xp} XP</b><span>${p.rewards.length ? p.rewards.join(' · ') : p.career.xp + ' total XP'}</span></div>`
}
