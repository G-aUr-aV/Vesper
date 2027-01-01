import { between, direct, Orbit, tempo } from '../orbit'
import type { Shot } from '../orbit'
import { Camera, canFilm, Sheet } from '../film'
import type { Plate } from '../film'
import { Playback } from '../replay'
import type { Mark, Take, Tape } from '../replay'
import type { Stage } from '../render/stage'
import type { AudioDesk } from '../sound'
import { STEP } from '../sim/fight'
import type { Cue } from '../sim/fight'
import { roster } from '../sim/moves'
import { fighterFiles } from './fighters'
import { icon, square } from './art'
import { el } from './screen'
import type { HUD } from './hud'

/** Something to take home. */
export type Print = { kind: 'picture' | 'film'; url: string; file: File }
export type Projector = {
  stage: Stage
  sound: AudioDesk
  hud: HUD
  touch: boolean
  wipe(): void
  alert(message: string): void
  develop(print: Print): void
}

const speeds = [1, 0.5, 0.25, 0.125] as const
const speedNames = ['1×', '½', '¼', '⅛']
// How long a name stays up, and how long the controls do.
const plateFor = 96
const quiet = 3.2
const clock = (ticks: number) => {
  const s = Math.floor(ticks / 60)
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0')
}
const { min, max, round, hypot, abs } = Math
const clamp = (n: number, a: number, b: number) => min(b, max(a, n))

export const cinemaMarkup = `<section id="cinema" aria-label="Replay" hidden>
    <div id="lens"></div>
    <div id="slate" hidden><b></b><span></span></div>
    <button id="rolling" data-do="film" aria-label="Stop filming" hidden><i></i><span></span></button>
    <div class="leave">${square('back', 'Close replay', 'close')}</div>
    <div id="deck">
      <div id="strip" role="slider" tabindex="0" aria-label="Position in the match" aria-valuemin="0">
        <div id="story"></div><i class="rest"></i><i class="head"></i>
      </div>
      <div class="jog">
        ${square('mark-back', 'Previous moment', 'behind')}${square('frame-back', 'One frame back', 'frameBack')}
        <button id="roll" class="sq" data-do="roll"></button>
        ${square('frame-on', 'One frame on', 'frameOn')}${square('mark-on', 'Next moment', 'ahead')}
      </div>
      <output id="counter"><b></b><span></span></output>
      <div class="speeds" role="group" aria-label="Speed">${speeds
        .map((_, i) => `<button data-do="speed-${i}">${speedNames[i]}</button>`)
        .join('')}</div>
      <div class="tools">
        <button data-do="reel">${icon('reel')}<span>Highlights</span></button>
        <button data-do="reframe" disabled>${icon('orbit')}<span>Reset camera</span></button>
        <button data-do="snap">${icon('camera')}<span>Picture</span></button>
        <button data-do="film">${icon('film')}<span>Film</span></button>
      </div>
    </div>
  </section>`

// The whole fight on a strip: her health above the line, and the other's below.
function story(p: Playback) {
  const { length, pulse, tape } = p
  const at = (n: number) => ((1000 * n) / length).toFixed(1)
  const shape = (i: 0 | 1) => {
    const side = i ? 1 : -1
    let d = 'M0 50'
    pulse.forEach((v, n) => (d += `L${at(n * Playback.beat)} ${(50 + side * (2 + 45 * v[i])).toFixed(1)}`))
    return d + 'L1000 50Z'
  }
  const ids = [tape.options.hero, tape.options.rival] as const
  const mirror = ids[0] === ids[1]
  const color = (i: number) => (i && mirror ? '#d8cfe6' : fighterFiles[ids[i]].color)
  const marks = p.marks
    .filter((m) => m.beat !== 'round')
    .map(
      (m) =>
        `<i data-beat="${m.beat}" style="left: ${(+at(m.at) / 10).toFixed(2)}%; --team: ${color(m.side)}"></i>`,
    )
    .join('')
  const rounds = p.marks
    .filter((m) => m.beat === 'round' && m.at > 60)
    .map((m) => `<rect x="${at(m.at - 30)}" width="5" y="0" height="100" fill="#0b0a19"/>`)
    .join('')
  return `<svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path d="${shape(0)}" fill="${color(0)}"/><path d="${shape(1)}" fill="${color(1)}"/>${rounds}</svg>${marks}`
}

