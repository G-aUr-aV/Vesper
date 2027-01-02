import { version } from '../../package.json'
import { icon, emblem, square, wordmark, item } from './art'
import { cinemaMarkup } from './cinema'
import { crown, venues } from '../arenas'
import type { Arena } from '../arenas'
import { art } from '../assets'
import type { Button, Identity, Playable } from '../sim/moves'
import { techniques } from '../training'
import { fighterFiles, cycleFighter } from './fighters'
import { identities, counterpart, crushes, roster, moves, star } from '../sim/moves'
import type { Difficulty, Fight, Mode, Bot } from '../sim/fight'
import { levels } from '../sim/levels'
import { accuracy } from '../tally'
import { lastWord } from '../lastword'
import type { Grade, Tally } from '../tally'
import type { RunStats } from '../render/frames'
import type { Quality } from '../render/quality'
import { keys, keys2, pad } from '../controls'
export const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
export const order = identities
export const bots: Bot[] = ['idle', 'guard', 'low', 'spar']
export const botNames = { idle: 'Stand', guard: 'High guard', low: 'Low guard', spar: 'Spar' }
const classic = { A: 'Jab', B: 'Cross', C: 'Low', D: 'Kick', X: 'Arts' }
const shorts = {
  kaia: classic,
  elara: classic,
  rumi: { ...classic, D: 'Heavy' },
  zuri: { ...classic, A: 'Slap', B: 'Rush', D: 'Spin' },
  veyra: { ...classic, A: 'Cut', B: 'Palm', D: 'Heel' },
  tara: { ...classic, A: 'Paw', B: 'Elbow', D: 'Heel' },
  vesper: { ...classic, A: 'Cut', C: 'Shadow', D: 'Crescent' },
}
/** What each of them calls her buttons, as the touch controls print them. */
export const buttons = (hero: Identity) => shorts[hero]
export const qualityLabels = { auto: 'Auto', speed: 'Speed', balanced: 'Balanced', ultra: 'Ultra' }
export type Settings = {
  hero: Playable
  rival: Identity
  difficulty: Difficulty
  audio: boolean
  music: boolean
  voices: boolean
  haptics: boolean
  motion: boolean
  quality: Quality
  input: 'auto' | 'on' | 'off'
  metrics: boolean
  hints: boolean
  bot: Bot
  arena: Arena
}
export const preference = 'vesper.1'
export const loadSettings = (): Settings => {
  const pref: Settings = {
    hero: 'kaia',
    rival: 'elara',
    difficulty: 'rookie',
    audio: true,
    music: true,
    voices: true,
    haptics: true,
    motion: !matchMedia('(prefers-reduced-motion: reduce)').matches,
    quality: 'auto',
    input: 'auto',
    metrics: false,
    hints: true,
    bot: 'idle',
    arena: 'panorama',
  }
  try {
    const s = JSON.parse(localStorage.getItem(preference) ?? '{}')
    if (s && typeof s === 'object') {
      for (const k of ['audio', 'music', 'voices', 'haptics', 'motion', 'metrics', 'hints'] as const)
        if (typeof s[k] === 'boolean') pref[k] = s[k]
      if (order.includes(s.hero)) pref.hero = s.hero
      pref.rival = order.includes(s.rival) || s.rival === star ? s.rival : counterpart(pref.hero)
      if (levels.includes(s.difficulty)) pref.difficulty = s.difficulty
      if (['auto', 'on', 'off'].includes(s.input)) pref.input = s.input
      if (Object.hasOwn(qualityLabels, s.quality)) pref.quality = s.quality
      if (venues.includes(s.arena) || s.arena === crown) pref.arena = s.arena
      if (bots.includes(s.bot)) pref.bot = s.bot
    }
  } catch {
    /* Private browsing can deny storage. Keep this session playable. */
  }
  return pref
}
export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(preference, JSON.stringify(s))
  } catch {}
}
const portrait = (id: Identity) => `<img src="${art(id + '.png')}" alt="" draggable="false">`
const select = (id: Identity) =>
  `<button data-do="${id}" class="fighter" style="--team:${fighterFiles[id].color}" title="${roster[id].name} · ${roster[id].school}" aria-label="Choose ${roster[id].name}" aria-pressed="false"><span>${portrait(id)}</span></button>`
