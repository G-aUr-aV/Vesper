import { Controls } from './controls'
import { AudioDesk } from './sound'
import { Fight, STEP } from './sim/fight'
import type { Cue, Mode } from './sim/fight'
import type { Stage } from './render/stage'
import { FrameRun } from './render/frames'
import type { RunStats } from './render/frames'
import { qualities } from './render/quality'
import { tape } from './sim/exhibition'
import { HUD } from './ui/hud'
import { icon, item } from './ui/art'
import {
  el,
  showHero,
  bots,
  loadSettings,
  saveSettings,
  rivals,
  pauseScreen,
  settingScreen,
  reportScreen,
  guideScreen,
  resultScreen,
  profileScreen,
  panel,
} from './ui/screen'
import type { controlLabels, Settings } from './ui/screen'

type Dialog = 'profile' | 'pause' | 'settings' | 'guide' | 'result' | 'prepare' | 'report'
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
  hud = new HUD()
  config: Settings
  controls: Controls
  session: Fight | null = null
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
  report: RunStats | null = null
  reelFrame = 0
  constructor(stage: Stage, config = loadSettings()) {
    this.config = config
    this.stage = stage
    this.controls = new Controls((action) => this.navigate(action))
    this.listen()
    this.configure()
    this.home()
  }
  home() {
    this.scene = null
    this.session = null
    this.exhibition = null
    this.testRun = null
    el('testGauge').hidden = true
    this.controls.live = false
    this.controls.clear()
    this.stage.arrange(this.config.hero)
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
    w.hidden = false
    for (const anim of w.getAnimations()) {
      anim.cancel()
      anim.play()
    }
    window.clearTimeout(this.rewind)
    this.rewind = window.setTimeout(() => (w.hidden = true), 495)
  }
  configure() {
    const s = this.config
    this.stage.reduced = !s.motion
    el('stage').dataset.motion = s.motion ? 'on' : 'off'
    if (s.hero !== this.stage.hero) this.stage.arrange(s.hero)
    if (this.stage.scaler.mode !== s.quality) this.stage.setQuality(s.quality)
    showHero(s.hero)
    el('level').textContent = s.difficulty
    this.sound.enabled = s.audio
    this.sound.music = s.music
    this.sound.volume()
    const audio = btn('audio', front())!
    audio.innerHTML = icon(s.audio ? 'sound' : 'mute')
    audio.title = s.audio ? 'Mute audio' : 'Enable audio'
    audio.setAttribute('aria-label', audio.title)
    el('metrics').hidden = !s.metrics
    this.applyInput()
    this.needsPaint = true
  }
  applyInput() {
    const touch =
      this.config.input === 'on' ||
      (this.config.input === 'auto' && (this.sawTouch || matchMedia('(pointer: coarse)').matches))
    this.touch = touch
    el('stage').dataset.touch = touch ? 'on' : 'off'
    this.stage.touch = touch
    this.hud.touch = touch
    this.hud.usingPad = this.controls.padActivity
    if (this.session) this.hud.redraw(this.session)
    this.needsPaint = true
  }
  start(mode: Mode, demo = false, test = false) {
    this.sound.unlock()
    this.controls.clear()
    this.controls.mode = mode
    this.exhibition = demo ? tape() : null
    this.testRun = test ? new FrameRun() : null
    el('testGauge').hidden = !test
    el('testGauge').textContent = 'Warming up'
    this.frames = this.samples = 0
    this.reelFrame = 0
    const hero = demo ? 'kaia' : this.config.hero
    this.session = new Fight({ hero, mode, difficulty: this.config.difficulty, bot: this.config.bot })
    this.dtAccum = 0
    front().hidden = true
    el('match').hidden = false
    this.stage.arrange(hero)
    el('stage').dataset.state = demo ? 'demo' : 'match'
    this.hud.start(this.session, this.touch, this.controls.padActivity)
    this.last = 0
    this.wipe()
    this.dismiss()
  }
  dialog(which: Dialog, keep = false) {
    const box = overlay(),
      game = this.session
    const old = keep ? (document.activeElement as HTMLButtonElement)?.dataset?.do : null
    const scroll = keep ? box.querySelector('.panel')?.scrollTop : 0
    this.scene = which
    if (which === 'result') el('stage').dataset.state = 'result'
    this.controls.clear()
    this.controls.live = false
    el('match').inert = true
    front().inert = true
    if (game && which !== 'result') this.sound.set('pause')
    if (which === 'pause') box.innerHTML = pauseScreen(!!game?.lab)
    if (which === 'result' && game) {
      box.innerHTML = resultScreen(
        this.config.hero,
        game.result!,
        game.players.map((p) => p.wins),
        game.best,
        game.options.mode,
      )
    }
    if (which === 'profile') {
      front().hidden = true
      this.stage.inspect(true)
      box.innerHTML = profileScreen(this.config.hero)
      this.orbit()
    }
    if (which === 'settings') box.innerHTML = settingScreen(this.config, this.stage.info, !!game)
    if (which === 'report') box.innerHTML = reportScreen(this.report, this.stage.info, this.config.quality)
    if (which === 'prepare') {
      box.innerHTML = panel(
        'Local duel',
        `<p class="caption">Two players on one screen. Share a keyboard or connect a controller.</p>
       <div class="guideRow"><b>P1 · ${this.config.hero}</b><span>WASD · J K U I L</span></div>
       <div class="guideRow"><b>P2 · ${this.config.hero === 'kaia' ? 'Elara' : 'Kaia'}</b><span>Arrows · 1 2 4 5 3</span></div>
       <p class="detail">P1 uses Space to guard, Shift to dash and E to jump. P2 uses 6, 7 and 8.</p>
       <p class="detail">One connected gamepad controls P2. With two pads, the first controls P1.</p>
       ${item('start-duel', 'Start duel', icon('next'))}`,
        'prepare',
      )
      btn('start-duel', box)?.classList.add('primary-link')
    }
    if (which === 'guide') {
      if (!keep) this.device = this.touch ? 'touch' : this.controls.padActivity ? 'pad' : 'keyboard'
      box.innerHTML = guideScreen(this.config.hero, this.device, game?.options.mode === 'duel')
    }
    box.hidden = false
    const byScreen = {
      profile: 'preview',
      settings: 'quality',
      report: 'test',
      pause: 'resume',
      prepare: 'start-duel',
      result: 'again',
      guide: 'key-' + this.device,
    }
    const focus = btn(old || byScreen[which], box) || box.querySelector<HTMLButtonElement>('button')
    focus?.focus({ preventScroll: true })
    if (scroll) box.querySelector('.panel')!.scrollTop = scroll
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
    this.scene = null
    this.controls.clear()
    this.controls.live = !!this.session && !this.exhibition
    this.sound.set(this.session ? 'match' : 'menu')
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
    if (this.scene === 'result') this.action('home')
    else if (this.scene === null && this.session) this.dialog('pause')
    else if (!this.session || this.scene === 'pause') this.dismiss()
    else this.dialog('pause')
  }
  change(id: string) {
    const s = this.config
    switch (id) {
      case 'kaia':
      case 'elara':
        if (id !== s.hero) this.sound.sample('swerve', 0.263, 1.21)
        s.hero = id
        break
      case 'music':
      case 'motion':
      case 'metrics':
      case 'audio':
        s[id] = !s[id]
        break
      case 'input':
        s.input = cycle(['auto', 'on', 'off'] as const, s.input)
        break
      case 'quality':
        s.quality = cycle(qualities, s.quality)
        break
      case 'prevLevel':
      case 'level':
        s.difficulty = cycle(rivals, s.difficulty, id === 'level' ? 1 : -1)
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
  action(id: string) {
    if (this.disabled) return
    this.sound.unlock()
    if (id !== 'audio') this.sound.choose()
    switch (id) {
      case 'home':
        this.wipe()
        this.home()
        break
      case 'back':
        this.back()
        break
      case 'versus':
      case 'lab':
        this.start(id)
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
        this.change(this.config.hero === 'kaia' ? 'elara' : 'kaia')
        this.dialog('profile', true)
        break
      case 'left':
      case 'right':
        if (this.stage.view) this.stage.view.target += ((id === 'left' ? -1 : 1) * Math.PI) / 4
        break
      case 'resume':
        this.dismiss()
        break
      case 'again':
        if (this.session) this.start(this.session.options.mode)
        break
      case 'screen':
        void this.fullscreen()
        break
      case 'reset':
        if (this.session?.lab) {
          this.session.resetLab()
          this.controls.clear()
          this.hud.ends = [0, 0]
          this.hud.noteUntil = 0
          this.hud.lesson.count = 0
          this.hud.redraw(this.session)
          this.hud.update(this.session, [], true)
        }
        break
      case 'route':
        if (this.session?.lab) {
          this.hud.nextDrill(this.session)
        }
        break
      default:
        if (id.startsWith('key-')) {
          this.device = id.slice(4) as MenuDevice
          this.dialog('guide', true)
        } else this.change(id)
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
    if (this.scene === 'profile' && (action === 'left' || action === 'right')) {
      this.action(action)
      return
    }
    if (!this.scene && (action === 'left' || action === 'right')) {
      this.action(this.config.hero === 'kaia' ? 'elara' : 'kaia')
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
      if (event.repeat) {
        if (!this.scene && this.session) event.preventDefault()
        return
      }
      if (code === 'Escape' || code === 'KeyP') {
        event.preventDefault()
        this.back()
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
        if (code === 'Enter' && this.session.phase === 'intro') {
          this.session.skipIntro()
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
      this.controls.clear()
      if (!this.exhibition && !this.scene && this.session && this.session.phase !== 'result')
        this.dialog('pause')
    }
    window.addEventListener('blur', blur)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        blur()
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
        if (!this.scene && this.session) e.preventDefault()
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
  // The renderer samples two adjacent simulation states. 60 Hz combat
  // doesn't impose a 60 fps presentation cap on a high-refresh display.
  tick(dt: number, raw = dt) {
    const st = this.stage
    if (this.needsSize) this.resize()
    if (this.hud.usingPad !== this.controls.padActivity) this.applyInput()
    if (this.scene && this.scene !== 'profile' && this.scene !== 'result' && !this.needsPaint) return
    const g = this.session
    let alpha = 1
    const cues: Cue[] = []
    if (g && !this.scene) {
      if (this.testRun && g.phase === 'fight') {
        const fps = this.testRun.frame(raw, st.resolution)
        if (fps !== undefined) el('testGauge').textContent = 'Testing · ' + fps.toFixed(1) + ' FPS'
      }
      this.dtAccum += dt * g.rate
      let steps = 0
      while (this.dtAccum + 1e-9 >= STEP && steps++ < 12) {
        this.dtAccum -= STEP
        if (this.exhibition) {
          const input = g.phase === 'fight' ? this.exhibition[this.reelFrame++] : undefined
          if (input) g.step(input[0], input[1])
          else g.step({ x: 0, z: 0, block: false, dash: false, buttons: [] })
          if ((g.phase === 'finish' && g.elapsed >= 114) || this.reelFrame > this.exhibition.length) {
            if (this.testRun) this.finishTest()
            else {
              this.wipe()
              this.home()
            }
            return
          }
        } else {
          const p1 = this.controls.take(0),
            p2 = this.controls.take(1)
          // Use the opening command immediately, even during the camera fly-in.
          if (
            g.phase === 'intro' &&
            (p1.jump ||
              p1.dash ||
              p1.buttons.length ||
              (g.options.mode === 'duel' && (p2.jump || p2.dash || p2.buttons.length)))
          )
            g.skipIntro()
          g.step(p1, p2)
        }
      }
      this.dtAccum = Math.max(0, Math.min(this.dtAccum, STEP))
      alpha = this.dtAccum / STEP
      cues.push(...g.cues.splice(0))
      for (const c of cues) this.sound.play(c)
      this.hud.update(g, cues)
      if (g.phase === 'result') this.dialog('result')
    }
    this.needsPaint = false
    st.draw(g, alpha, dt, cues)
    // The menu only draws one fighter. Never infer
    // headroom for a full fight from its lower frame cost.
    if (!this.scene && st.scaler.sample(raw, g?.phase === 'fight')) st.resize()
    if (raw > 0) {
      this.frames++
      this.samples += raw
      if (this.samples >= 0.65) {
        this.fps = this.frames / this.samples
        this.frames = 0
        this.samples = 0
        if (this.config.metrics) el('metrics').textContent = `${Math.round(this.fps)} FPS · ${st.info}`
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