/** A match, played again, by somebody who can stop it and walk around in it. */
export class Cinema {
  readonly playback: Playback
  playing = true
  speed = 1
  /** The highlights, while they're showing, and which one. */
  reel: { takes: Take[]; n: number } | null = null
  /** The player's own camera, once they've touched it. */
  orbit: Orbit | null = null
  camera: Camera | null = null
  private host: Projector
  private untap?: () => void
  private box = el('cinema')
  private acc = 0
  private want: { at: number; warm: number } | null = null
  private mid = { x: 0, z: 0 }
  private span = 1.4
  private rise = 0
  private real = 0
  private going: { from: Shot; t: number } | null = null
  private last: Shot | null = null
  private fresh = true
  private close = false
  /** Seconds since anyone touched anything. */
  private still = 0
  private hands = new Map<number, { x: number; y: number }>()
  private moved = 0
  private scrubbing: { id: number; resume: boolean } | null = null
  private keys = new Set<string>()
  private off = new AbortController()
  private shown = ''
  constructor(host: Projector, tape: Tape) {
    this.host = host
    this.playback = new Playback(tape)
  }
  get tape() {
    return this.playback.tape
  }
  get game() {
    return this.playback.fight
  }
  open() {
    const { box, host, playback } = this
    box.hidden = false
    box.className = ''
    el('story').innerHTML = story(playback)
    el('strip').setAttribute('aria-valuemax', String(playback.length))
    for (const b of box.querySelectorAll<HTMLButtonElement>('[data-do="film"]')) b.hidden = !canFilm()
    el('rolling').hidden = true
    host.stage.rig = (shot, snap) => this.frame(shot, snap)
    // Until somebody takes the camera, this is the match as it was broadcast.
    host.hud.start(this.game, false, false)
    this.listen()
    this.label()
  }
  shut() {
    const { stage, sound } = this.host
    this.off.abort()
    stage.rig = null
    stage.lastGame = null
    stage.setDetail(false)
    sound.pace = 1
    void this.camera?.stop()
    this.camera = null
    this.untap?.()
    this.box.hidden = true
    el('match').classList.remove('bare')
  }

  // Where to stand. Nothing, for the shot the game itself would take.
  private frame(shot: Readonly<Shot>, snap: boolean): Shot | null {
    const { stage } = this.host
    const [a, b] = stage.pair.map((actor) => actor.figure.position)
    const cut = snap || this.fresh
    const k = cut ? 1 : 1 - Math.exp(-this.real * 9)
    const ease = (from: number, to: number) => from + (to - from) * k
    this.mid.x = ease(this.mid.x, (a.x + b.x) / 2)
    this.mid.z = ease(this.mid.z, (a.z + b.z) / 2)
    this.span = ease(this.span, hypot(a.x - b.x, a.z - b.z))
    this.rise = ease(this.rise, max(...this.game.players.map((p) => p.height)))
    this.fresh = false
    let held: Shot | null = null
    if (this.orbit) {
      this.orbit.settle(this.real)
      held = this.orbit.shot(this.mid)
    } else if (this.reel) {
      const { takes, n } = this.reel
      held = direct(
        takes[n],
        n,
        this.playback.at,
        { ...this.mid, span: this.span, bearing: shot.bearing, rise: this.rise },
        stage.aspect,
      )
    } else if (this.going) {
      const { from } = this.going
      const t = (this.going.t += this.real / 0.55)
      if (t >= 1) this.going = null
      else held = between(from, shot, t * t * (3 - 2 * t))
    }
    // A lens this near sees every corner of a cheaper figure.
    const close = (held ?? shot).height < 1.8
    if (close !== this.close) stage.setDetail((this.close = close))
    this.last = { ...(held ?? shot) }
    return held
  }
  private take() {
    if (this.orbit || !this.last) return
    this.orbit = new Orbit(this.last, this.mid)
    this.going = null
    this.label()
  }
  private reframe() {
    if (this.orbit && this.last) this.going = { from: this.last, t: 0 }
    this.orbit = null
    this.label()
  }