const life = (i: number) => `<div class="player p${i}" id="p${i}">
   <div class="mug" id="avatar${i}"></div>
   <div class="meters">
     <div class="nameplate"><span class="who" id="side${i}"></span><b id="fighter${i}"></b>
       <div class="rounds"><i></i><i></i></div>
     </div>
     <div class="hp"><div class="late" id="delay${i}"></div><div class="bar" id="hp${i}"></div></div>
     <div class="strain"><div id="guard${i}"></div></div><div class="charge"><div class="fuel"><div id="fuel${i}"></div></div><div class="pips" id="trait${i}" aria-hidden="true"><i></i><i></i><i></i></div><span id="special${i}"></span></div>
   </div>
 </div>
 <div class="combo c${i}" id="combo${i}" hidden><small id="counter${i}"></small><div id="count${i}"><strong id="hits${i}"></strong> <b id="hitWord${i}"></b></div><em id="damage${i}"></em></div>`
const press = (cmd: string, label: string, symbol = '') =>
  `<button tabindex="-1" aria-label="${label}" data-game="${cmd}" id="pad${cmd}">${symbol}<span>${label}</span></button>`
export function mount() {
  el('game').innerHTML = `
  <div class="vignette"></div><div id="snack" hidden role="status"></div>
  <section id="front" aria-label="Main menu">
    <div class="scrim"></div>
    <div class="utilities">
      ${square('audio', 'Mute audio', 'sound')}${square('settings', 'Settings', 'settings')}${square('screen', 'Fullscreen', 'full')}
    </div>
    <div class="brand">
      <h1 aria-label="Vesper">${wordmark}</h1>
      <div class="subtitle">Aftershock</div>
    </div>
    <nav class="selection" aria-label="Game mode">
      <button class="primary" data-do="versus"><span>Fight</span><small>vs CPU</small>${icon('next')}</button>
      <div class="pair">
       <button class="ghost" data-do="lab">${icon('practice')} Practice</button>
       <button class="ghost" data-do="duel">${icon('people')} Local duel</button>
      </div>
      <div class="pair more">
       <button class="ghost" data-do="circuit">${icon('cup')} Arcade</button>
       <button class="ghost hostedOnly" data-do="online">${icon('world')} Online</button>
       <button class="ghost soloOnly" data-do="wardrobe">${icon('wardrobe')} Outfits</button>
      </div>
      <div class="difficulty">
        <button class="arenaLink" data-do="arenas" title="Select arena">${icon('vista')}<span id="mapName">Midnight District</span></button><div aria-label="Difficulty"><button data-do="prevLevel" aria-label="Easier">${icon('back')}</button><button data-do="level" id="level" title="Change CPU difficulty"></button><button data-do="level" aria-label="Harder">${icon('right')}</button></div>
      </div>
    </nav>
    <section class="heroPick" aria-label="Select fighter">
      <div class="castHeader"><button class="heroName" data-do="profile" title="View fighter" aria-label="View fighter"><span id="discipline"></span><b id="heroName" aria-live="polite"></b>${icon('info')}</button>
      <button class="rivalPick" data-do="rivals" aria-label="Choose opponent"><i>VS</i><span id="rivalFace"></span><b id="rivalName"></b>${icon('switch')}</button></div>
      <div class="roster">${identities.map(select).join('')}</div>
    </section>
    <div class="manual"><button data-do="lesson" id="learn">${icon('star')} Learn to fight</button><button data-do="guide">${icon('guide')} How to play</button><button data-do="demo">${icon('play')} Watch demo</button></div>
  </section>
  <section id="match" aria-label="Match" hidden>
    <div class="hud">${life(0)}${life(1)}
       <div class="clock"><span id="seconds">60</span><small id="round">Round 1</small></div>
    </div>
    <button id="labLink" hidden data-do="dojo" aria-label="Open training lab">${icon('practice')}<span>Lab</span></button>
    <div id="history" hidden></div>
    <button id="stopWatch" data-do="reset" hidden>Stop demo</button>
    <div class="actions">${square('pause', 'Pause match', 'pause')}</div>
    <div id="callout" class="callout" hidden><div id="shout"></div><span id="sub"></span></div>
    <span id="sessionInfo" hidden></span><div id="director" hidden><small id="signatureType"></small><b id="signatureName"></b></div>
    <div id="notify" role="status" hidden></div>
    <div id="hints"></div>
    <section id="course" aria-label="Lesson" hidden></section>
    <p id="tip" role="status" hidden></p>
    <section id="trainer" aria-label="Practice" hidden>
      <button data-do="route" class="lesson" title="Next combo"><b id="route"></b><div id="chain"></div>${icon('right')}</button>
      <button class="dummy" id="partner" data-do="bot" title="Change training partner"><span id="partnerLabel">Opponent</span><b id="bot"></b>${icon('switch')}</button>
      ${square('reset', 'Reset positions', 'reload')}
    </section>
    <div class="demoBar"><button data-do="home">${icon('back')} Exit demo</button>
      <button class="abortTest" data-do="back">${icon('back')} Stop test</button>
      <span class="readout" id="testGauge" hidden>Warming up</span>
      <button data-do="versus">Fight ${icon('next')}</button></div>
    <div id="touch">
      <div id="stick" role="group" aria-label="Movement joystick. Push up to jump, diagonally up to leap left or right, down to sidestep.">
       <div></div><i></i><i></i><i></i><i></i><b aria-hidden="true">Jump</b><span></span>
      </div>
      ${press('dash', 'Dash', icon('next'))}
      ${press('X', 'Arts', emblem)}
      <div class="pad">
       ${press('A', 'Jab')}${press('B', 'Cross')}${press('C', 'Low')}${press('D', 'Kick')}
       ${press('guard', 'Guard', icon('guard'))}
      </div>
    </div>
  </section>
  <section id="drama" data-do="say" aria-label="Story" hidden>
    <button data-do="skip-scene">Skip ${icon('next')}</button>
    <div class="speech" aria-hidden="true"><b id="speaker"></b><p id="line"><span><span id="said"></span><span id="unsaid"></span></span></p><span class="onward">${icon('right')}</span></div>
  </section>
  ${cinemaMarkup}
  <section id="gate" data-do="enter" aria-label="Title" hidden>
    <div class="marquee"><p class="sr">Vesper Aftershock</p>${wordmark}<div class="subtitle">Aftershock</div></div>
    <button id="knock" data-do="enter">Press any key</button>
  </section>
  <section id="bill" data-do="bill" aria-label="Next match" hidden>
    <p id="billing"></p>
    ${[0, 1].map((i) => `<div class="side s${i}"><small id="billTitle${i}"></small><b id="billName${i}"></b><span id="billSchool${i}"></span></div>`).join('')}
    <i class="versus" aria-hidden="true">VS</i>
  </section>
  <div id="wipe" hidden><i></i><i></i></div>
  <section id="overlay" role="dialog" aria-modal="true" aria-labelledby="panelTitle" hidden></section>
  <div id="metrics" hidden></div>
  <div id="narrator" class="sr" aria-live="polite"></div>`
}
/** What the card before a match says: who, from which school, and where. */
export function billCard(pair: [Identity, Identity], line: string) {
  el('billing').textContent = line
  for (const [i, id] of pair.entries()) {
    const { name, title, school } = roster[id]
    el('billName' + i).textContent = name
    el('billTitle' + i).textContent = title
    el('billSchool' + i).textContent = school
    el('bill').style.setProperty('--team' + i, fighterFiles[id].color)
    el('wipe').style.setProperty('--team' + i, fighterFiles[id].color)
  }
}
export function rivalScreen(selected: Identity, duel = false, open = false) {
  const card = (id: Identity) =>
    `<button data-do="rival-${id}" style="--team:${fighterFiles[id].color}" aria-pressed="${id === selected}"><span>${portrait(id)}</span><b>${roster[id].name}</b><small>${fighterFiles[id].role}</small>${id === selected ? icon('check') : ''}</button>`
  // One more came down to join the six. She gets a row of her own.
  return panel(
    duel ? 'Player 2' : 'Opponent',

    `<div class="rivalGrid">${identities.map((id) => card(id)).join('')}</div>
    ${open ? `<div class="rivalGrid seventh">${card(star)}</div>` : ''}
    <p class="detail">Pick a rival for Fight, Practice and Local duel. Pick yourself for a mirror match.</p>`,
    'rivalPanel',
  )
}
export function showHero(hero: Identity, rival: Identity) {
  el('rivalName').textContent = roster[rival].name
  const face = el('rivalFace')
  if (face.dataset.id !== rival) {
    face.innerHTML = portrait(rival)
    face.dataset.id = rival
  }
  face.parentElement!.setAttribute('aria-label', 'Choose opponent, current rival ' + roster[rival].name)
  face.parentElement!.style.setProperty('--team', fighterFiles[rival].color)
  const data = roster[hero]
  el('stage').dataset.hero = hero
  el('heroName').textContent = data.name
  el('heroName').parentElement!.setAttribute('aria-label', 'View ' + data.name + ' in 3D')
  el('discipline').textContent = data.school
  for (const button of document.querySelectorAll<HTMLButtonElement>('.fighter'))
    button.setAttribute('aria-pressed', String(button.dataset.do === hero))
}
export function identity(hero: Identity, rival: Identity, mode: Mode, seat: number) {
  const data = [hero, rival] as const
  const buttons = shorts[data[seat]]
  for (const button of ['A', 'B', 'C', 'D'] as const) {
    const node = el('pad' + button)
    node.querySelector('span')!.textContent = buttons[button]
    node.setAttribute('aria-label', buttons[button])
  }
  data.forEach((name, i) => {
    const fighter = roster[name]
    el('p' + i).dataset.id = name
    el('p' + i).dataset.mirror = String(hero === rival)
    el('avatar' + i).innerHTML = portrait(name)
    el('fighter' + i).textContent = fighter.name
    el('side' + i).textContent = i ? (mode === 'duel' ? 'P2' : 'CPU') : 'P1'
    el('special' + i).textContent = fighter.special
    el('trait' + i).title = fighter.trait.name
    el('combo' + i).hidden = true
  })
  el('trainer').hidden = mode !== 'lab'
  el('labLink').hidden = mode !== 'lab'
  el('history').hidden = el('stopWatch').hidden = true
  el('match').dataset.mode = mode
}
export function codes(which: 'keyboard' | 'pad' | 'touch' | 'second', hero: Identity) {
  return which === 'touch' ? shorts[hero] : which === 'pad' ? pad : which === 'second' ? keys2 : keys
}
// A browser never breaks a line at ›, so a long route needs the hint to wrap.
export const routeKeys = (route: string, which: keyof typeof controlLabels, hero: Identity, active = 0) => {
  const labels = codes(which, hero)
  const jump = { keyboard: 'E', pad: '↑', second: '8', touch: '↑' }[which]
  return route
    .split('')
    .map(
      (b, i) =>
        `<kbd class="${i < active ? 'done' : ''} ${b === 'X' ? 'x' : ''}">${b === '^' ? jump : b === '>' ? '→' : b === 'G' ? { keyboard: 'Space', second: '6', pad: 'LT', touch: 'Guard' }[which] : labels[b as Button]}</kbd>`,
    )
    .map((key, i) =>
      i === 0 || route.slice(i - 1, i + 1) === '>>'
        ? key
        : `<span class="arrow">${route[i - 1] === 'G' || (route[i - 1] === '>' && route[i - 2] !== '>') ? '+' : '›'}<wbr></span>` +
          key,
    )
    .join('')
}
export const controlLabels = { keyboard: 'Keyboard', touch: 'Touch', pad: 'Controller', second: 'Player 2' }
export function hints(padMode: boolean, duel: boolean, hero: Identity) {
  const c = padMode ? pad : keys
  return `<span><kbd>${padMode ? 'L' : 'WASD'}</kbd> Move</span><span><kbd>${padMode ? 'RT' : 'Shift'}</kbd> Dash</span><span><kbd>${padMode ? '↑' : 'E'}</kbd> Jump</span>
 <span><kbd>${c.A}</kbd><kbd>${c.B}</kbd> ${hero === 'kaia' || hero === 'elara' || hero === 'rumi' ? 'Punch' : 'Strike'}</span><span><kbd>${c.C}</kbd><kbd>${c.D}</kbd> ${hero === 'rumi' ? 'Low / Heavy' : 'Kick'}</span>
 <span><kbd>${padMode ? 'LT' : 'Space'}</kbd> Guard</span><span><kbd class="x">${c.X}</kbd> Art</span>
 ${duel ? '<button data-do="guide">P2 controls</button>' : ''}`
}
export function panel(title: string, body: string, style = '', close = true, subtitle = '') {
  return `<div class="panel ${style}">
   <div class="panelhead"><h2 id="panelTitle">${title}</h2>${close ? square('back', 'Back', 'close') : ''}</div>
   ${subtitle ? `<p class="caption">${subtitle}</p>` : ''}
   ${body}</div>`
}
export function pauseScreen(lab: boolean, lesson = false) {
  return panel(
    'Paused',
    `<div class="menuList">${item('resume', 'Resume', icon('play'))}${lab && !lesson ? item('dojo', 'Training lab', icon('practice')) : ''}${item('guide', 'Moves & controls', icon('guide'))}${item('settings', 'Settings', icon('settings'))}${item('again', lesson ? 'Restart lesson' : lab ? 'Restart practice' : 'Restart match', icon('reload'))}${item('home', 'Main menu', emblem)}</div>`,
    'paused',
    false,
  )
}
// Both fighters' numbers on one bar each. The better one is the bright one.
export function tape(tally: Tally, hero: Identity, rival: Identity) {
  const [one, two] = tally.sheets
  const rows = [
    ['Damage', one.damage, two.damage, ''],
    ['Strikes landed', accuracy(one), accuracy(two), '%'],
    ['Longest string', one.best, two.best, ''],
    ['Parries & perfect guards', one.reads, two.reads, ''],
    ['Arts landed', one.arts, two.arts, ''],
  ] as const
  const colors = [fighterFiles[hero].color, hero === rival ? '#d8cfe6' : fighterFiles[rival].color]
  return `<div class="tape" style="--one: ${colors[0]}; --two: ${colors[1]}">${rows
    .map(([label, a, b, unit]) => {
      const share = a + b ? Math.round((100 * a) / (a + b)) : 50
      return `<div class="${a === b ? 'even' : ''}"><b class="${a >= b && a ? 'top' : ''}">${a}${unit}</b><span>${label}</span><b class="${b >= a && b ? 'top' : ''}">${b}${unit}</b><i><u style="width: ${share}%"></u></i></div>`
    })
    .join('')}</div>`
}
export function faceoff(g: Fight) {
  const face = (i: 0 | 1) => {
    const id = g.players[i].id
    return `<span class="${g.result === i ? '' : 'lost'}" style="--team: ${fighterFiles[id].color}"><i>${portrait(id)}</i><b>${roster[id].name}</b></span>`
  }
  return `<div class="faceoff">${face(0)}<strong>${g.players[0].wins} – ${g.players[1].wins}</strong>${face(1)}</div>`
}
/** Stands beside the panel, over the winner herself. */
export function parting(g: Fight) {
  const line = lastWord(g)
  if (!line) return ''
  return `<p class="parting" style="--team: ${fighterFiles[g.players[g.result!].id].color}"><span>${line}</span></p>`
}
export const stamp = (grade: Grade, record: boolean) =>
  `<div class="grade" data-grade="${grade}" role="img" aria-label="Grade ${grade}${record ? ', your best with this fighter' : ''}"><b>${grade}</b><small>${record ? 'New best' : 'Grade'}</small></div>`
