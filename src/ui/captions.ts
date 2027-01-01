import { roster } from '../sim/moves'
import type { Drama } from '../drama'
import { fighterFiles } from './fighters'
import { el } from './screen'

// The words of a scene, written out as they are said. The rest of the line is
// already there, unseen, so it never wraps halfway through a word.
export class Captions {
  private at = -1
  private seen = -1
  open() {
    this.at = this.seen = -1
    el('drama').hidden = false
  }
  close() {
    el('drama').hidden = true
    el('narrator').textContent = ''
  }
  update(play: Drama) {
    if (play.over) return
    const box = el('drama'),
      { beat } = play
    if (play.at !== this.at) {
      this.at = play.at
      this.seen = -1
      const { who } = beat
      box.classList.toggle('told', who === null)
      box.dataset.side = String(play.speaker ?? '')
      box.style.setProperty('--team', who ? fighterFiles[who].color : '')
      el('speaker').textContent = who ? roster[who].name : ''
      el('narrator').textContent = (who ? roster[who].name + ': ' : '') + beat.text
      box.classList.toggle('last', play.at === play.beats.length - 1)
    }
    const said = Math.floor(play.said)
    if (said === this.seen) return
    this.seen = said
    el('said').textContent = beat.text.slice(0, said)
    el('unsaid').textContent = beat.text.slice(said)
    box.classList.toggle('done', play.finished)
  }
}