  // Go to another moment, and arrive with everybody's hair already moving.
  private jump(at: number, warm: number) {
    const { playback } = this,
      { stage, hud, sound } = this.host
    const to = clamp(round(at), 0, playback.length)
    playback.seek(max(0, to - warm))
    stage.lastGame = null
    while (playback.at < to && playback.step()) {
      const g = playback.fight
      stage.draw(g, 1, STEP / g.rate, g.cues.splice(0), false)
    }
    playback.fight.cues.length = 0
    this.acc = 0
    this.fresh = true
    sound.silence()
    sound.lastCry = -1000
    hud.rewind(this.game)
  }
  private go(at: number, warm = 34) {
    this.want = { at, warm }
  }
  private toggle(on = !this.playing) {
    if (on && this.playback.over) this.go(this.reel ? this.cue(0) : 0)
    this.playing = on
    this.label()
  }
  /** One way or the other through the moments. */
  private next(way: 1 | -1) {
    const here = this.want?.at ?? this.playback.at
    if (this.reel) {
      const n = this.reel.n + way
      if (n >= 0 && n < this.reel.takes.length) this.go(this.cue(n))
      else if (n < 0) this.go(this.cue(0))
      return
    }
    // Land a little before it, and leave room to press twice.
    const lead = (m: Mark) => (m.beat === 'round' ? 0 : 45)
    const stops = this.playback.marks.map((m) => max(0, m.at - lead(m)))
    const at =
      way > 0
        ? stops.find((s) => s > here + 2)
        : stops.filter((s) => s < here - (this.playing ? 40 : 2)).at(-1)
    this.go(at ?? (way > 0 ? this.playback.length : 0))
  }
  private cue(n: number) {
    this.reel!.n = n
    return this.reel!.takes[n].from
  }
  private roll() {
    if (this.reel) {
      this.reel = null
      this.label()
      return
    }
    const takes = this.playback.highlights()
    if (!takes.length) return
    this.reel = { takes, n: 0 }
    this.orbit = this.going = null
    this.go(this.cue(0))
    this.playing = true
    this.host.wipe()
    this.label()
  }
  // The reel has run to the end of a take, or the match has.
  private ended() {
    const { reel } = this
    if (reel && reel.n < reel.takes.length - 1) {
      this.go(this.cue(reel.n + 1))
      this.host.wipe()
      return
    }
    this.playing = false
    this.still = 0
    if (this.camera) void this.cutFilm()
    this.label()
  }

  /** Nobody is looking any more. */
  hide() {
    this.keys.clear()
    if (this.camera) void this.cutFilm()
  }

  /**
   * Everything between two pictures. Draws one if there's anything new in it,
   * and says whether it was a frame like any other.
   */
  run(dt: number, stale = false) {
    const { playback, host } = this,
      { stage, hud, sound } = host
    this.real = dt
    this.still += dt
    this.steer(dt)
    const jumped = !!this.want
    if (this.want) {
      const { at, warm } = this.want
      this.want = null
      this.jump(at, warm)
    }
    let g = this.game
    const take = this.reel?.takes[this.reel.n]
    const pace = this.speed * (take ? tempo(take, playback.at, g) : 1)
    sound.pace = pace
    const cues: Cue[] = []
    if (this.playing && !jumped) {
      this.acc += dt * pace * g.rate
      while (this.acc + 1e-9 >= STEP) {
        this.acc -= STEP
        if (!playback.step()) break
        g = this.game
        for (const c of g.cues.splice(0)) {
          cues.push(c)
          sound.play(c, g)
        }
      }
      if (playback.over) this.acc = 0
      hud.film = stage
      hud.update(g, cues)
    }
    // The winner goes on breathing after the last tick of the tape.
    const alive = this.playing || playback.over
    const busy = alive || jumped || stale || this.fresh || this.camera || this.going || this.orbit?.moving
    if (busy) stage.draw(g, this.playing ? this.acc / STEP : 1, alive ? dt * pace : 0, cues)
    if (this.camera && busy) {
      this.camera.frame(stage.canvas, dt, this.plate())
      const seconds = clock(this.camera.seconds * 60)
      const tag = el('rolling').lastElementChild!
      if (tag.textContent !== seconds) tag.textContent = seconds
    }
    this.show()
    if (this.playing && !this.want && (playback.over || (take && playback.at >= take.to))) this.ended()
    return this.playing && !jumped
  }
  // Fingers on keys, and the second stick of a controller.
  private steer(dt: number) {
    let x = 0,
      y = 0,
      z = 0
    const { keys } = this
    if (keys.has('KeyA')) x--
    if (keys.has('KeyD')) x++
    if (keys.has('KeyW')) y++
    if (keys.has('KeyS')) y--
    if (keys.has('KeyE')) z++
    if (keys.has('KeyQ')) z--
    const pad = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard')
    if (pad) {
      const dead = (n = 0) => (abs(n) < 0.16 ? 0 : n)
      x += dead(pad.axes[2])
      y -= dead(pad.axes[3])
      z += (pad.buttons[7]?.value ?? 0) - (pad.buttons[6]?.value ?? 0)
    }
    if (!x && !y && abs(z) < 0.05) return
    this.take()
    this.orbit?.swing(-x * dt * 0.34, y * dt * 0.9)
    this.orbit?.zoom(Math.exp(z * dt * 1.3))
    this.still = 0
  }