export function resultScreen(
  g: Fight,
  tally: Tally,
  medal: string,
  arena: string,
  taped = false,
  gains = '',
  advice = '',
) {
  const winner = g.result!
  const duel = g.options.mode === 'duel'
  const [hero, rival] = g.players.map((p) => p.id)
  return (
    parting(g) +
    panel(
      duel
        ? roster[g.players[winner].id].name + ' wins'
        : winner
          ? 'Defeat'
          : tally.flawless === g.players[0].wins
            ? 'Flawless'
            : 'Victory',
      `${medal}${faceoff(g)}${tape(tally, hero, rival)}${advice}
 ${gains}<div class="menuList">${item('again', 'Rematch', icon('next'))}${taped ? item('watch-last', 'Watch replay', icon('film')) : ''}${item('home', 'Main menu', emblem)}</div>`,
      'result',
      false,
      (duel ? 'Player ' + (winner + 1) : roster[g.players[winner].id].name + ' wins') + ' · ' + arena,
    )
  )
}
export function settingScreen(s: Settings, status: string, inMatch: boolean, feels: boolean) {
  const row = (name: string, label: string, v: string | boolean) =>
    item(name, label, `<b>${typeof v === 'boolean' ? (v ? 'On' : 'Off') : v}</b>${icon('right')}`)
  return panel(
    'Settings',
    `<div class="menuList">
 ${row('quality', 'Graphics', qualityLabels[s.quality])}
 <p class="detail">${{ auto: 'Adjusts the picture as you play, to keep the fight smooth.', speed: 'Lightest load for older devices.', balanced: 'A crisp picture that stays the same all match.', ultra: 'Sharpest image. Uses more GPU power.' }[s.quality]}</p>
 ${row('audio', 'Sound', s.audio)}
 ${row('music', 'Music', s.music)}
 ${row('voices', 'Voices', s.voices)}
 ${feels ? row('haptics', 'Vibration', s.haptics) : ''}
 ${row('motion', 'Camera effects', s.motion)}
 ${row('input', 'Touch controls', s.input)}
 ${row('hints', 'Fight hints', s.hints)}
 ${row('metrics', 'Show FPS', s.metrics)}
 ${inMatch ? '' : item('test', 'Performance test', '<b>25 sec</b>' + icon('play'))}
 </div>
 <p class="stat" id="device">Vesper ${version.replace(/\.0$/, '')}<span ${s.metrics ? '' : 'hidden'}> · ${status}</span></p>`,
    'settings',
  )
}
/** What the numbers come to, for someone who only wants to know if it plays well. */
export function verdict({ fps, slow, frames }: RunStats, quality: Quality) {
  const late = slow / frames
  const tip = quality === 'speed' ? '' : ' Lower the quality in Settings.'
  if (fps >= 56 && late < 0.03) return 'Runs smoothly'
  if (fps >= 50 && late < 0.15) return 'Runs well, with a few dips'
  if (fps >= 28) return `Playable, but not smooth.${tip}`
  return `Too heavy for this device.${tip}`
}

