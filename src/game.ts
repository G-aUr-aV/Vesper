import { Link } from './net/client'
import { codePattern } from './net/protocol'
import type { LobbyData } from './net/protocol'
import { onlineFight, type Rollback } from './net/rollback'
import { onlineScreen, onlineEnd } from './ui/online'
import { isIdentity, roster, counterpart, star } from './sim/moves'
import type { Identity } from './sim/moves'
import { cycleFighter } from './ui/fighters'
import { idle } from './sim/fight'
import { arenas, crown, venues } from './arenas'
import type { Arena } from './arenas'
import { Progress, begin, bout, crowned, opposingLook, coatReady, charmReady, dyeReady } from './progress'
import type { Look, Run } from './progress'
import {
  arenaScreen,
  cardScreen,
  circuitScreen,
  recordsScreen,
  wardrobeScreen,
  summaryScreen,
  rewards,
  place,
} from './ui/circuit'
import { Controls } from './controls'
import { AudioDesk } from './sound'
import { Rumble } from './rumble'
import { Fight, HP, STEP } from './sim/fight'
import type { Cue, Mode, Options, Side } from './sim/fight'
import type { Stage } from './render/stage'
import { dojo, presses } from './ui/dojo'
import { graduation, spell } from './ui/school'
import { Practice, command, duration, signalFrame } from './training'
import { levels } from './sim/levels'
import { Coach, Course, skills } from './lesson'
import type { Skill } from './lesson'
import { FrameRun } from './render/frames'
import type { RunStats } from './render/frames'
import { qualities } from './render/quality'
import { tape, billing } from './sim/exhibition'
import { HUD } from './ui/hud'
import { Recorder, Shelf, onlineTape } from './replay'
import type { Billing, Tape } from './replay'
import { Cinema } from './ui/cinema'
import type { Print } from './ui/cinema'
import { printScreen, replaysScreen } from './ui/replays'
import { Captions } from './ui/captions'
import { Drama } from './drama'
import { before, after, nearness } from './story'
import { icon, item } from './ui/art'
import {
  el,
  showHero,
  billCard,
  rivalScreen,
  bots,
  loadSettings,
  saveSettings,
  pauseScreen,
  settingScreen,
  reportScreen,
  guideScreen,
  resultScreen,
  stamp,
  profileScreen,
  panel,
} from './ui/screen'
import type { controlLabels, Settings } from './ui/screen'

type Dialog =
  | 'leave'
  | 'netResult'
  | 'dojo'
  | 'circuit'
  | 'wardrobe'
  | 'arenas'
  | 'records'
  | 'bout'
  | 'online'
  | 'profile'
  | 'pause'
  | 'settings'
  | 'guide'
  | 'result'
  | 'graduate'
  | 'prepare'
  | 'rivals'
  | 'report'
  | 'replays'
  | 'picture'
  | 'film'
type MenuDevice = keyof typeof controlLabels
const cycle = <T>(list: readonly T[], current: T, d = 1) =>
  list[(list.indexOf(current) + list.length + d) % list.length]
const isKey = (event: KeyboardEvent) => !event.metaKey && !event.ctrlKey && !event.altKey
const front = () => el('front')
const overlay = () => el('overlay')
const btn = (id: string, parent: HTMLElement = el('stage')) =>
  parent.querySelector<HTMLButtonElement>(`[data-do="${id}"]`)