  /** What the last moment was called, and how much of its name is showing. */
  plate(): Plate | null {
    const { at, marks, tape } = this.playback
    const m = marks.filter((m) => m.beat !== 'round' && m.at < at && at < m.at + plateFor).at(-1)
    if (!m) return null
    const id = m.side ? tape.options.rival : tape.options.hero
    const t = at - m.at
    return {
      who: roster[id].name,
      word: m.name,
      color: fighterFiles[id].color,
      // A still has all of it or none.
      shown: this.playing ? clamp(min(t / 7, (plateFor - t) / 12), 0, 1) : 1,
    }
  }
  private show() {
    const { playback, box } = this
    const bare = !!this.orbit || !!this.reel
    const key = [round(playback.at / 2), bare, this.playing, this.still > quiet].join()
    if (key === this.shown) return
    this.shown = key
    el('match').classList.toggle('bare', bare)
    box.classList.toggle('idle', this.playing && this.still > quiet && !this.scrubbing)
    const strip = el('strip')
    strip.style.setProperty('--at', ((100 * playback.at) / playback.length).toFixed(2) + '%')
    strip.setAttribute('aria-valuenow', String(playback.at))
    const here = clock(playback.at),
      all = clock(playback.length)
    strip.setAttribute('aria-valuetext', here + ' of ' + all)
    const [now, total] = el('counter').children
    if (now.textContent !== here) now.textContent = here
    if (total.textContent !== all) total.textContent = all
    const plate = bare ? this.plate() : null
    const slate = el('slate')
    slate.hidden = !plate
    if (plate) {
      slate.style.setProperty('--team', plate.color)
      slate.style.setProperty('--shown', plate.shown.toFixed(2))
      if (slate.lastElementChild!.textContent !== plate.word)
        slate.lastElementChild!.textContent = plate.word
      if (slate.firstElementChild!.textContent !== plate.who)
        slate.firstElementChild!.textContent = plate.who
    }
  }
  // Everything that changes only when somebody presses something.
  label() {
    const { box, playing } = this
    const again = !playing && this.playback.over
    const roll = el('roll')
    roll.innerHTML = icon(playing ? 'pause' : again ? 'reload' : 'play')
    roll.title = playing ? 'Pause' : again ? 'Play again' : 'Play'
    roll.setAttribute('aria-label', roll.title)
    speeds.forEach((s, i) =>
      box.querySelector(`[data-do="speed-${i}"]`)!.setAttribute('aria-pressed', String(s === this.speed)),
    )
    const tool = (id: string) => box.querySelector<HTMLButtonElement>(`.tools [data-do="${id}"]`)!
    tool('reel').setAttribute('aria-pressed', String(!!this.reel))
    tool('reframe').disabled = !this.orbit
    const film = tool('film')
    film.setAttribute('aria-pressed', String(!!this.camera))
    film.lastElementChild!.textContent = this.camera ? 'Stop' : this.reel ? 'Film highlights' : 'Film'
    el('rolling').hidden = !this.camera
    this.host.sound.set(playing || this.playback.over ? 'match' : 'pause')
    this.shown = ''
  }