export function reportScreen(stats: RunStats | null, device: string, quality: Quality) {
  const result = stats
    ? `
    <p class="verdict">${verdict(stats, quality)}</p>
    <div class="reading">
      <b id="avg">${stats.fps.toFixed(1)} <small>FPS</small></b>
      <span>Average over ${stats.seconds.toFixed(0)} seconds of fighting</span>
    </div>
    <div class="guideRow">95% of frames took at most<b>${stats.p95.toFixed(1)} ms</b></div>
    <div class="guideRow">Frames over 20 ms<b>${stats.slow} (${((100 * stats.slow) / stats.frames).toFixed(1)}%)</b></div>
    <p class="detail">60 FPS gives each frame 16.7 ms. ${stats.resized ? 'The picture was resized to keep up. It started at ' + stats.first + '.' : ''}</p>
    <p class="stat">${qualityLabels[quality]} · ${device}</p>`
    : '<p class="caption">Test interrupted. Keep the game visible for the whole fight to measure frame rate.</p>'
  return panel(
    'FPS test',
    result +
      `<div class="menuList">${item('test', 'Run again', icon('reload'))}${item('settings', 'Settings', icon('settings'))}${item('home', 'Main menu', emblem)}</div>`,
    'report',
  )
}

export function guideScreen(
  hero: Identity,
  rival: Identity,
  device: keyof typeof controlLabels,
  duel: boolean,
) {
  const player = device === 'second' ? rival : hero
  const meta = roster[player]
  const labels = codes(device, player)
  const folding = techniques(player)
    .filter(crushes)
    .map((s) => moves[s].name)
    .join(' or ')
  const tabs = Object.entries(controlLabels)
    .filter(([id]) => id !== 'second' || duel)
    .map(([id, text]) => `<button data-do="key-${id}" aria-pressed="${id === device}">${text}</button>`)
    .join('')
  const directions = {
    keyboard: ['A / D', 'W / S', 'Shift', 'E', 'Space', 'S + Space', 'L'],
    touch: ['← / →', 'Stick ↓', 'Dash', 'Stick ↑', 'Guard', 'Down + Guard', 'Arts'],
    pad: ['Stick ← →', '↓ / LB', 'RT', 'Stick ↑', 'LT', 'Down + LT', 'RB'],
    second: ['← / →', '↑ / ↓', '7', '8', '6', '↓ + 6', '3'],
  }[device]
  const actions = ['Move', 'Sidestep', 'Dash', 'Jump', 'High & mid guard', 'Low guard', meta.special]
  return panel(
    'How to play',
    `<div class="tabs">${tabs}</div>
 <div class="columns">
 <div><h3>Controls</h3>
 ${directions.map((a, i) => `<div class="guideRow">${actions[i]}<kbd class="${i === 6 ? 'x' : ''}">${a}</kbd></div>`).join('')}
 <div class="buttonsList">${(['A', 'B', 'C', 'D'] as Button[]).map((b) => `<div><kbd>${labels[b]}</kbd> ${moves[meta.moves[b]].name}</div>`).join('')}</div>
 <p class="detail"><b>${meta.trait.name}.</b> ${meta.trait.line}</p>
 <p class="detail">Launch with forward + ${labels.B}, then juggle with ${labels.A}. Chain hits to charge your art. ${meta.tip}</p>
 <p class="detail">${device === 'second' ? 'Use the number row. A second player can also use a connected gamepad.' : device === 'touch' ? 'Push the stick up to jump, or diagonally up to leap left or right. Use an attack in the air. Hold down and Guard to block a sweep.' : 'Double tap a direction to dash. Sidestep a straight punch, or duck under a high kick with low guard.'}</p>
 </div>
 <div><h3>${meta.name} · ${meta.school}</h3>
 ${meta.routes.map(([label, route]) => `<div class="guideRow"><span>${label}</span><div>${routeKeys(route, device, player)}</div></div>`).join('')}
 <div class="guideRow"><span>${moves[meta.launcher].name}</span><div>Forward + <kbd>${labels.B}</kbd></div></div>
 <div class="guideRow"><span>${moves[meta.airKick].name}</span><div><kbd>${directions[3]}</kbd> <kbd>${labels.D}</kbd></div></div>
 <div class="guideRow"><span>Air link</span><div>${routeKeys('^AD', device, player)}</div></div>
 <div class="guideRow"><span>${moves[meta.back.A].name}</span><div>Back + <kbd>${labels.A}</kbd></div></div>
 <div class="guideRow"><span>${moves[meta.back.C].name} / ${moves[meta.back.D].name}</span><div>Back + <kbd>${labels.C}</kbd> / <kbd>${labels.D}</kbd></div></div>
 <div class="guideRow"><span>${moves[meta.forward].name}</span><div>Forward + <kbd>${labels.D}</kbd></div></div>
 <div class="guideRow"><span>${moves[meta.rush].name}</span><div>Dash in › <kbd>${labels.D}</kbd></div></div>
 </div></div>
 <h3>Advanced techniques</h3>
 ${[
   ['Throw', labels.A],
   ['Parry', labels.B],
   ['Evasive roll', directions[2]],
   [meta.ultimate, labels.X],
 ]
   .map(
     ([n, v]) =>
       `<div class="guideRow"><span>${n}</span><div>${directions[4]} + <kbd>${v}</kbd></div></div>`,
   )
   .join('')}
 <div class="guideRow"><span>Surge · half a bar</span><div>Dash in as your strike lands</div></div>
 <div class="guideRow"><span>Break · half a bar</span><div>${directions[4]} + <kbd>${directions[2]}</kbd> while you are being hit</div></div>
 <p class="detail">Surge cancels the strike you just landed and carries you back in for another string. It works on a blocked strike too. Break blasts your rival away to end a combo, but one who sees it coming, stops and guards gets a free hit. Only one Surge fits in a combo, and its hits don’t fill your bar.</p>
 <p class="detail">Catch a rival mid-attack with ${folding} and they crumple to their knees, open to anything. A heavy blow near the edge throws them into the light fence and leaves them stunned for a follow-up.</p>
 ${device === 'touch' ? `<p class="detail">Slide from Guard and release on ${labels.A} to throw or ${labels.B} to parry.</p>` : ''}
 <p class="detail">Stand guard against highs and mids. Down + Guard blocks lows and ducks highs and throws. Guard a heavy blow and “Your turn” shows: release Guard and tap ${labels.A} at once to hit back, or ${labels.D} if it names your ${buttons(player).D}. A rival who throws the same string three times running leaves a longer “Opening”. Guard a jump kick and you get to move first.</p>
 <p class="detail">Hold Guard and press the second input. Press ${labels.A} the moment you are grabbed to escape a throw. Parry just before impact and hold down for lows.</p>
 <p class="detail">Ordinary strikes can’t break guard. When the line below your health turns red, a signature can. Tara’s Citadel can always break a held guard. A perfect guard or parry stops both the break and chip damage. The line drains between attacks, faster with Guard released.</p>
 <p class="detail">Dash back to bait a miss. After a knockdown, hold Guard to stand early or tap Dash to roll. Low kicks catch rolls.</p>
 <p class="detail">With a full bar, Arts throws your signature and costs half of it. Right after a string that leaves her standing, it can’t miss. Guard + Arts spends the whole bar: land it clean on the ground and your ultimate begins. It hits hardest of all.</p>`,
    'guide',
  )
}

