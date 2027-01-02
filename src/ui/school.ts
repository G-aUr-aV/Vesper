import { steps } from '../lesson'
import type { Course } from '../lesson'
import type { Career } from '../progress'
import { roster } from '../sim/moves'
import type { Identity } from '../sim/moves'
import { emblem, icon, item } from './art'
import { codes, panel } from './screen'

export type Device = 'keyboard' | 'pad' | 'touch'
const held: Record<Device, Record<string, string>> = {
  keyboard: { '>': 'D', v: 'S', G: 'Space', '!': 'Shift' },
  pad: { '>': 'Stick →', v: 'Stick ↓', G: 'LT', '!': 'RT' },
  touch: { '>': 'Stick →', v: 'Stick ↓', G: 'Guard', '!': 'Dash' },
}
// “Hold [G]” becomes the key that guards on whatever is in the player's hands.
function instruction(text: string, device: Device, hero: Identity, markup: boolean) {
  const labels: Record<string, string> = { ...codes(device, hero), ...held[device] }
  return text.replace(/\[(.)\]/g, (_, k) => {
    const label = labels[k]
    if (!markup) return label
    return `<kbd${k === 'X' ? ' class="x"' : ''}>${label}</kbd>`
  })
}
export const spell = (text: string, device: Device, hero: Identity) => instruction(text, device, hero, true)
export const plain = (text: string, device: Device, hero: Identity) => instruction(text, device, hero, false)
const praise = [
  'That’s it',
  'Clean',
  'Good',
  'Just like that',
  'Sharp',
  'Nice throw',
  'Beautiful',
  'You’re out',
  'What a finish',
]
export function lessonCard(c: Course, device: Device) {
  const { title, goal } = c.step
  const well = c.praise > 0
  const marks = well ? goal : Math.min(goal, c.count)
  return `<ol class="ladder" aria-hidden="true">${steps
    .map(
      (_, i) => `<li class="${i < c.at || (well && i === c.at) ? 'past' : i === c.at ? 'here' : ''}"></li>`,
    )
    .join('')}</ol>
  <div class="task"><b>${well ? praise[c.at] : title}</b>${
    goal > 1
      ? `<span class="tries" role="img" aria-label="${marks} of ${goal}">${Array.from({ length: goal }, (_, i) => `<i class="${i < marks ? 'on' : ''}"></i>`).join('')}</span>`
      : ''
  }</div>
  <p>${spell(well ? c.step.text(c.hero, c.rival) : c.text, device, c.hero)}</p>
  <button data-do="skip-step" title="Skip this step">Skip ${icon('right')}</button>`
}
const gained: Record<string, string> = {
  walk: 'Move in',
  string: 'Combo',
  guard: 'Guard',
  low: 'Low guard',
  answer: 'Hit back',
  throw: 'Throw',
  surge: 'Surge',
  break: 'Break',
  art: 'Signature',
}
export function graduation(c: Course, career: Career, earned: boolean) {
  const rival = roster[c.rival].name
  return panel(
    c.skipped > 4 ? 'Lesson over' : 'You can fight',
    `<p class="caption">${
      c.skipped > 4
        ? 'Most steps were skipped. Come back any time, or learn the rest in a real round.'
        : `Everything ${rival} showed you works in every match. Try it in one relaxed round.`
    }</p>
    <ul class="learned">${steps.map((s) => `<li>${icon('check')}${gained[s.id]}</li>`).join('')}</ul>
    ${earned ? `<p class="detail"><b>+60 XP</b>${career.wins ? '' : ' A first win unlocks the headpieces.'}</p>` : ''}
    <div class="menuList">${item('debut', 'Fight one round', icon('next'))}${item('lesson', 'Play the lesson again', icon('reload'))}${item('home', 'Main menu', emblem)}</div>`,
    'graduate',
    false,
  )
}