  // A picture is taken again, larger, from exactly here.
  async snap() {
    const { stage, touch } = this.host
    this.playing = false
    this.label()
    const plate = this.orbit || this.reel ? this.plate() : null
    let sheet: Sheet | undefined
    const print = (source: HTMLCanvasElement) => {
      sheet = new Sheet(source.width, source.height)
      sheet.print(source, plate)
    }
    try {
      stage.poster(touch ? 2560 : 3840, print)
    } catch {
      // No room for one that size. What's on screen will do.
      stage.draw(this.game, 1, 0)
      print(stage.canvas)
    }
    this.host.sound.sample('chime', 0.2, 2.2)
    this.host.sound.sample('step', 0.5, 2.1)
    if (!stage.reduced) el('lens').animate([{ background: '#fff' }, { background: '#fff0' }], 340)
    const blob = await sheet!.save()
    this.develop('picture', blob)
  }
  private develop(kind: Print['kind'], blob: Blob) {
    if (this.off.signal.aborted) return
    const { hero, rival } = this.tape.options
    const ending = { 'image/jpeg': 'jpg', 'video/mp4': 'mp4' }[blob.type] ?? 'webm'
    const name = `Vesper ${roster[hero].name} vs ${roster[rival].name} ${clock(this.playback.at).replace(':', '.')}.${ending}`
    const file = new File([blob], name, { type: blob.type })
    this.host.develop({ kind, url: URL.createObjectURL(file), file })
  }
  private shoot() {
    if (this.camera) {
      void this.cutFilm()
      return
    }
    const { stage, sound, touch } = this.host
    const tap = sound.tap()
    this.untap = tap?.[1]
    try {
      this.camera = new Camera(stage.canvas, touch, tap?.[0])
    } catch {
      this.untap?.()
      this.host.alert('This browser could not start a recording')
      return
    }
    // The highlights are filmed whole. Anything else, from here.
    if (this.reel) {
      this.go(this.cue(0))
      this.playing = true
    } else this.toggle(true)
    this.still = quiet - 0.6
    this.label()
  }
  private async cutFilm() {
    const { camera } = this
    this.camera = null
    this.playing = false
    this.label()
    const blob = await camera!.stop()
    this.untap?.()
    if (blob.size) this.develop('film', blob)
    else this.host.alert('The recording came out empty. Try again')
  }

  /** A button. False when it isn't one of these. */
  press(id: string) {
    this.still = 0
    if (id.startsWith('speed-')) {
      this.speed = speeds[+id.slice(6)] ?? 1
      this.label()
    } else
      switch (id) {
        case 'roll':
          this.toggle()
          break
        case 'mark-on':
          this.next(1)
          break
        case 'mark-back':
          this.next(-1)
          break
        case 'frame-on':
        case 'frame-back':
          this.playing = false
          this.label()
          this.go(this.playback.at + (id === 'frame-on' ? 1 : -1))
          break
        case 'reel':
          this.roll()
          break
        case 'reframe':
          this.reframe()
          break
        case 'snap':
          void this.snap()
          break
        case 'film':
          this.shoot()
          break
        default:
          return false
      }
    return true
  }
  /** A direction or a button on a controller. */
  nav(action: string) {
    if (action === 'ok') this.press('roll')
    if (action === 'left') this.press('mark-back')
    if (action === 'right') this.press('mark-on')
    if (action === 'up' || action === 'down') {
      const i = speeds.indexOf(this.speed as 1)
      this.press('speed-' + clamp(i + (action === 'up' ? -1 : 1), 0, speeds.length - 1))
    }
  }
  key(code: string, again: boolean) {
    const jumps: Record<string, number> = { ArrowLeft: -60, ArrowRight: 60, Comma: -1, Period: 1 }
    if (code in jumps) {
      this.still = 0
      const frame = abs(jumps[code]) === 1
      if (frame && this.playing) this.toggle(false)
      this.go((this.want?.at ?? this.playback.at) + jumps[code], frame ? 34 : 20)
      return true
    }
    if (/^Key[WASDQE]$/.test(code)) {
      this.keys.add(code)
      return true
    }
    if (again) return code === 'Space'
    const steps: Record<string, string> = {
      KeyH: 'reel',
      KeyP: 'roll',
      KeyR: 'reframe',
      KeyC: 'snap',
      KeyV: 'film',
      ArrowUp: 'mark-on',
      ArrowDown: 'mark-back',
      Digit1: 'speed-0',
      Digit2: 'speed-1',
      Digit3: 'speed-2',
      Digit4: 'speed-3',
    }
    if (code === 'Space' || code === 'Enter') {
      if (document.activeElement instanceof HTMLButtonElement) return false
      this.press('roll')
      return true
    }
    if (!steps[code] || (code === 'KeyV' && !canFilm())) return false
    this.press(steps[code])
    return true
  }

