import { el, botNames, buttons, hints, identity, routeKeys } from './screen'
import { fighterFiles } from './fighters'
import { SLAM, roster, moves, launches, inFlight, yields, answer } from '../sim/moves'
import { HP, HALF } from '../sim/fight'
import type { Fight, Cue, Combatant } from '../sim/fight'
import { drills, lessons } from '../training'
import type { Practice } from '../training'
import type { Identity, Playable } from '../sim/moves'
import type { Course } from '../lesson'
import { lessonCard, plain, spell } from './school'
import { Tally } from '../tally'
import { shouted } from '../shout'
import { pad, keys } from '../controls'
function set(id: string, t: string) {
  const node = el(id)
  if (node.textContent !== t) node.textContent = t
}
function toggle(id: string, on: boolean) {
  const node = el(id)
  if (node.hidden === on) node.hidden = !on
}
function announce(text: string) {
  set('narrator', text)
}
function scale(id: string, portion: number, jump = false) {
  const n = el(id),
    value = 'scaleX(' + Number(portion.toFixed(3)) + ')'
  if (n.style.transform !== value) {
    if (jump) n.style.transition = 'none'
    n.style.transform = value
  }
}
// Everything that can move a health or focus bar.
const spends = new Set<Cue['event']>([
  'hit',
  'clash',
  'strike',
  'surge',
  'burst',
  'armor',
  'rim',
  'perfect',
  'parry',
  'end',
  'ko',
])
type LessonRecord = { name: string; route: string; count: number; last: number }
export class HUD {
  lesson: LessonRecord = { name: '', route: '', count: 0, last: 0 }
  which = 0
  private focus = [-1, -1]
  /** The match is about to go on after a pause. */
  holding = false
  feedback = ['', '']
  ends = [0, 0]
  call = ''
  noteUntil = 0
  // A word is on its way into the sky, then there, and then it's gone.
  private hush: 'coming' | 'up' | null = null
  touch = false
  usingPad = false
  /** Whether the keys are spelled out along the foot of the screen as a match starts. */
  primer = true
  refill = false
  arenaName = 'Midnight District'
  seat = 0
  /** The other fighter is played from somewhere else, so advice is only for this side. */
  remote = false
  hintsKey = ''
  tally = new Tally()
  finisher = ''
  /** The picture behind all this. A knockout it has spelled out isn't said twice. */
  film = { burst: false, spelled: false, calling: false, reduced: true }
  card = ''
  asked = ''
  lessonOn = false
  get device() {
    return this.touch ? 'touch' : this.usingPad ? 'pad' : 'keyboard'
  }
  start(g: Fight, touch: boolean, usingPad: boolean, lesson = false) {
    this.which = 0
    this.call = ''
    el('callout').hidden = true
    this.noteUntil = 0
    this.feedback = ['', '']
    this.ends = [0, 0]
    this.hush = null
    this.hintsKey = this.card = this.asked = ''
    el('tip').hidden = true
    el('match').classList.remove('tipped')
    delete el('match').dataset.ask
    this.tally.reset()
    this.finisher = ''
    this.touch = touch
    this.usingPad = usingPad
    identity(g.players[0].id, g.players[1].id, g.options.mode, this.seat)
    el('match').classList.toggle('lesson', lesson)
    this.lessonOn = lesson
    el('course').hidden = !lesson
    if (lesson) el('trainer').hidden = el('labLink').hidden = true
    this.lesson = { name: '', route: '', count: 0, last: 0 }
    this.redraw(g)
    this.update(g, [], true)
  }
  drills(g: Fight) {
    return drills(g.players[0].id)
  }
  nextDrill(g: Fight) {
    this.which = (this.which + 1) % this.drills(g).length
    this.redraw(g)
  }
  redraw(g: Fight) {
    const text = hints(this.usingPad, g.options.mode === 'duel', g.players[this.seat].id)
    if (this.hintsKey !== text) {
      this.hintsKey = text
      el('hints').innerHTML = text
    }
    for (const p of g.players) this.signature(p)
    if (!g.lab) return
    const [name, route] = this.drills(g)[this.which]
    const l = this.lesson
    if (l.route !== route) {
      l.count = 0
      l.route = route
      l.name = name
    }
    const challenge = route === 'X'
    const partner = el<HTMLButtonElement>('partner')
    partner.disabled = challenge
    partner.title = challenge ? 'Time your signature on the gold cue' : 'Change training partner'
    if (!challenge) delete partner.dataset.result
    set('partnerLabel', challenge ? lessons[g.players[0].id as Playable] : 'Opponent')
    set('bot', challenge ? 'Ready' : botNames[g.bot])
    set('route', l.count === route.length ? 'Connected' : name)
    el('trainer').classList.toggle('long', route.length > 4)
    el('chain').innerHTML = routeKeys(
      route,
      this.touch ? 'touch' : this.usingPad ? 'pad' : 'keyboard',
      g.players[0].id,
      l.count,
    )
    el('chain').parentElement?.classList.toggle('complete', l.count === route.length)
  }
  // The lesson card, and the touch buttons it is talking about.
  school(g: Fight, c: Course) {
    const key = [c.at, c.count, c.praise > 0, c.text, this.device].join('|')
    if (this.card !== key) {
      const fresh = !this.card.startsWith(c.at + '|')
      this.card = key
      const node = el('course')
      node.innerHTML = lessonCard(c, this.device)
      node.classList.toggle('well', c.praise > 0)
      node.classList.toggle('slip', c.slipping)
      if (fresh || c.slipping) announce(c.step.title + '. ' + plain(c.text, this.device, c.hero))
    }
    const ask = c.ask(g).join(' ')
    if (this.asked !== ask) {
      this.asked = ask
      el('match').dataset.ask = ask
    }
  }
  tip(text: string, hero: Identity) {
    const key = text && text + this.device
    if (this.card === key) return
    this.card = key
    const node = el('tip')
    node.hidden = !text
    if (text) node.innerHTML = spell(text, this.device, hero)
    el('match').classList.toggle('tipped', !!text)
  }
  timing(g: Fight, lab: Practice) {
    const l = this.lesson
    if (l.route !== 'X') return
    if (lab.completed && !l.count) {
      l.count = 1
      this.redraw(g)
    }
    if (lab.completed) l.last = g.beat
    set('bot', lab.prompt)
    const key = lab.completed ? 'won' : lab.prompt === 'Now!' ? 'now' : 'wait'
    const partner = el('partner')
    if (partner.dataset.result !== key) partner.dataset.result = key
  }
  signature(p: Combatant) {
    const ready = p.power >= 100,
      i = p.side
    el('p' + i).classList.toggle('charged', ready)
    if (i === this.seat) el('padX').classList.toggle('ready', ready)
    const key = this.touch ? 'Arts' : this.usingPad ? pad.X : keys.X
    const prompt = i === this.seat ? key : 'Ready'
    set('special' + i, roster[p.id].special + (ready ? ' · ' + prompt : ''))
  }
  shout(line: string, kind = 'round', sub = '') {
    if (this.call === line) return
    this.call = line
    toggle('callout', !!line)
    if (!line) return
    const tag = el('shout')
    tag.textContent = line
    set('sub', sub)
    el('callout').dataset.kind = kind
    for (const a of tag.getAnimations()) {
      a.cancel()
      a.play()
    }
    announce(line + ' ' + sub)
  }
  note(g: Fight, msg: string, ticks = 45, side = 0) {
    const label = el('notify')
    label.dataset.side = String(side)
    label.dataset.id = g.players[side].id
    label.style.borderColor = fighterFiles[g.players[side].id].color
    this.noteUntil = g.beat + ticks
    set('notify', msg)
  }
  /** Whether somebody at this screen plays the fighter on that side. */
  private advises(g: Fight, side: number) {
    return side === this.seat || (g.options.mode === 'duel' && !this.remote)
  }
  // A word the picture has already put up, as tall as they are, needs no label.
  private turned(g: Fight, cue: Cue, word: string, side: number) {
    if (this.film.reduced || !shouted(cue, g)) this.note(g, word, 36, side)
    else {
      announce(word)
      this.hush = 'coming'
    }
  }
  lessonHit(g: Fight, cue: Cue) {
    if (!g.lab || cue.side) return
    const l = this.lesson
    if (l.route === 'X' || ((cue.event === 'dash' || cue.event === 'surge') && !l.route.includes('>>')))
      return
    if (l.count === l.route.length && g.beat - l.last < 34) return
    const f = roster[g.players[0].id]
    if (l.route === 'GA' || l.route === 'GX') {
      if (cue.chain === 'G+A') l.count = l.route === 'GA' ? 2 : 0
      else if (cue.chain === 'G+X' && l.route === 'GX') l.count = g.sequence ? 1 : 2
      else l.count = 0
    } else if (l.route === '>>D') {
      // A dash forward, then the strike that grows out of it.
      const dashed = cue.event === 'dash' && g.players[0].dashX > 0.5
      l.count = dashed ? 2 : l.count === 2 && cue.move === f.rush ? 3 : 0
    } else if (l.route.startsWith('D>>')) {
      // Heavy strike, surge, then the whole first string in one combo.
      const string = l.route.slice(3)
      if (cue.event === 'surge') l.count = l.count === 1 ? 3 : 0
      else if (cue.event === 'dash') return
      else if (l.count >= 3)
        l.count =
          cue.chain === string.slice(0, l.count - 2) && g.players[0].hits === l.count - 1 ? l.count + 1 : 0
      else l.count = cue.chain === 'D' ? 1 : 0
    } else if (l.route === '^AD') {
      l.count =
        cue.event === 'jump'
          ? 1
          : l.count === 1 && cue.move === 'hammer'
            ? 2
            : l.count === 2 && cue.move === f.airKick
              ? 3
              : 0
    } else if (l.route === '^D') {
      l.count = cue.event === 'jump' ? 1 : cue.move === f.airKick ? 2 : 0
    } else if (!cue.chain) return
    else if (l.route === '>BA') {
      // The direction and launcher form a single command. Only give credit
      // when the fighter’s lead strike catches the airborne opponent.
      if (cue.move === f.launcher && cue.chain === 'B') l.count = 2
      else l.count = l.count === 2 && cue.move === f.moves.A && g.players[1].juggle > 1 ? 3 : 0
    } else l.count = l.route.startsWith(cue.chain) ? cue.chain.length : 0
    l.last = g.beat
    this.redraw(g)
  }
  event(g: Fight, cue: Cue) {
    const p = g.players[cue.side]
    const i = cue.side
    switch (cue.event) {
      case 'hit': {
        this.lessonHit(g, cue)
        this.flinch(1 - i, Math.min(1, 0.15 + (cue.amount ?? 0) / 160))
        // The card names what she chose to do, not the last blow of it.
        if (cue.move && !g.players[1 - i].health)
          this.finisher =
            cue.chain === 'G+X'
              ? roster[p.id].ultimate
              : cue.chain === 'G+A'
                ? roster[p.id].throwName
                : moves[cue.move].name
        const n = p.hits
        const airborne = g.players[1 - i].juggle > 1
        if (cue.move && !airborne && (inFlight(cue.move) || launches(cue.move)))
          this.note(g, moves[cue.move].name, 27, i)
        if (n >= 2 || cue.counter) {
          const praise = n > 8 ? 'Unreal' : n > 6 ? 'Relentless' : n > 4 ? 'Fierce' : ''
          set('counter' + i, praise || (airborne ? 'Air juggle' : cue.counter ? 'Counter' : ''))
          set('hits' + i, n >= 2 ? String(n) : '')
          set('hitWord' + i, n >= 2 ? 'Hits' : '')
          toggle('count' + i, n >= 2)
          set('damage' + i, p.total + ' damage')
          const heat = String(Math.min(3, Math.floor(n / 2.5)))
          if (el('combo' + i).dataset.heat !== heat) el('combo' + i).dataset.heat = heat
          // The word goes up first, and the sum follows in the same place.
          if (!this.film.reduced && shouted(cue, g)) this.hush = 'coming'
          this.ends[i] = g.beat + 63
          this.ends[1 - i] = 0
          const node = el('combo' + i)
          toggle('combo' + i, !this.hush)
          node.classList.add('pop')
          for (const anim of node.getAnimations()) {
            anim.cancel()
            anim.play()
          }
        }
        break
      }
      case 'wrongGuard':
        if (cue.move && this.advises(g, i))
          this.note(g, moves[cue.move].level === 'low' ? 'Block low' : 'Stand guard', 36, i)
        break
      case 'opening':
        this.note(g, 'Opening', 15, i)
        break
      case 'perfect':
        this.note(g, 'Perfect guard', 32, i)
        break
      case 'parry':
        this.note(g, 'Parry', 32, i)
        break
      case 'punish':
        this.turned(g, cue, 'Punish', i)
        break
      case 'shatter':
        this.turned(g, cue, 'Guard break', i)
        break
      case 'tech':
        this.note(g, 'Throw escape', 32, i)
        break
      case 'grab':
        this.note(g, roster[p.id].throwName, 28, i)
        break
      case 'jump':
        this.lessonHit(g, cue)
        break
      case 'dash':
        this.lessonHit(g, cue)
        break
      case 'surge':
        this.note(g, 'Surge', 30, i)
        this.lessonHit(g, cue)
        break
      case 'burst':
        this.note(g, 'Break', 34, i)
        break
      case 'crumple':
        this.note(g, 'Crumple', 42, i)
        break
      case 'rim':
        this.turned(g, cue, 'Ring shock', 1 - i)
        break
      case 'armor':
        this.note(g, roster[p.id].trait.name, 30, i)
        break
      case 'trait':
        // Name it when it pays out. The pips already show a stored charge.
        if (cue.move)
          this.note(g, roster[p.id].trait.name + ((cue.amount ?? 1) > 1 ? ' ×' + cue.amount : ''), 30, i)
        break
      // The night comes down, or an old blow lands a second time.
      case 'dusk':
      case 'echo':
        this.note(g, cue.event === 'dusk' ? 'Nightfall' : roster[p.id].trait.name, 30, i)
        break
      case 'empty':
        if (!i) this.note(g, 'Charge your meter', 36)
        break
      case 'strike':
        if (!g.sequence && cue.move && moves[cue.move].special) this.note(g, moves[cue.move].name, 41, i)
        break
      case 'bell':
        this.ends = [0, 0]
        this.hush = null
        this.noteUntil = 0
        break
      case 'evade':
        this.note(
          g,
          p.action === 'heartbeat'
            ? 'High slip'
            : p.action === 'sunwheel'
              ? 'Low vault'
              : p.airborne
                ? 'Air evade'
                : p.action === 'roll'
                  ? 'Roll'
                  : 'Sidestep',
          23,
          i,
        )
        break
      case 'clash':
        if (p.blocked) {
          // Somebody at the controls hears that it is her turn now.
          const turn = this.advises(g, 1 - i) && cue.move && yields(cue.move)
          const reply = turn && answer(cue.move!)
          const hint = reply === 'D' ? `Your turn: ${buttons(g.players[1 - i].id).D}` : 'Your turn'
          const risk = g.players[1 - i].guardAtRisk
          this.note(g, turn ? hint : risk ? 'Guard at risk' : 'Guard', turn ? 26 : 18, 1 - i)
        }
        break
    }
  }
  /** Her picture takes the blow too, so the eye can read who is hurt without leaving the bars. */
  private flinch(side: number, force: number) {
    if (this.film.reduced) return
    const away = side ? 1 : -1
    el('p' + side)
      .querySelector<HTMLElement>('.mug img')!
      .animate(
        [
          {
            translate: `${away * (4 + 12 * force)}% ${3 * force}%`,
            filter: 'brightness(1.9) saturate(0.5)',
          },
          { translate: `${away * -5 * force}% 0`, filter: 'brightness(0.75)', offset: 0.38 },
          { translate: '0 0', filter: 'none' },
        ],
        { duration: 150 + 190 * force, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)' },
      )
  }
  /** Somebody has gone to another moment of a replay. Forget what was being said. */
  rewind(g: Fight) {
    this.ends = [0, 0]
    this.hush = null
    this.noteUntil = 0
    this.shout('')
    this.update(g, [], true)
  }
  update(g: Fight, cues: Cue[], snap = false) {
    const jump = snap || cues.some((c) => c.event === 'bell')
    if (this.refill && !jump)
      for (const id of ['hp', 'delay', 'fuel']) for (let i = 0; i < 2; i++) el(id + i).style.transition = ''
    this.refill = jump
    this.tally.take(g, cues)
    for (const c of cues) this.event(g, c)
    const timer = g.lab ? '∞' : String(g.seconds).padStart(2, '0')
    set('seconds', timer)
    el('seconds').classList.toggle('urgent', !g.lab && g.seconds < 11)
    set('round', this.lessonOn ? 'Lesson' : g.lab ? 'Practice' : 'Round ' + g.round)
    // A guard pressed just after a signature turns it into the ultimate, which takes
    // the rest of the bar without a cue of its own.
    const spent = g.players.some((p, i) => p.power !== this.focus[i])
    if (g.elapsed < 1 || jump || spent || cues.some((c) => spends.has(c.event))) {
      for (const [i, p] of g.players.entries()) {
        this.focus[i] = p.power
        scale('hp' + i, p.health / HP, jump)
        scale('delay' + i, p.health / HP, jump)
        scale('fuel' + i, p.power / 100, jump)
        el('p' + i).classList.toggle('half', p.power >= HALF)
        this.signature(p)
        el('p' + i).classList.toggle('critical', p.health > 0 && p.health <= HP * 0.23)
        el('p' + i)
          .querySelectorAll('.rounds i')
          .forEach((q, j) => q.classList.toggle('won', j < p.wins))
      }
    }
    for (const p of g.players) {
      const pips = el('trait' + p.side),
        lit = String(p.flow)
      if (pips.dataset.lit !== lit) pips.dataset.lit = lit
      const mark = el('guard' + p.side)
      const level = Math.floor(p.strain)
      if (mark.dataset.level !== String(level)) {
        mark.dataset.level = String(level)
        scale('guard' + p.side, level / 100)
        mark.classList.toggle('warning', p.guardAtRisk)
      }
    }
    if (this.film.calling) this.hush = 'up'
    else if (this.hush === 'up') {
      this.hush = null
      this.ends = this.ends.map((end) => end && Math.max(end, g.beat + 40))
      if (this.noteUntil > g.beat) this.noteUntil = g.beat + 30
    }
    for (let i = 0; i < 2; i++)
      toggle('combo' + i, this.ends[i] > g.beat && !this.hush && g.phase === 'fight')
    if (g.lab) {
      // Focus and vitality refill automatically between drills.
      for (const p of g.players) {
        if (p.power === 100 && !el('p' + p.side).classList.contains('charged')) {
          scale('fuel' + p.side, 1)
          this.signature(p)
        }
        if (p.health === HP) {
          scale('hp' + p.side, 1)
          scale('delay' + p.side, 1)
          el('p' + p.side).classList.toggle('critical', false)
        }
      }
      if (this.lesson.count && g.beat - this.lesson.last > 81) {
        this.lesson.count = 0
        this.redraw(g)
      }
    }
    const { phase, elapsed } = g
    const entry = phase === 'intro' && g.limit > 120 && elapsed < 114
    const peak = g.sequence?.kind === 'ultimate'
    const shot = entry || peak
    toggle('director', shot)
    el('match').classList.toggle('opening', entry)
    el('match').classList.toggle('climax', peak)
    el('match').classList.toggle('over', phase === 'finish' || phase === 'result')
    // The bars have said what they had to. The rest of the picture is the winner's.
    el('match').classList.toggle(
      'crowned',
      g.matchOver && (phase === 'result' || (phase === 'finish' && elapsed >= 64)),
    )
    el('match').classList.toggle('closeup', peak && g.sequence!.stage < 0)
    if (shot) {
      const side = entry ? (elapsed < 56 ? 0 : 1) : g.sequence!.side
      const p = g.players[side]
      const meta = roster[p.id]
      const node = el('director')
      if (node.dataset.fighter !== p.id) {
        node.dataset.fighter = p.id
        node.style.setProperty('--focus', fighterFiles[p.id].color)
      }
      if (node.dataset.side !== String(side)) node.dataset.side = String(side)
      set('signatureName', entry ? meta.name : meta.ultimate)
      set('signatureType', entry ? meta.school + ' / ' + meta.title : meta.name + ' / Ultimate')
    }
    if (this.holding) this.shout('Ready')
    else if (phase === 'intro' && !entry) {
      this.shout(
        elapsed <= g.limit - 11 ? 'Round ' + g.round : '',
        'round',
        g.round === 1 ? this.arenaName : g.round === 3 ? 'Final round' : '',
      )
    } else if (phase === 'fight' && elapsed < 34 && !g.lab) this.shout('Fight', 'fight')
    else if (phase === 'finish' && this.film.spelled && elapsed < (g.matchOver ? 63 : 74)) {
      // It's been said, behind them and taller than they are. What's left is how.
      const clean = g.result !== null && g.players[g.result].health === HP
      el('callout').dataset.over = g.result === 1 ? '0' : '1'
      // She goes down first. Nothing is stamped across a body in the air.
      const down = !this.film.burst && elapsed >= SLAM.fall + 4
      this.shout(
        down ? (clean ? 'Flawless' : this.finisher) : '',
        'finisher',
        clean && this.finisher ? this.finisher + ' K.O.' : 'K.O.',
      )
    } else if (phase === 'finish' && elapsed >= 5 && elapsed < 62)
      this.shout(
        g.result === null ? 'Draw' : g.finishKO ? 'K.O.' : 'Time',
        'ko',
        g.finishKO && g.result !== null
          ? g.players[g.result].health === HP
            ? 'Flawless'
            : this.finisher
          : '',
      )
    else if (phase === 'finish' && !g.matchOver && elapsed >= 77 && elapsed < 120)
      this.shout(g.title, 'win')
    else this.shout('')
    toggle('notify', this.noteUntil > g.beat && g.phase === 'fight' && !this.call && !shot && !this.hush)
    if (!g.lab)
      el('hints').style.opacity =
        phase === 'finish'
          ? '0'
          : !this.primer || (elapsed > 340 && phase === 'fight')
            ? g.options.mode === 'duel'
              ? '0.76'
              : '0'
            : ''
  }
  /** Once the picture has been drawn. While a knockout hangs in the air it has the screen to itself. */
  settle() {
    el('match').classList.toggle('burst', this.film.burst)
  }
}
