import type { Identity } from '../sim/moves.ts'
import { identities } from '../sim/moves.ts'
export const fighterFiles: Record<
  Identity,
  { story: string; ending: string; gear: string; color: string; role: string; habit: string }
> = {
  kaia: {
    story:
      'For five years, Kaia and Elara sparred on this roof. Loser bought noodles. Kaia still keeps the receipt from their last fight tucked inside her glove.',
    ending: 'Elara buys two bowls. Kaia leaves the old receipt under the salt shaker.',
    gear: 'Headset',
    color: '#ff5133',
    role: 'Pressure',
    habit: 'fights at arm’s length and never lets a string drop. Block it out, then answer.',
  },
  elara: {
    story:
      'Three years on the circuit. One silver medal. Back in town, Elara sends her old sparring partner a message. “Same roof. Midnight. I’m hungry.”',
    ending:
      'Kaia orders the usual. Elara slides the silver medal across the table. “You keep it until next year.”',
    gear: 'Crescent moon',
    color: '#61eaff',
    role: 'Reach',
    habit: 'keeps you at the tip of her kicks. Sidestep one and walk inside.',
  },
  rumi: {
    story:
      'Rumi learned to box behind the drum kit in her brother’s club. When he died, the band fell silent. Tonight she’s here to call Zuri back for one last set.',
    ending:
      'Rumi drops a glove and picks up the sticks. Zuri catches the downbeat. By the second bar, the entire roof is dancing.',
    gear: 'Rabbit ears',
    color: '#ff609d',
    role: 'Rushdown',
    habit: 'dashes in behind her gloves and keeps punching. Hold your guard and wait for the gap.',
  },
  zuri: {
    story:
      'Zuri can still hear the last rhythm he played. She’s followed it from the harbor to this rooftop, where his sister waits in pink gloves.',
    ending:
      'Zuri ties her scarf around the empty chair. The first beat is hers. The next three come from Rumi’s gloves.',
    gear: 'Gazelle horns',
    color: '#bdf02e',
    role: 'Evasion',
    habit: 'steps back to make you miss. Walk her down before you swing.',
  },
  veyra: {
    story:
      'Veyra can copy a technique after seeing it once. Her archive holds a thousand forms and one blank page. Only Tara knows what belongs there.',
    ending:
      'Veyra draws Tara’s last step from memory, then tears the page in two. “Tomorrow,” she says, “you can show me again.”',
    gear: 'Iris hairpins',
    color: '#dc94ff',
    role: 'Counter',
    habit: 'waits for your mistake and answers it. Throw her while she guards.',
  },
  tara: {
    story:
      'Tara was the last student at the mountain gate. When Veyra came for its final technique, Tara offered a bargain. “Bring a sparring partner. Leave the pen.”',
    ending:
      'At sunrise Tara opens the gate. Veyra is already waiting, book in her bag. For the first time in years, the school has two students.',
    gear: 'Dawn crown',
    color: '#ffae36',
    role: 'Guard break',
    habit: 'walks in close and grabs. Hit her on the way in.',
  },
  vesper: {
    story:
      'She is the light that stays after the sun has gone. Every last round ever fought was fought under her, and she has kept all of them.',
    ending: 'The stars come back one by one. She counts them, and adds tonight.',
    gear: 'Star trail',
    color: '#ffd48a',
    role: 'Every school',
    habit: 'keeps her distance and wants you to swing first. Make her come to you.',
  },
}
export const cycleFighter = (hero: Identity, direction = 1) =>
  identities[
    ((identities as readonly Identity[]).indexOf(hero) + direction + identities.length) % identities.length
  ]
