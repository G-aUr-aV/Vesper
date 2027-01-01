import { drills, stats, techniques } from '../training'
import type { Practice } from '../training'
import type { Fight } from '../sim/fight'
import type { Identity } from '../sim/moves'
import { moves, roster } from '../sim/moves'
import { item, icon } from './art'
import { panel, codes, routeKeys } from './screen'
import type { controlLabels } from './screen'
type Device = keyof typeof controlLabels
export function presses(log: Practice, device: Device, hero: Identity, limit = 12) {
  const labels: Record<string, string> = { ...codes(device, hero), '!': 'Dash', '^': 'Jump', G: 'Guard' }
  const history = log.history.slice(-limit)
  return (
    history
      .map(
        ({ keys, tick }, i) =>
          `<span class="tap"><kbd>${Array.from(keys, (k) => labels[k] ?? k).join('+')}</kbd>${i ? `<small>+${tick - history[i - 1].tick}f</small>` : ''}</span>`,
      )
      .join('') || '<span>Inputs appear here</span>'
  )
}
export function dojo(g: Fight, lab: Practice, which: number, device: Device, done: string[]) {
  const hero = g.players[0].id,
    f = roster[hero],
    s = stats(g),
    list = drills(hero)
  const [name, route] = list[which]
  const count = list.filter(([, r]) => done.includes(hero + ':' + r)).length
  return panel(
    'Training lab',
    `<div class="labGrid">
  <section>
  <div class="labTitle"><b>${name}</b><span>${routeKeys(route, device, hero)}</span></div>
  ${route === 'X' ? `<p class="detail">${f.tip} Tap <b>${codes(device, hero).X}</b> when the cue turns gold. A miss resets both fighters for another try.</p>` : ''}
  ${route === '>>D' ? `<p class="detail">Dash in, then tap <b>${codes(device, hero).D}</b> before the step ends. Stronger than your other openers, but easy to punish if it is blocked.</p>` : ''}
  ${route.startsWith('D>>') ? '<p class="detail">Land the first strike and dash in at once. Surge spends half a bar to cancel the recovery, and the string starts over.</p>' : ''}
  <div class="menuList">${item('watch', 'Watch at ½ speed', icon('play'))}
  ${item('retry-drill', route === 'X' ? 'Try this art' : 'Try this combo', icon('practice'))}
  ${item('trace', 'Live input history', '<b>' + (lab.show ? 'On' : 'Off') + '</b>')}</div>
  <div class="trophyHead"><h3>${f.name} · Challenges</h3><b>${count}/${list.length}</b></div>
  <div class="exercises">${list.map(([label, code], i) => `<button aria-pressed="${i === which}" data-do="drill-${i}">${done.includes(hero + ':' + code) ? icon('check') : ''} ${label}</button>`).join('')}</div>
  <p class="detail">Each new drill earns 15 XP. Watch resets positions and does not award credit.</p>
  </section>
  <section>
  <div class="statsRow">${[
    [s.damage, 'Last hit'],
    [s.total, 'Total damage'],
    [s.best, 'Best string'],
  ]
    .map(([v, k]) => `<span><strong>${v}</strong>${k}</span>`)
    .join('')}</div>
  <div class="guideRow">${s.name}<b>${s.frame}</b></div>
  <div class="history">${presses(lab, device, hero)}</div>
  <h3>Attack timing</h3>
  <p class="detail">One frame is 1/60 second. Recovery below is on contact. A miss adds 6 to 12 frames, more for a heavier strike. Grounded cancels can cut recovery short.</p>
  <table class="frames"><thead><tr><th>Attack</th><th>Start</th><th>Active</th><th>Recover</th><th>Power</th></tr></thead><tbody>
  ${techniques(hero)
    .map((k) => {
      const m = moves[k]
      return `<tr><th>${m.name}</th><td>${m.start}</td><td>${m.active}</td><td>${m.end - m.start - m.active}</td><td>${m.power}</td></tr>`
    })
    .join('')}
  </tbody></table></section>
  </div>`,
    'dojo',
  )
}