export function profileScreen(hero: Identity) {
  const f = roster[hero]
  const other = roster[cycleFighter(hero)]
  const history = fighterFiles[hero].story
  const technique = f.tip
  return `<div id="turntable" aria-hidden="true"></div>
  <div class="viewer">
    <div class="fighterFile">
      <div class="ribbon">${f.school} <i></i> ${f.title}</div>
      <h2 id="panelTitle">${f.name}</h2>
      <p class="story">${history}</p>
      <p class="technique">${technique}</p>
      <p class="technique trait"><b>${f.trait.name}</b> ${f.trait.line}</p>
      <div class="bioActions">
        <button data-do="preview">${icon('play')}${f.special}</button>
        <button data-do="lab" title="Practice ${f.special}">${icon('practice')}Practice this move</button>
      </div>
      <div class="profileTools"><button data-do="wardrobe" class="swap">${icon('wardrobe')} Outfits</button><button data-do="swap" class="swap">${icon('switch')} View ${other.name}</button></div>
    </div>
  </div>
  <div class="orbitKeys">
    ${square('left', 'Rotate left', 'back')}<span>${icon('orbit')} Drag to rotate</span>${square('right', 'Rotate right', 'right')}
  </div>
  ${square('back', 'Close fighter profile', 'close')}`
}