  private listen() {
    const { signal } = this.off
    const lens = el('lens'),
      strip = el('strip')
    const on = <K extends keyof HTMLElementEventMap>(
      node: HTMLElement,
      name: K,
      act: (e: HTMLElementEventMap[K]) => void,
      passive = true,
    ) => node.addEventListener(name, act, { signal, passive })
    document.addEventListener('keyup', (e) => this.keys.delete(e.code), { signal })
    window.addEventListener('blur', () => this.keys.clear(), { signal })
    on(this.box, 'pointermove', (e) => {
      if (e.pointerType === 'mouse') this.still = 0
    })
    // A button that has been clicked shouldn't go on answering the space bar.
    on(this.box, 'click', (e) => e.detail && (document.activeElement as HTMLElement | null)?.blur())

    on(lens, 'pointerdown', (e) => {
      lens.setPointerCapture(e.pointerId)
      if (!this.hands.size) this.moved = 0
      this.hands.set(e.pointerId, { x: e.clientX, y: e.clientY })
      // Two fingers were never going to be a tap.
      if (this.hands.size > 1) this.moved = 99
    })
    on(lens, 'pointermove', (e) => {
      const hand = this.hands.get(e.pointerId)
      if (!hand) return
      const dx = e.clientX - hand.x,
        dy = e.clientY - hand.y
      const other = [...this.hands].find(([id]) => id !== e.pointerId)?.[1]
      // A finger is never quite still. Wait until it means it.
      if (this.moved < 7 && (this.moved += hypot(dx, dy)) < 7) {
        Object.assign(hand, { x: e.clientX, y: e.clientY })
        return
      }
      this.take()
      const { orbit } = this,
        { width, height } = this.host.stage
      if (other) {
        const was = hypot(hand.x - other.x, hand.y - other.y),
          now = hypot(e.clientX - other.x, e.clientY - other.y)
        if (was > 8 && now > 8) orbit?.zoom(now / was)
        orbit?.slide(dx / 2 / height, -dy / 2 / height)
      } else if (e.shiftKey || e.buttons & 6) orbit?.slide(dx / height, -dy / height)
      else orbit?.swing(dx / max(width, height), (1.3 * dy) / height)
      Object.assign(hand, { x: e.clientX, y: e.clientY })
    })
    const lift = (e: PointerEvent) => {
      if (!this.hands.delete(e.pointerId) || this.hands.size || this.moved >= 7 || e.type !== 'pointerup')
        return
      if (e.pointerType === 'mouse') {
        if (!e.button) this.press('roll')
      } else if (!this.playing) this.press('roll')
      else this.still = this.still > quiet ? 0 : quiet + 1
    }
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) on(lens, name, lift)
    on(
      lens,
      'wheel',
      (e) => {
        e.preventDefault()
        this.take()
        this.orbit?.zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 24 : 1), -120, 120) * 0.0022))
        this.still = 0
      },
      false,
    )

    const scrub = (e: PointerEvent) => {
      const box = strip.getBoundingClientRect()
      const at = clamp((e.clientX - box.left) / max(1, box.width), 0, 1) * this.playback.length
      this.still = 0
      this.go(at, 14)
    }
    on(strip, 'pointerdown', (e) => {
      if (this.scrubbing) return
      strip.setPointerCapture(e.pointerId)
      this.scrubbing = { id: e.pointerId, resume: this.playing }
      if (this.reel) this.reel = null
      this.playing = false
      this.label()
      scrub(e)
    })
    on(strip, 'pointermove', (e) => {
      if (this.scrubbing?.id === e.pointerId) scrub(e)
    })
    const drop = (e: PointerEvent) => {
      if (this.scrubbing?.id !== e.pointerId) return
      const { resume } = this.scrubbing
      this.scrubbing = null
      if (resume && !this.playback.over) this.toggle(true)
      else this.label()
    }
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) on(strip, name, drop)
  }
}