export class Game {
  stage: Stage
  sound = new AudioDesk()
  rumble = new Rumble()
  hud = new HUD()
  connection?: Link
  netResult?: { room: LobbyData | null; error: string }
  progress = new Progress()
  training = new Practice()
  /** The guided first lesson, while one is running. */
  course: Course | null = null
  coach = new Coach()
  dressing?: Look
  // Nothing when it was opened from the title.
  wardrobeFrom: Dialog | null = 'circuit'
  snackTimer = 0
  loading = false
  private picking?: { hero: Identity; rival: Identity }
  private afterPick = ''
  /** The last button tapped while the title's own arena was still coming back. */
  private early: string | null = null
  private rivalFromDuel = false
  config: Settings
  controls: Controls
  session: Fight | null = null
  /** The conversation on screen, and what was waiting for it. */
  play: Drama | null = null
  private captions = new Captions()
  /** The card before a match, and the match it's holding back. */
  private bill: { time: number; then: () => void } | null = null
  /** Whether there's any ceremony at all: the door, and a card before a match.
   * A rehearsal goes straight in. */
  pomp = true
  private onward: (() => void) | null = null
  /** The stop whose scene has been played. Trying again goes straight in. */
  private told: { run: Run; stage: number } | null = null
  /** Matches that can be watched again, and the one being watched. */
  shelf = new Shelf()
  cinema: Cinema | null = null
  private recorder: Recorder | null = null
  /** The match that just ended, and the page that went up after it. */
  private latest: { game: Fight; tape: Tape | null; page: string } | null = null
  private filed: Rollback | null = null
  private print: Print | null = null
  private worn!: [Look, Look]
  scene: Dialog | null = null
  device: MenuDevice = 'keyboard'
  touch = false
  sawTouch = false
  rewind = 0
  last = 0
  fps = 0
  samples = 0
  frames = 0
  dtAccum = 0
  needsPaint = true
  needsSize = false
  manual = false
  disabled = false
  exhibition: ReturnType<typeof tape> | null = null
  testRun: FrameRun | null = null
  /** Seconds until a paused match goes on. */
  ready = 0
  report: RunStats | null = null
  reelFrame = 0
  constructor(stage: Stage, config = loadSettings()) {
    this.config = config
    this.stage = stage
    this.controls = new Controls((action) => this.navigate(action))
    stage.voice = (side) => ((this.session || this.cinema) && !this.scene ? this.sound.loudness(side) : 0)
    this.listen()
    this.configure()
    this.home()
  }
  alert(message: string) {
    const bar = el('snack')
    bar.textContent = message
    bar.hidden = false
    clearTimeout(this.snackTimer)
    this.snackTimer = window.setTimeout(() => (bar.hidden = true), 3200)
  }
  async map(id: Arena, remember = false) {
    if (this.loading) return false
    this.loading = true
    el('stage').setAttribute('aria-busy', 'true')
    try {
      await this.stage.env.choose(id)
      if (remember) {
        this.config.arena = id
        saveSettings(this.config)
      }
      this.hud.arenaName = el('mapName').textContent = arenas[id].name
      this.needsPaint = true
      return true
    } catch {
      this.alert('Arena could not load. Try again or choose another.')
      return false
    } finally {
      this.loading = false
      el('stage').removeAttribute('aria-busy')
    }
  }
  outfit(looks?: [Look, Look]) {
    const [a, b] = this.stage.pair
    this.sound.cast(a.id, b.id)
    const worn = this.progress.career.look
    const first = looks?.[0] ?? worn[a.id]
    const second = looks?.[1] ?? worn[b.id]
    this.wear(first, opposingLook(a.id, b.id, first, second))
  }
  private wear(...looks: [Look, Look]) {
    this.worn = looks
    this.stage.pair.forEach((actor, i) => actor.outfit(looks[i]))
  }
  private async select(hero: Identity, rival: Identity) {
    const choice = { hero, rival }
    this.picking = choice
    this.afterPick = ''
    showHero(hero, rival)
    if (!this.stage.ready(hero, rival)) {
      el('stage').setAttribute('aria-busy', 'true')
      try {
        await this.stage.prepare(hero, rival)
      } catch {
        if (this.picking === choice) {
          this.picking = undefined
          showHero(this.config.hero, this.config.rival)
          el('stage').removeAttribute('aria-busy')
          this.alert('Fighter could not load. Check the connection and try again.')
        }
        return
      }
    }
    // Fast portrait taps may complete out of order on a cold network.
    if (this.picking !== choice) return
    this.picking = undefined
    el('stage').removeAttribute('aria-busy')
    if (hero !== this.config.hero) this.sound.sample('swerve', 0.263, 1.21)
    Object.assign(this.config, choice)
    saveSettings(this.config)
    this.configure()
    this.outfit()
    if (this.scene === 'rivals') {
      if (this.rivalFromDuel) this.dialog('prepare')
      else this.dismiss()
    } else if (this.scene === 'profile') this.dialog('profile', true)
    const next = this.afterPick
    this.afterPick = ''
    if (next) this.action(next)
  }
  private async loadPair(hero: Identity, rival: Identity) {
    this.loading = true
    el('stage').setAttribute('aria-busy', 'true')
    try {
      await this.stage.prepare(hero, rival)
      return true
    } catch {
      this.alert('Fighter could not load. Check the connection and try again.')
      return false
    } finally {
      this.loading = false
      el('stage').removeAttribute('aria-busy')
    }
  }
  async nextFight() {
    const run = this.progress.run!
    const card = bout(run)
    if (!(await this.loadPair(run.hero, card.options.rival)) || this.progress.run !== run) return
    if (!(await this.map(card.arena)) || this.progress.run !== run) return
    const { hero, rival } = { hero: run.hero, rival: card.options.rival }
    if (run.track === 'survival' || (this.told?.run === run && this.told.stage === run.stage))
      return this.start('versus')
    this.told = { run, stage: run.stage }
    this.stage.arrange(hero, rival)
    this.dress(run)
    this.tell(new Drama(hero, rival, before(hero, rival, card.arena)), () =>
      this.start('versus', false, false, '', true),
    )
  }
  // They have something to say to each other. Everything else waits for them.
  private tell(play: Drama, then: () => void) {
    this.dismiss()
    this.controls.live = false
    this.play = this.stage.play = play
    this.onward = then
    front().hidden = true
    el('match').hidden = true
    el('stage').dataset.state = 'story'
    this.sound.set('menu')
    this.captions.open()
    this.captions.update(play)
    this.wipe()
  }
  private curtain() {
    const then = this.onward
    this.play = this.stage.play = this.onward = null
    this.captions.close()
    this.needsPaint = true
    then?.()
  }
  /** The first thing anybody sees. Nothing may make a sound in a browser until it
   * has been touched, so the evening waits for one press. */
  greet() {
    if (!this.pomp) return
    front().hidden = true
    el('stage').dataset.state = 'gate'
    el('gate').hidden = false
    this.stage.doorstep = -1
    this.needsPaint = true
  }
  private enter() {
    if (this.stage.doorstep === null || this.stage.doorstep >= 0) return
    this.sound.open()
    this.stage.doorstep = 0
    el('gate').hidden = true
    if (!this.config.motion) this.admit()
  }
  private admit() {
    this.stage.doorstep = null
    this.stage.reset()
    this.stage.mood = 0
    this.wipe()
    front().hidden = false
    el('stage').dataset.state = 'menu'
    this.needsPaint = true
  }
  // Who is about to fight whom. Everybody has seen it once by the third second,
  // and any button at all is enough to say so.
  private announce(pair: [Identity, Identity], line: string, then: () => void) {
    this.dismiss()
    this.controls.live = false
    front().hidden = true
    el('match').hidden = true
    el('stage').dataset.state = 'bill'
    this.stage.arrange(...pair)
    if (this.progress.run) this.dress(this.progress.run)
    else this.outfit()
    billCard(pair, line)
    el('bill').hidden = false
    el('narrator').textContent = pair.map((id) => roster[id].name).join(' versus ') + '. ' + line
    this.bill = { time: 0, then }
    this.stage.card = 0
    this.sound.versus()
  }
  private raise() {
    const { bill } = this
    // The press that asked for the match mustn't also skip its card.
    if (!bill || bill.time < 0.3) return
    this.lower()
    bill.then()
  }
  private lower() {
    this.bill = this.stage.card = null
    el('bill').hidden = true
    this.needsPaint = true
  }
  // The answer to a tap, a key or a button while somebody is talking.
  private reply(skip: boolean) {
    if (!this.play) return
    if (!skip) this.play.press()
    if (skip || this.play.over) this.curtain()
    else this.captions.update(this.play)
  }
  // A match of the circuit has been decided. A winner gets the last word.
  private settle(g: Fight) {
    const { run } = this.progress
    const billing: Billing = run
      ? { kind: run.track, stage: run.stage }
      : { kind: g.options.mode === 'duel' ? 'duel' : 'versus' }
    const tape =
      this.recorder?.finish(g, {
        arena: this.stage.env.current,
        looks: this.worn,
        billing,
        near: this.stage.watched,
      }) ?? null
    if (tape) this.shelf.add(tape)
    this.latest = { game: g, tape, page: '' }
    const ends = () => {
      el('match').hidden = false
      this.dialog('result')
    }
    if (run?.track !== 'arcade' || g.result !== 0) return ends()
    const rival = g.players[1].id
    this.tell(new Drama(run.hero, rival, after(run.hero, rival), 1), () => {
      this.wipe()
      ends()
    })
  }
  // Rivals on the circuit dress for the occasion.
  private dress(run: Run) {
    this.outfit()
    this.wear(this.worn[0], { coat: run.stage % 2 === 1, charm: run.stage % 3 === 2, dye: 0 })
  }
  /** Put a match back on. From the end of it, or off the shelf. */
  private async watch(tape: Tape) {
    const from = this.scene
    const cinema = new Cinema(
      {
        stage: this.stage,
        sound: this.sound,
        hud: this.hud,
        touch: this.touch,
        wipe: () => this.wipe(),
        alert: (message) => this.alert(message),
        develop: (print) => {
          if (this.print) URL.revokeObjectURL(this.print.url)
          this.print = print
          this.dialog(print.kind)
        },
      },
      tape,
    )
    if (!cinema.playback.true) {
      this.shelf.remove(tape)
      this.alert('This fight was saved by an older Vesper and no longer plays back')
      if (from === 'replays') this.dialog(from, true)
      return
    }
    const { hero, rival } = tape.options
    if (!(await this.loadPair(hero, rival)) || this.scene !== from) return
    if (!(await this.map(tape.arena)) || this.scene !== from) {
      if (!this.session && !this.scene) void this.map(this.config.arena)
      return
    }
    this.cinema = cinema
    front().hidden = true
    el('match').hidden = false
    el('match').classList.remove('watching', 'online')
    for (const id of ['sessionInfo', 'stopWatch', 'testGauge', 'snack']) el(id).hidden = true
    el('stage').dataset.state = 'replay'
    this.applyInput()
    this.stage.arrange(hero, rival)
    this.stage.watched = tape.near
    this.sound.cast(hero, rival)
    this.wear(...tape.looks)
    this.hud.seat = this.sound.localSide = tape.seat
    this.hud.remote = tape.billing.kind === 'online'
    cinema.open()
    if (tape.billing.kind === 'online')
      for (const side of [0, 1]) el('side' + side).textContent = tape.seat === side ? 'You' : 'Rival'
    this.wipe()
    this.dismiss()
  }
  // Back to wherever it was put on from.
  private unwatch() {
    const { cinema, session } = this
    this.cinema = null
    cinema!.shut()
    this.hud.seat = this.sound.localSide = 0
    this.hud.remote = false
    this.wipe()
    if (!session) {
      this.home()
      this.dialog('replays')
      return
    }
    this.applyInput()
    this.sound.set('match')
    this.hud.start(session, this.touch, this.controls.padActivity)
    this.dialog('result')
  }
  home() {
    this.scene = null
    this.cinema?.shut()
    this.cinema = null
    this.onward = null
    if (this.play) this.curtain()
    if (this.bill) this.lower()
    this.connection?.stop()
    this.connection = undefined
    this.hud.seat = this.sound.localSide = 0
    this.hud.remote = false
    this.sound.network = false
    el('match').classList.remove('watching', 'online')
    this.progress.run = null
    this.dressing = undefined
    this.stage.inspect(false)
    this.early = ''
    void this.map(this.config.arena).then(() => {
      const next = this.early
      this.early = null
      if (next) this.action(next)
    })
    this.session = null
    this.course = null
    this.exhibition = null
    this.testRun = null
    el('testGauge').hidden = true
    this.controls.live = false
    this.controls.clear()
    this.stage.arrange(this.config.hero, this.config.rival)
    this.outfit()
    front().hidden = false
    el('match').hidden = true
    overlay().hidden = true
    front().inert = false
    el('stage').dataset.state = 'menu'
    this.sound.set('menu')
    this.dtAccum = 0
    this.needsPaint = true
    btn('versus')?.focus({ preventScroll: true })
    // A pointer visit should not force a keyboard focus outline.
    if (document.activeElement === btn('versus')) btn('versus')?.blur()
  }
  wipe() {
    if (!this.config.motion) return
    const w = el('wipe')
    this.sound.sweep()
    w.hidden = false
    for (const anim of w.getAnimations({ subtree: true })) {
      anim.cancel()
      anim.play()
    }
    window.clearTimeout(this.rewind)
    this.rewind = window.setTimeout(() => (w.hidden = true), 560)
  }
  configure() {
    const s = this.config
    this.stage.reduced = !s.motion
    el('stage').dataset.motion = s.motion ? 'on' : 'off'
    el('mapName').textContent = arenas[s.arena].name
    if (!this.session && (s.hero !== this.stage.hero || s.rival !== this.stage.pair[1].id))
      this.stage.arrange(s.hero, s.rival)
    if (this.stage.scaler.mode !== s.quality) this.stage.setQuality(s.quality)
    showHero(s.hero, s.rival)
    el('level').textContent = s.difficulty
    el('learn').classList.toggle('fresh', !this.progress.career.lesson)
    this.sound.enabled = s.audio
    this.sound.music = s.music
    this.sound.voices = s.voices
    this.rumble.on = s.haptics
    this.sound.cast(this.stage.pair[0].id, this.stage.pair[1].id)
    if (!s.voices || !s.audio) this.sound.silence()
    this.sound.volume()
    const audio = btn('audio', front())!
    audio.innerHTML = icon(s.audio ? 'sound' : 'mute')
    audio.title = s.audio ? 'Mute audio' : 'Enable audio'
    audio.setAttribute('aria-label', audio.title)
    el('metrics').hidden = !s.metrics
    this.applyInput()
    this.needsPaint = true
  }
  /** The sides that are played from this device. */
  seats(): Side[] {
    if (this.session?.options.mode === 'duel') return [0, 1]
    return [this.connection?.match?.side ?? 0]
  }
  applyInput() {
    const touch =
      this.config.input === 'on' ||
      (this.config.input === 'auto' && (this.sawTouch || matchMedia('(pointer: coarse)').matches))
    this.touch = touch
    el('stage').dataset.touch = touch ? 'on' : 'off'
    // Nobody is holding anything while they watch.
    this.stage.touch = this.hud.touch = touch && !this.cinema
    this.hud.usingPad = this.controls.padActivity
    el('knock').textContent = touch
      ? 'Tap to start'
      : this.hud.usingPad
        ? 'Press any button'
        : 'Press any key'
    const shown = this.cinema?.game ?? this.session
    if (shown) this.hud.redraw(shown)
    this.needsPaint = true
  }
  start(
    mode: Mode,
    demo = false,
    test = false,
    guide: '' | 'lesson' | 'debut' = '',
    met = false,
    announced = false,
  ) {
    const run = this.progress.run
    const slot = run ? bout(run) : null
    const favorite = test ? 'kaia' : this.config.hero
    const hero = demo ? billing(favorite) : (slot?.options.hero ?? this.config.hero)
    const rival = demo ? counterpart(hero) : (slot?.options.rival ?? this.config.rival)
    if (!this.stage.ready(hero, rival)) {
      const source = this.scene
      void this.loadPair(hero, rival).then((ok) => {
        if (ok && source === this.scene && run === this.progress.run)
          this.start(mode, demo, test, guide, met)
      })
      return
    }
    const seen = run
      ? !met && this.told?.run === run && this.told.stage === run.stage
      : this.scene === 'result'
    const ceremony = this.pomp && this.config.motion && mode !== 'lab' && !demo && !guide && !seen
    if (ceremony && !announced) {
      const line = run ? place(run) + ' · ' : mode === 'duel' ? 'Local duel · ' : ''
      this.announce([hero, rival], line + arenas[this.stage.env.current].name, () =>
        this.start(mode, demo, test, guide, met, true),
      )
      return
    }
    // The offline lobby offers a local duel. Release its network state
    // before attaching local input, pause and results to the new match.
    if (this.connection) {
      this.connection.stop()
      this.connection = undefined
      this.sound.network = false
      this.hud.seat = this.sound.localSide = 0
      this.hud.remote = false
    }
    this.sound.unlock()
    this.controls.clear()
    this.controls.mode = mode
    const showcase = demo && !test
    this.exhibition = demo ? tape(showcase, favorite) : null
    this.testRun = test ? new FrameRun() : null
    el('testGauge').hidden = !test
    el('testGauge').textContent = 'Warming up'
    this.frames = this.samples = 0
    this.reelFrame = 0
    el('match').classList.remove('watching', 'online')
    this.progress.start()
    this.training.reset()
    this.course = guide === 'lesson' ? new Course(hero, rival) : null
    this.coach.start()
    el('stopWatch').hidden = true
    el('snack').hidden = true
    const options: Options & { rival: Identity } = slot
      ? // They have met already if they've just been talking.
        { ...slot.options, entrance: slot.options.entrance && this.config.motion && !met }
      : {
          hero,
          rival,
          mode,
          // The round after the lesson is a friendly one, whatever the title says.
          difficulty: guide === 'debut' ? 'rookie' : this.config.difficulty,
          bot: guide ? 'idle' : this.config.bot,
          rounds: showcase || guide === 'debut' ? 1 : 2,
          entrance: !test && this.config.motion,
        }
    this.recorder = demo || mode === 'lab' ? null : new Recorder(options)
    this.session = new Fight(this.recorder?.options ?? options)
    this.hud.arenaName = arenas[this.stage.env.current].name
    this.stage.arrange(hero, rival)
    this.stage.watched = run?.track === 'arcade' ? nearness[slot!.arena] : 0
    if (run) this.dress(run)
    else this.outfit()
    el('sessionInfo').hidden = !run
    if (run) el('sessionInfo').textContent = place(run) + ' · ' + this.hud.arenaName
    this.dtAccum = 0
    front().hidden = true
    el('match').hidden = false
    el('stage').dataset.state = demo ? 'demo' : 'match'
    this.hud.primer = demo || this.session.options.mode === 'duel' || this.progress.career.games < 2
    this.hud.start(this.session, this.touch, this.controls.padActivity, !!this.course)
    this.last = 0
    this.wipe()
    this.dismiss()
  }
  connect() {
    if (this.session || this.connection) this.home()
    this.connection = new Link({
      update: () => this.dialog('online', true),
      prepare: async (room) => {
        const link = this.connection
        await Promise.all([this.stage.prepare(room.hero, room.rival), this.stage.env.choose(room.arena)])
        if (this.connection !== link || link?.room?.game !== room.game || link.status !== 'joining') return
        // Pay the first draw's texture upload cost before the peer waits for inputs.
        this.stage.arrange(room.hero, room.rival)
        this.outfit(room.looks)
        this.stage.draw(onlineFight(room.hero, room.rival), 1, 0)
        await (this.stage.gl.backend as any).device?.queue.onSubmittedWorkDone()
      },
      begin: (room, sim) => this.startOnline(room, sim),
      end: (room, error) => {
        this.netResult = { room, error }
        this.dialog('netResult', this.scene === 'netResult')
      },
    })
    this.dialog('online')
    void this.connection.open()
  }
  startOnline(data: LobbyData, sim: Rollback) {
    this.controls.mode = 'versus'
    this.session = sim.game
    this.stage.arrange(data.hero, sim.game.players[1].id)
    this.outfit(data.looks)
    this.training.reset()
    this.course = null
    el('stopWatch').hidden = true
    el('snack').hidden = true
    this.dtAccum = 0
    this.hud.seat = this.sound.localSide = data.seat
    this.hud.remote = true
    this.sound.network = true
    this.hud.arenaName = arenas[data.arena].name
    this.frames = this.samples = 0
    this.stage.scaler.beginOnline()
    this.hud.start(this.session, this.touch, this.controls.padActivity)
    for (const p of this.session.players) {
      el('side' + p.side).textContent = data.seat === p.side ? 'You' : 'Rival'
    }
    el('match').classList.remove('watching')
    el('match').classList.add('online')
    el('sessionInfo').hidden = false
    el('sessionInfo').textContent = 'Connecting'
    el('stage').dataset.state = 'match'
    front().hidden = true
    el('match').hidden = false
    this.wipe()
    this.dismiss()
  }
  dialog(which: Dialog, keep = false) {
    const box = overlay(),
      game = this.session
    const old = keep ? (document.activeElement as HTMLButtonElement)?.dataset?.do : null
    const scroll = keep ? box.querySelector('.panel')?.scrollTop : 0
    this.scene = which
    if (which === 'result' || which === 'netResult') el('stage').dataset.state = 'result'
    this.controls.clear()
    this.controls.live = false
    el('match').inert = true
    el('cinema').inert = true
    front().inert = true
    if (game && which !== 'result' && which !== 'leave') this.sound.set('pause')
    if (which === 'online' && this.connection)
      box.innerHTML = onlineScreen(this.connection, this.config.hero)
    if (which === 'netResult' && this.netResult && this.connection) {
      box.innerHTML = onlineEnd(this.connection, this.netResult.room, this.netResult.error)
      if (keep) box.querySelector<HTMLElement>('.panel')!.style.animation = 'none'
    }
    if (which === 'leave')
      box.innerHTML = panel(
        'Leave match?',
        `<p class="caption">The fight continues. Leaving concedes the match.</p><div class="menuList">${item('resume', 'Keep fighting', icon('play'))}${item('concede', 'Concede match', icon('back'))}</div>`,
        'paused',
      )
    if (which === 'dojo' && game)
      box.innerHTML = dojo(
        game,
        this.training,
        this.hud.which,
        this.inputLabel,
        this.progress.career.drills,
      )
    if (which === 'arenas') box.innerHTML = arenaScreen(this.config.arena, crowned(this.progress.career))
    if (which === 'records') box.innerHTML = recordsScreen(this.progress)
    if (which === 'bout') box.innerHTML = cardScreen(this.progress)
    if (which === 'circuit')
      box.innerHTML = circuitScreen(this.progress, this.config.hero, this.shelf.tapes.length)
    if (which === 'replays') box.innerHTML = replaysScreen(this.shelf)
    if ((which === 'picture' || which === 'film') && this.print) box.innerHTML = printScreen(this.print)
    if (which === 'wardrobe') {
      const id = this.config.hero
      front().hidden = true
      if (!this.stage.view) this.stage.inspect(true)
      const look = (this.dressing ??= { ...this.progress.career.look[id] })
      this.stage.pair[0].outfit(look)
      box.innerHTML = wardrobeScreen(this.progress, id, look)
      this.orbit()
    }
    if (which === 'pause') box.innerHTML = pauseScreen(!!game?.lab, !!this.course)
    if (which === 'graduate' && this.course) {
      el('course').hidden = true
      const earned = this.course.skipped < 5 && this.progress.learn()
      box.innerHTML = graduation(this.course, this.progress.career, earned)
      btn('debut', box)?.classList.add('primary-link')
    }
    if (which === 'result' && game) {
      const end = this.latest?.game === game ? this.latest : (this.latest = { game, tape: null, page: '' })
      // Coming back to it after the replay mustn't win the match again.
      end.page ||= this.resultPage(game, !!end.tape)
      box.innerHTML = end.page
    }
    if (which === 'profile') {
      front().hidden = true
      this.stage.inspect(true)
      box.innerHTML = profileScreen(this.config.hero)
      this.orbit()
    }
    if (which === 'settings')
      box.innerHTML = settingScreen(
        this.config,
        this.stage.info,
        !!game,
        Rumble.able(this.touch, this.controls.pads),
      )
    if (which === 'report') box.innerHTML = reportScreen(this.report, this.stage.info, this.config.quality)
    if (which === 'rivals')
      box.innerHTML = rivalScreen(this.config.rival, this.rivalFromDuel, crowned(this.progress.career))
    if (which === 'prepare') {
      box.innerHTML = panel(
        'Local duel',
        `<p class="caption">Two players on one screen. Share a keyboard or connect a controller.</p>
       <div class="guideRow"><b>P1 · ${roster[this.config.hero].name}</b><span>WASD · J K U I L</span></div>
       <div class="guideRow"><b>P2 · ${roster[this.config.rival].name}</b><span>Arrows · 1 2 4 5 3</span></div>
       ${item('rivals', 'Change player 2', icon('switch'))}
       <p class="detail">P1 uses Space to guard, Shift to dash and E to jump. P2 uses 6, 7 and 8.</p>
       <p class="detail">One connected gamepad controls P2. With two pads, the first controls P1.</p>
       ${item('start-duel', 'Start duel', icon('next'))}`,
        'prepare',
      )
      btn('start-duel', box)?.classList.add('primary-link')
    }
    if (which === 'guide') {
      if (!keep) this.device = this.touch ? 'touch' : this.controls.padActivity ? 'pad' : 'keyboard'
      box.innerHTML = guideScreen(
        game?.players[0].id ?? this.config.hero,
        game?.players[1].id ?? this.config.rival,
        this.device,
        game?.options.mode === 'duel',
      )
    }
    box.hidden = false
    const byScreen = {
      leave: 'resume',
      netResult: this.connection?.choice ? 'rematch' : 'online',
      dojo: 'watch',
      wardrobe: 'coat',
      circuit: 'arcade',
      bout: 'enter-bout',
      arenas: 'map-' + this.config.arena,
      records: 'wardrobe',
      online: 'room',
      profile: 'preview',
      settings: 'quality',
      report: 'test',
      pause: 'resume',
      prepare: 'start-duel',
      rivals: 'rival-' + this.config.rival,
      graduate: 'debut',
      result: this.progress.run ? 'advance' : 'again',
      guide: 'key-' + this.device,
      replays: this.shelf.tapes.length ? 'tape-0' : 'versus',
      picture: 'save-print',
      film: 'save-print',
    }
    const previous = old && btn(old, box)
    const focus =
      (previous && !previous.disabled ? previous : btn(byScreen[which], box)) ||
      box.querySelector<HTMLButtonElement>('button:not(:disabled)')
    focus?.focus({ preventScroll: true })
    if (scroll && box.querySelector('.panel')) box.querySelector('.panel')!.scrollTop = scroll
  }
  private resultPage(game: Fight, taped: boolean) {
    const { tally } = this.hud
    const solo = game.options.mode === 'versus'
    const grade = tally.grade(game.result === 0, game.players[1].wins, game.options.difficulty)
    this.progress.finish(game, solo ? grade : undefined)
    const medal = solo ? stamp(grade, this.progress.record) : ''
    if (medal && !taped) this.sound.stamp()
    const line = solo ? tally.advice(game.result === 0, roster[game.players[1].id].name) : ''
    const advice = line && `<p class="advice">${spell(line, this.hud.device, game.players[0].id)}</p>`
    if (this.progress.run) return summaryScreen(this.progress, game, tally, medal, taped, advice)
    const gains = solo ? rewards(this.progress) : ''
    return resultScreen(game, tally, medal, this.hud.arenaName, taped, gains, advice)
  }
  orbit() {
    const surface = el('turntable'),
      view = this.stage.view!
    let drag: { id: number; x: number; angle: number } | null = null
    surface.addEventListener('pointerdown', (e) => {
      if (drag) return
      surface.setPointerCapture(e.pointerId)
      drag = { id: e.pointerId, x: e.clientX, angle: view.target }
    })
    surface.addEventListener('pointermove', (e) => {
      if (drag?.id === e.pointerId)
        view.target = drag.angle + ((e.clientX - drag.x) * Math.PI * 2) / surface.clientWidth
    })
    surface.addEventListener('lostpointercapture', () => (drag = null))
  }
  dismiss() {
    if (this.stage.view) {
      this.stage.inspect(false)
      front().hidden = !!this.session
    }
    overlay().hidden = true
    front().inert = false
    el('match').inert = false
    el('cinema').inert = false
    this.scene = null
    this.controls.clear()
    this.controls.live = !!this.session && !this.cinema && !this.exhibition && !this.training.demo
    if (this.controls.live) this.controls.regrip()
    // Hands need a moment to find the keys again, and the rival mustn't use it.
    const g = this.session
    this.ready = this.controls.live && g!.phase === 'fight' && !g!.lab && !this.connection ? 0.7 : 0
    if (this.cinema) this.cinema.label()
    else this.sound.set(this.session ? 'match' : 'menu')
    this.last = 0
    this.needsPaint = true
    el('stage').focus({ preventScroll: true })
  }
  finishTest(interrupted = false) {
    if (!this.testRun) return
    this.report = interrupted ? null : this.testRun.summary()
    this.home()
    this.dialog('report')
  }
  back() {
    if (this.play) {
      this.reply(true)
      return
    }
    if (this.cinema) {
      if (this.scene) this.dismiss()
      else this.unwatch()
      return
    }
    if (this.picking) {
      this.picking = undefined
      this.afterPick = ''
      el('stage').removeAttribute('aria-busy')
      showHero(this.config.hero, this.config.rival)
    }
    if (this.scene === 'rivals' && this.rivalFromDuel) {
      this.dialog('prepare')
      return
    }
    if (this.scene === 'netResult' || this.scene === 'online') {
      this.home()
      return
    }
    if (this.scene === 'leave') {
      this.dismiss()
      return
    }
    if (this.connection?.match) {
      this.dialog('leave')
      return
    }
    if (this.testRun) {
      this.home()
      this.dialog('settings')
      return
    }
    if (this.exhibition) {
      this.wipe()
      this.home()
      return
    }
    if (this.scene === 'dojo') {
      this.dismiss()
      return
    }
    if (this.scene === 'wardrobe') {
      this.outfit()
      this.dressing = undefined
      this.stage.inspect(false)
      front().hidden = false
      if (this.wardrobeFrom) this.dialog(this.wardrobeFrom)
      else this.dismiss()
      return
    }
    if (this.scene === 'records' || this.scene === 'replays') {
      this.dialog('circuit')
      return
    }
    if (this.scene === 'bout') {
      this.home()
      this.dialog('circuit')
      return
    }
    if (this.scene === 'result' || this.scene === 'graduate') this.action('home')
    else if (this.scene === null && this.session) this.dialog('pause')
    else if (!this.session || this.scene === 'pause') this.dismiss()
    else this.dialog('pause')
  }
  change(id: string) {
    const s = this.config
    if (isIdentity(id)) {
      void this.select(id, id === s.rival && id !== s.hero ? s.hero : s.rival)
      return
    }
    switch (id) {
      case 'music':
      case 'voices':
      case 'motion':
      case 'metrics':
      case 'hints':
      case 'audio':
        s[id] = !s[id]
        break
      case 'haptics':
        s.haptics = !s.haptics
        // Say yes in its own language.
        this.rumble.on = s.haptics
        this.rumble.play([{ event: 'parry', side: 0, beat: 0 }], this.controls.hands([0], this.touch))
        break
      case 'input':
        s.input = cycle(['auto', 'on', 'off'] as const, s.input)
        break
      case 'quality':
        s.quality = cycle(qualities, s.quality)
        break
      case 'prevLevel':
      case 'level':
        s.difficulty = cycle(levels, s.difficulty, id === 'level' ? 1 : -1)
        break
      case 'bot':
        s.bot = cycle(bots, s.bot)
        if (this.session) this.session.bot = s.bot
        break
      default:
        return
    }
    saveSettings(s)
    this.configure()
    if (s.audio) this.sound.unlock()
    if (this.scene === 'settings') this.dialog('settings', true)
  }
  get inputLabel() {
    return this.touch ? 'touch' : this.controls.padActivity ? 'pad' : 'keyboard'
  }
  refreshTrace() {
    const bar = el('history')
    bar.hidden = !this.session?.lab || (!this.training.show && !this.training.demo)
    if (!bar.hidden) bar.innerHTML = presses(this.training, this.inputLabel, this.config.hero, 4)
  }
  resetLab() {
    const g = this.session
    if (!g?.lab || this.course) return
    g.bot = this.config.bot
    g.resetLab()
    this.training.reset()
    el('snack').hidden = true
    this.controls.clear()
    this.controls.live = !this.scene
    el('stopWatch').hidden = true
    el('match').classList.remove('watching')
    this.refreshTrace()
    this.hud.ends = [0, 0]
    this.hud.noteUntil = 0
    this.hud.lesson.count = 0
    this.hud.redraw(g)
    this.hud.timing(g, this.training)
    this.hud.update(g, [], true)
  }
  action(id: string) {
    if (this.disabled) return
    this.sound.unlock()
    if (this.stage.doorstep !== null) return this.enter()
    if (this.bill) return this.raise()
    if (this.play) {
      if (id === 'say' || id === 'skip-scene') this.reply(id !== 'say')
      return
    }
    if (this.cinema) {
      if (id === 'back') this.back()
      else if (!this.scene) this.cinema.press(id)
      else if (this.print) void this.hand(id, this.print)
      return
    }
    if (this.loading && !this.connection?.match) {
      // A tap on the way back to the title waits for the arena instead of being lost.
      if (this.early !== null) this.early = id
      return
    }
    if (id.startsWith('rival-') && this.scene === 'rivals') {
      const rival = id.slice(6)
      if (isIdentity(rival) || (rival === star && crowned(this.progress.career)))
        void this.select(this.config.hero, rival)
      return
    }
    if (this.picking && !isIdentity(id) && id !== 'swap' && id !== 'back') {
      this.afterPick = id
      return
    }
    if (id !== 'audio') this.sound.choose()
    const link = this.connection
    if (this.scene === 'netResult' && link) {
      const pick = link.choice
      if (id === 'details') {
        link.detailsOpen = !link.detailsOpen
        this.dialog('netResult', true)
        if (link.detailsOpen) overlay().querySelector('.netBreakdown')?.scrollIntoView({ block: 'nearest' })
        return
      }
      if (pick && id === 'rematch') {
        link.choose({ ready: !pick.ready })
        return
      }
      if (pick && !pick.ready && id === 'next-arena' && link.room?.seat === 0) {
        link.choose({ arena: cycle(venues, pick.arena) })
        return
      }
      if (pick && !pick.ready && id.startsWith('pick-')) {
        const hero = id.slice(5)
        if (isIdentity(hero)) link.choose({ hero, look: this.progress.career.look[hero] })
        return
      }
    }
    if (id === 'recent' && this.scene === 'online' && link) {
      const code = el<HTMLInputElement>('roomInput')?.value
      link.historyOpen = !link.historyOpen
      this.dialog('online', true)
      if (code) el<HTMLInputElement>('roomInput').value = code
      if (link.historyOpen) overlay().querySelector('.netBreakdown')?.scrollIntoView({ block: 'nearest' })
      return
    }
    if (id.startsWith('drill-') && this.scene === 'dojo' && this.session?.lab) {
      const next = Number(id.slice(6))
      if (this.hud.drills(this.session)[next]) {
        this.hud.which = next
        this.resetLab()
        this.dialog('dojo', true)
      }
      return
    }
    if (/^(tape|keep)-/.test(id) && this.scene === 'replays') {
      const tape = this.shelf.tapes[Number(id.slice(5))]
      if (!tape) return
      if (id.startsWith('tape')) void this.watch(tape)
      else if (this.shelf.keep(tape)) this.dialog('replays', true)
      else this.alert(`${Shelf.keeps} replays are kept already. Let one go first`)
      return
    }
    if (id.startsWith('map-') && this.scene === 'arenas') {
      const chosen = id.slice(4) as Arena
      if (venues.includes(chosen) || (chosen === crown && crowned(this.progress.career)))
        void this.map(chosen, true).then((ok) => {
          if (ok && this.scene === 'arenas') this.dismiss()
        })
      return
    }
    if (this.scene === 'wardrobe' && this.dressing) {
      const look = this.dressing,
        c = this.progress.career
      if (id === 'wear') {
        if ((!look.coat || coatReady(c)) && (!look.charm || charmReady(c)) && dyeReady(c, look.dye)) {
          c.look[this.config.hero] = { ...look }
          this.progress.save()
          this.alert(this.progress.saved ? 'Outfit equipped' : 'Equipped for this session')
          this.back()
        }
        return
      }
      if (id === 'coat' || id === 'charm' || id === 'reset-look' || /^dye-[0-3]$/.test(id)) {
        if (id === 'coat' || id === 'charm') look[id] = !look[id]
        else if (id === 'reset-look') Object.assign(look, { coat: false, charm: false, dye: 0 })
        else look.dye = Number(id.slice(4))
        this.dialog('wardrobe', true)
        return
      }
    }
    switch (id) {
      case 'online':
        this.connect()
        break
      case 'ranked-transport':
      case 'transport':
        if (this.connection) {
          if (typeof RTCPeerConnection !== 'function') {
            this.alert('Only Relay is available in this browser')
            return
          }
          const code = el<HTMLInputElement>('roomInput')?.value
          this.connection.switchTransport(id === 'ranked-transport')
          this.dialog('online', true)
          if (code) el<HTMLInputElement>('roomInput').value = code
        }
        break
      case 'copy': {
        const code = this.connection?.room?.code
        if (code && navigator.clipboard)
          void navigator.clipboard
            .writeText(code)
            .then(() => this.alert('Room code copied'))
            .catch(() => this.alert(code))
        else if (code) this.alert(code)
        break
      }
      case 'concede':
        this.home()
        this.alert('Match conceded')
        break
      case 'room':
      case 'join':
      case 'queue': {
        if (!this.connection) return
        const input = el<HTMLInputElement>('roomInput')
        const code = input?.value?.trim().toUpperCase()
        if (id === 'join' && !codePattern.test(code)) {
          this.alert('Enter the six characters shown by the host')
          input.focus()
          return
        }
        const hero = this.config.hero
        void this.connection.find(id === 'room' ? 'create' : id, {
          code,
          hero,
          arena: this.config.arena,
          look: this.progress.career.look[hero],
        })
        break
      }
      case 'circuit':
      case 'arenas':
      case 'records':
      case 'replays':
        this.dialog(id)
        break
      case 'watch-last':
        if (this.latest?.tape) void this.watch(this.latest.tape)
        break
      case 'wardrobe':
        this.wardrobeFrom = this.scene
        this.dialog('wardrobe')
        break
      case 'arcade':
      case 'survival':
        this.progress.run =
          this.progress.resume(id, this.config.hero) ?? begin(id, this.config.hero, this.config.difficulty)
        this.dialog('bout')
        break
      case 'begin-again': {
        const current = this.progress.run
        if (current) {
          // A saved run is replaced only after playing the new first bout.
          this.progress.run = begin(current.track, current.hero, this.config.difficulty)
          this.dialog('bout')
        }
        break
      }
      case 'enter-bout':
        if (this.progress.run) void this.nextFight()
        break
      case 'advance': {
        const r = this.progress.run
        if (r) {
          if (r.cleared || (r.out && r.track === 'survival'))
            this.progress.run = begin(r.track, r.hero, r.level)
          else r.out = false
          this.dialog('bout')
        }
        break
      }
      case 'home':
        this.wipe()
        this.home()
        break
      case 'back':
        this.back()
        break
      case 'versus':
      case 'lab': {
        const study = id === 'lab' && this.scene === 'profile'
        this.start(id)
        if (study && this.session?.lab) {
          this.hud.which = this.hud.drills(this.session).findIndex(([, route]) => route === 'X')
          this.resetLab()
          this.alert(
            this.touch
              ? 'Tap Arts on the gold cue'
              : this.controls.padActivity
                ? 'Press RB on the gold cue'
                : 'Press L on the gold cue',
          )
        }
        break
      }
      case 'lesson':
        this.start('lab', false, false, 'lesson')
        break
      case 'skip-step':
        if (this.course && this.session && !this.scene) {
          this.course.skip(this.session)
          this.controls.clear()
        }
        break
      case 'debut':
        this.start('versus', false, false, 'debut')
        break
      case 'rivals':
        this.rivalFromDuel = this.scene === 'prepare'
        this.dialog('rivals')
        break
      case 'duel':
        this.dialog('prepare')
        break
      case 'test':
        if (!this.session) this.start('duel', true, true)
        break
      case 'demo':
        this.start('duel', true)
        break
      case 'start-duel':
        this.start('duel')
        break
      case 'pause':
        if (this.connection?.match) this.dialog('leave')
        else this.dialog('pause')
        break
      case 'settings':
      case 'guide':
      case 'profile':
        this.dialog(id)
        break
      case 'preview':
        this.stage.previewMove()
        this.sound.sample('swerve', 0.52, 0.66)
        break
      case 'swap':
        this.change(cycleFighter(this.picking?.hero ?? this.config.hero))
        break
      case 'left':
      case 'right':
        if (this.stage.view) this.stage.view.target += ((id === 'left' ? -1 : 1) * Math.PI) / 4
        break
      case 'resume':
        this.dismiss()
        break
      case 'again':
        if (this.session) this.start(this.session.options.mode, false, false, this.course ? 'lesson' : '')
        break
      case 'screen':
        void this.fullscreen()
        break
      case 'dojo':
        if (this.session?.lab) this.dialog('dojo')
        break
      case 'trace':
        this.training.show = !this.training.show
        this.refreshTrace()
        this.dialog('dojo', true)
        break
      case 'watch':
      case 'retry-drill':
        if (this.session?.lab) {
          this.resetLab()
          if (id === 'watch') {
            this.session.bot = 'idle'
            this.training.demo = this.hud.lesson.route
            this.hud.redraw(this.session)
            el('stopWatch').hidden = false
            el('match').classList.add('watching')
            this.refreshTrace()
          }
          this.dismiss()
        }
        break
      case 'reset':
        this.resetLab()
        break
      case 'route':
        if (this.session?.lab) {
          const timed = this.hud.lesson.route === 'X'
          this.hud.nextDrill(this.session)
          if (timed || this.hud.lesson.route === 'X') this.resetLab()
        }
        break
      default:
        if (id.startsWith('key-')) {
          this.device = id.slice(4) as MenuDevice
          this.dialog('guide', true)
        } else this.change(id)
    }
  }
  // A picture or a film leaves the way the player wants it to.
  private async hand(id: string, { url, file }: Print) {
    if (id === 'save-print') {
      const link = document.createElement('a')
      link.href = url
      link.download = file.name
      link.click()
    }
    if (id === 'share-print')
      try {
        await navigator.share({ files: [file] })
      } catch (e) {
        // Changing your mind isn't an error.
        if ((e as Error).name !== 'AbortError')
          this.alert('This browser could not share it. Save it instead')
      }
  }
  async fullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await el('stage').requestFullscreen()
    } catch {
      btn('screen')!.hidden = true
    }
  }
  navigate(action: string) {
    if (!action) return
    if (this.stage.doorstep !== null) return this.enter()
    if (this.bill) return this.raise()
    if (this.play) {
      if (['ok', 'pause', 'back'].includes(action)) this.reply(action !== 'ok')
      return
    }
    if (this.cinema && !this.scene) {
      if (action === 'back' || action === 'pause') this.back()
      else this.cinema.nav(action)
      return
    }
    if (this.exhibition && !this.testRun && action === 'ok') {
      this.start('versus')
      return
    }
    const g = this.session
    if (action === 'pause' || action === 'back') {
      if (g || this.scene) {
        this.back()
        return
      }
      if (action === 'pause') this.action('versus')
      return
    }
    if (g && !this.scene) return
    const base = this.scene ? overlay() : front()
    if (
      (this.scene === 'profile' || this.scene === 'wardrobe') &&
      (action === 'left' || action === 'right')
    ) {
      this.action(action)
      return
    }
    if (!this.scene && (action === 'left' || action === 'right')) {
      this.action(cycleFighter(this.picking?.hero ?? this.config.hero, action === 'left' ? -1 : 1))
      return
    }
    const targets = Array.from(
      base.querySelectorAll<HTMLButtonElement>('button:not([hidden]):not([disabled])'),
    ).filter((b) => b.offsetWidth > 0)
    const focused = document.activeElement as HTMLButtonElement
    if (action === 'ok') {
      if (targets.includes(focused)) focused.click()
      else if (!this.scene) this.action('versus')
      return
    }
    const delta = action === 'up' || action === 'left' ? -1 : 1
    const start = targets.indexOf(focused)
    const next =
      start < 0 && !this.scene ? btn('versus') : targets[(start + delta + targets.length) % targets.length]
    next?.focus()
  }
  listen() {
    const base = el('stage')
    const screen = btn('screen')!
    if (!document.fullscreenEnabled || !base.requestFullscreen) screen.hidden = true
    document.addEventListener('fullscreenchange', () => {
      const full = !!document.fullscreenElement
      screen.innerHTML = icon(full ? 'small' : 'full')
      screen.title = full ? 'Exit fullscreen' : 'Fullscreen'
      screen.setAttribute('aria-label', screen.title)
      this.needsSize = true
    })
    base.addEventListener('click', (e) => {
      const node = (e.target as Element).closest<HTMLButtonElement>('[data-do]')
      if (node?.dataset.do) this.action(node.dataset.do)
    })
    base.addEventListener(
      'pointerdown',
      (e) => {
        this.sound.unlock()
        if (e.pointerType === 'touch' && !this.sawTouch) {
          this.sawTouch = true
          this.applyInput()
        }
      },
      { capture: true },
    )
    base.addEventListener('contextmenu', (e) => e.preventDefault())
    base.addEventListener('pointermove', (e) => {
      if (!this.session && !this.scene && e.pointerType === 'mouse')
        this.stage.point(e.clientX / innerWidth - 0.5, e.clientY / innerHeight - 0.5)
    })
    document.addEventListener('keydown', (event) => {
      if (!isKey(event)) return
      this.sound.unlock()
      const code = event.code
      if (event.target instanceof HTMLInputElement && code !== 'Escape') {
        if (code === 'Enter') {
          event.preventDefault()
          this.action('join')
        }
        return
      }
      if (this.cinema && !this.scene && code !== 'Escape') {
        if (this.cinema.key(code, event.repeat)) event.preventDefault()
        return
      }
      if (event.repeat) {
        if (!this.scene && this.session) event.preventDefault()
        return
      }
      const waiting = this.stage.doorstep !== null
      if (waiting || this.bill) {
        if (code === 'Tab') return
        event.preventDefault()
        if (waiting) this.enter()
        else this.raise()
        return
      }
      if (code === 'Escape' || code === 'KeyP') {
        event.preventDefault()
        this.back()
        return
      }
      if (this.play) {
        if (code === 'Tab') return
        event.preventDefault()
        if (document.activeElement === btn('skip-scene') && (code === 'Enter' || code === 'Space'))
          this.reply(true)
        else if (['Enter', 'Space', 'KeyJ', 'KeyK', 'ArrowRight'].includes(code)) this.reply(false)
        return
      }
      if (code === 'Tab' && this.scene) {
        const buttons = overlay().querySelectorAll<HTMLButtonElement>('button')
        const first = buttons[0],
          last = buttons[buttons.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          last.focus()
          event.preventDefault()
        } else if (!event.shiftKey && document.activeElement === last) {
          first.focus()
          event.preventDefault()
        }
        return
      }
      if (!this.scene && this.session) {
        if (this.exhibition) {
          if (code === 'Enter' && !this.testRun) {
            event.preventDefault()
            this.start('versus')
          }
          return
        }
        if (code === 'KeyR' && this.session.lab) {
          this.action('reset')
          return
        }
        if (!this.connection && code === 'Enter' && this.session.phase === 'intro') {
          if (this.session.elapsed >= 30) {
            this.recorder?.skip()
            this.session.skipIntro()
          }
          event.preventDefault()
          return
        }
        if (this.controls.down(code)) event.preventDefault()
        return
      }
      if (code === 'Enter' && !(document.activeElement instanceof HTMLButtonElement)) {
        this.navigate('ok')
        event.preventDefault()
      }
      if (code.startsWith('Arrow')) {
        this.navigate(code.slice(5).toLowerCase())
        event.preventDefault()
      }
    })
    const blur = () => {
      this.controls.fingers.clear()
      this.controls.clear()
      if (
        !this.connection &&
        !this.exhibition &&
        !this.play &&
        !this.scene &&
        this.session &&
        this.session.phase !== 'result'
      )
        this.dialog('pause')
    }
    window.addEventListener('blur', blur)
    window.addEventListener('pagehide', () => this.connection?.stop())
    window.addEventListener('pageshow', (event) => {
      if (event.persisted && this.connection) {
        this.home()
        this.alert('Connection ended when this page closed')
      }
    })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        blur()
        this.cinema?.hide()
        this.finishTest(true)
        void this.sound.suspend()
      } else {
        this.last = 0
        this.needsPaint = true
        if (this.sound.ctx) this.sound.unlock()
      }
    })
    window.addEventListener('resize', () => {
      this.needsSize = true
    })
    new ResizeObserver(() => {
      this.needsSize = true
    }).observe(base)
    document.addEventListener(
      'touchmove',
      (e) => {
        if (!this.scene && (this.session || this.cinema)) e.preventDefault()
      },
      { passive: false },
    )
  }
  resize() {
    this.stage.resize()
    this.needsSize = false
    this.needsPaint = true
    this.applyInput()
  }
  // One tick of the first lesson, with a chime when a step is done.
  private study(g: Fight, course: Course) {
    const had = course.praise
    const step = course.step.id
    course.run(g, this.controls.take(0))
    if (course.praise && !had) {
      this.sound.beep(523, 787, 0.1)
      this.sound.beep(787, 1180, 0.085, 0.09)
      if (skills.includes(step as Skill)) this.coach.did(step as Skill)
    }
    if (course.moved) {
      course.moved = false
      this.wipe()
    }
  }
  // An online match leaves a tape too, once both sides agree on how it went.
  private file(match: Rollback) {
    this.filed = match
    const mine = match.local.slice(0, match.head),
      theirs = match.remote.slice(0, match.head)
    const tape = onlineTape(match.game, match.side ? [theirs, mine] : [mine, theirs], match.side, {
      arena: this.stage.env.current,
      looks: this.worn,
    })
    if (tape) this.shelf.add(tape)
  }
  // The renderer samples two adjacent simulation states. 60 Hz combat
  // doesn't impose a 60 fps presentation cap on a high-refresh display.
  tick(dt: number, raw = dt) {
    const st = this.stage
    this.sound.travel(st.env.current)
    this.sound.breathe(st.env.wind, st.env.passing)
    const s = this.session
    if (s && s.phase === 'fight' && !s.sequence && !s.lab && !this.cinema && this.scene === null)
      if (s.options.mode !== 'duel' || this.sound.network)
        this.sound.heart(s.players[this.sound.localSide].health / HP)
    if (this.needsSize) this.resize()
    if (this.hud.usingPad !== this.controls.padActivity) this.applyInput()
    if (
      this.scene &&
      this.scene !== 'profile' &&
      this.scene !== 'wardrobe' &&
      this.scene !== 'leave' &&
      this.scene !== 'result' &&
      this.scene !== 'netResult' &&
      !this.needsPaint
    )
      return
    const { play } = this
    if (play) {
      if (!this.config.motion && !play.finished) play.press()
      const letter = play.step(dt)
      // Every other letter is plenty.
      if (letter && play.speaker !== null && Math.floor(play.said) % 2)
        this.sound.murmur(play.cast[play.speaker].id, letter)
      this.captions.update(play)
    }
    const { cinema, bill } = this
    if (st.doorstep !== null && st.doorstep > 0.72) this.admit()
    if (bill && (bill.time += dt) > 2.5) {
      this.raise()
      return
    }
    const g = play || cinema || bill ? null : this.session
    const online = this.connection?.status === 'playing' ? this.connection : undefined
    const start = online ? performance.now() : 0
    let alpha = 1
    const cues: Cue[] = []
    if (g && (!this.scene || this.scene === 'leave')) {
      if (this.testRun && g.phase === 'fight') {
        const fps = this.testRun.frame(raw, st.resolution)
        if (fps !== undefined) el('testGauge').textContent = 'Testing · ' + fps.toFixed(1) + ' FPS'
      }
      this.ready = Math.max(0, this.ready - dt)
      if (!this.ready)
        this.dtAccum += dt * g.rate * (this.course?.pace ?? (g.lab ? this.training.speed : 1))
      if (this.connection && this.dtAccum >= STEP) this.dtAccum += this.connection.catchUp * STEP
      let steps = 0
      while (this.dtAccum + 1e-9 >= STEP && steps++ < 12) {
        this.dtAccum -= STEP
        if (this.connection?.match) {
          const live = this.connection
          const moved = live.tick(() => (this.scene === 'leave' ? idle() : this.controls.take(0)))
          cues.push(...live.match!.takeCues())
          if (live.match!.done && this.filed !== live.match) this.file(live.match!)
          const row = el('sessionInfo')
          const line =
            live.status === 'settling'
              ? 'Verifying result…'
              : live.match!.waiting
                ? 'Syncing…'
                : live.route +
                  ' · ' +
                  (live.rtt ? live.rtt + ' ms · ' : '') +
                  'You / P' +
                  (live.match!.side + 1)
          if (row.textContent !== line) row.textContent = line
          if (!moved) {
            this.dtAccum = 0
            break
          }
        } else if (this.exhibition) {
          const input = g.phase === 'fight' ? this.exhibition[this.reelFrame++] : undefined
          if (input) g.step(input[0], input[1])
          else g.step({ x: 0, z: 0, block: false, dash: false, buttons: [] })
          if (
            (g.phase === 'finish' && g.elapsed >= (this.testRun ? 114 : 139)) ||
            this.reelFrame > this.exhibition.length
          ) {
            if (this.testRun) this.finishTest()
            else {
              this.wipe()
              this.home()
            }
            return
          }
        } else if (this.course) {
          this.study(g, this.course)
        } else if (g.lab) {
          const lab = this.training
          const timed = this.hud.lesson.route === 'X'
          if (timed && !lab.demo && !lab.completed && lab.frame >= duration('X')) {
            this.resetLab()
            break
          }
          const input = lab.demo ? command(lab.demo, lab.frame) : this.controls.take(0)
          if (!input) {
            this.resetLab()
            this.alert('Now you try')
            break
          }
          const prev = lab.history.at(-1)
          lab.record(input, g.beat)
          if (lab.history.at(-1) !== prev) this.refreshTrace()
          if (timed) {
            lab.signature(g, input)
            const t = lab.frame
            if (t === signalFrame - 40 || t === signalFrame - 20) this.sound.beep(320, 410, 0.074)
            if (t === signalFrame && lab.listening) {
              this.sound.beep(670, 1100, 0.105)
              // A long render just before the cue mustn't skip the first
              // frames where the player can act.
              if (!lab.demo) this.dtAccum = 0
            }
          } else {
            if (lab.demo) lab.frame++
            g.step(input)
          }
        } else {
          const p1 = this.controls.take(0),
            p2 = this.controls.take(1)
          // Use the opening command immediately, even during the camera fly-in,
          // but not one left over from the last round.
          if (
            g.phase === 'intro' &&
            g.elapsed >= 30 &&
            (p1.jump ||
              p1.dash ||
              p1.buttons.length ||
              (g.options.mode === 'duel' && (p2.jump || p2.dash || p2.buttons.length)))
          ) {
            this.recorder?.skip()
            g.skipIntro()
          }
          if (this.recorder) g.step(...this.recorder.take(p1, p2))
          else g.step(p1, p2)
        }
      }
      this.dtAccum = Math.max(0, Math.min(this.dtAccum, STEP))
      alpha = this.connection?.match?.waiting || this.connection?.match?.done ? 1 : this.dtAccum / STEP
      cues.push(...g.cues.splice(0))
      for (const c of cues) this.sound.play(c, g)
      if (g.options.mode === 'versus') this.progress.tally(g, cues)
      this.hud.film = st
      this.hud.holding = this.ready > 0
      this.hud.update(g, cues)
      if (this.course) {
        this.hud.school(g, this.course)
        if (this.course.done) this.dialog('graduate')
      } else if (g.options.mode === 'versus' && !this.connection) {
        if (this.config.hints) this.coach.watch(g, cues)
        this.hud.tip(this.config.hints ? this.coach.text : '', g.players[0].id)
      }
      if (g.lab && !this.course) this.hud.timing(g, this.training)
      if (g.lab && !this.course && !this.training.demo) {
        const { route, count } = this.hud.lesson
        if (count === route.length && this.progress.drill(g.players[0].id, route)) {
          const earned = this.progress.rewards
          const unlocks = earned.length ? ' · ' + earned.at(-1) : ''
          this.alert('+15 XP' + unlocks)
        }
      }
      if (g.phase === 'result' && !this.connection) this.settle(g)
    }
    const stale = this.needsPaint
    this.needsPaint = false
    const submitted = online ? performance.now() : 0
    // A replay knows better than anyone when there's nothing new to see.
    const steady = cinema ? cinema.run(dt, stale) : !this.scene && !online?.match?.waiting
    if (!cinema) st.draw(g, alpha, dt, cues)
    this.hud.settle()
    this.rumble.now += raw * 1000
    if (cues.length && !cinema && !this.exhibition && !this.training.demo)
      this.rumble.play(cues, this.controls.hands(this.seats(), this.touch))
    if (online?.match) {
      const stats = online.diagnostics
      const platform = stats.platform
      platform.backend = st.scaler.software ? 'software' : st.backend === 'WebGPU' ? 'WebGPU' : 'WebGL 2'
      platform.width = st.canvas.width
      platform.height = st.canvas.height
      platform.quality = st.scaler.mode
      platform.tier = st.scaler.tier
      stats.frame(raw * 1000, submitted - start, performance.now() - submitted, online.match)
    }
    // The menu only draws one fighter. Never infer
    // headroom for a full fight from its lower frame cost.
    // Avoid promoting mid-exchange or treating a network stall as GPU load.
    const upgrade = online ? g?.phase === 'intro' : (cinema?.game ?? g)?.phase === 'fight'
    if (steady && st.scaler.sample(raw, upgrade, !!online)) st.resize()
    if (raw > 0) {
      this.frames++
      this.samples += raw
      if (this.samples >= 0.65) {
        this.fps = this.frames / this.samples
        this.frames = 0
        this.samples = 0
        if (this.config.metrics) {
          const sim = online?.match
          el('metrics').textContent =
            `${Math.round(this.fps)} FPS · ${st.info}` +
            (sim ? `\nDelay ${sim.delay}t · Gap ${sim.lag}t · ${sim.rollbacks} rollbacks` : '')
        }
      }
    }
  }
  frame = (t: number) => {
    if (this.disabled || this.manual) return
    try {
      if (!document.hidden) {
        const dt = this.last ? (t - this.last) / 1000 : STEP
        this.last = t
        this.controls.poll()
        this.tick(Math.max(0, Math.min(0.128, dt)), dt)
      }
    } catch (err) {
      this.disabled = true
      console.error(err)
      this.stage.lost('A rendering error interrupted the match.')
    }
  }
}
