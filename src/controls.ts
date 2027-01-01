import { idle } from './sim/fight.ts'
import type { Input, Mode, Side } from './sim/fight.ts'
import type { Button } from './sim/moves'
import type { Hand } from './rumble'

export const actions: Button[] = ['A', 'B', 'C', 'D', 'X']
export const keys: Record<Button, string> = { A: 'J', B: 'K', C: 'U', D: 'I', X: 'L' }
export const keys2: Record<Button, string> = { A: '1', B: '2', C: '4', D: '5', X: '3' }
export const pad: Record<Button, string> = { A: 'X', B: 'Y', C: 'A', D: 'B', X: 'RB' }
type Drive = 'up' | 'down' | 'forward' | 'back' | 'dash' | 'guard' | 'jump'
type Command = Button | Drive
type Press = { side: Side; cmd: Command }
export const p1: Record<string, Command> = {
  KeyA: 'back',
  KeyD: 'forward',
  KeyW: 'up',
  KeyS: 'down',
  ShiftLeft: 'dash',
  ShiftRight: 'dash',
  KeyE: 'jump',
  KeyO: 'jump',
  KeyH: 'guard',
  Space: 'guard',
  KeyJ: 'A',
  KeyK: 'B',
  KeyU: 'C',
  KeyI: 'D',
  KeyL: 'X',
}
const arrows: Record<string, Command> = {
  ArrowLeft: 'back',
  ArrowRight: 'forward',
  ArrowUp: 'up',
  ArrowDown: 'down',
}
const p2: Record<string, Command> = {
  ...arrows,
  Digit8: 'jump',
  Numpad8: 'jump',
  Numpad1: 'A',
  Numpad2: 'B',
  Numpad4: 'C',
  Numpad5: 'D',
  Numpad3: 'X',
  Numpad0: 'guard',
  NumpadDecimal: 'dash',
  Digit1: 'A',
  Digit2: 'B',
  Digit4: 'C',
  Digit5: 'D',
  Digit3: 'X',
  Digit6: 'guard',
  Digit7: 'dash',
  ShiftRight: 'dash',
}
export function binding(code: string, mode: Mode): Press | undefined {
  if (mode === 'duel' && p2[code]) return { side: 1, cmd: p2[code] }
  const cmd = p1[code] || arrows[code]
  if (cmd) return { side: 0, cmd }
}
const drive = (n: number) =>
  Math.abs(n) < 0.155 ? 0 : Math.sign(n) * Math.min(1, (Math.abs(n) - 0.155) / 0.72)
const isStrike = (cmd: Command): cmd is Button => actions.includes(cmd as Button)
const padMapping: Record<number, Command> = {
  0: 'C',
  1: 'D',
  2: 'A',
  3: 'B',
  4: 'up',
  5: 'X',
  6: 'guard',
  7: 'dash',
  12: 'jump',
  13: 'down',
  14: 'back',
  15: 'forward',
}
type Nav = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back' | 'pause'
export class Controls {
  held = new Map<string, Press>()
  taps = new Map<string, number>()
  /** Every key a finger is on, whether or not the match is listening. */
  fingers = new Set<string>()
  queue: [Input, Input] = [idle(), idle()]
  stick: {
    id: number
    x: number
    z: number
    cx: number
    cy: number
    r: number
    from: string
    lifted: boolean
  } | null = null
  padAxes = [
    { x: 0, z: 0 },
    { x: 0, z: 0 },
  ]
  padLast = new Set<string>()
  padCount = 0
  pads: Gamepad[] = []
  padOrder = ''
  padActivity = false
  mode: Mode = 'versus'
  live = false
  joystick: HTMLElement
  thumb: HTMLElement
  activeButtons: Map<number, HTMLElement> = new Map()
  private guardSlide: HTMLElement | null = null
  private previewSlide(target: HTMLElement | null) {
    if (target === this.guardSlide) return
    this.guardSlide?.classList.remove('targeted')
    this.guardSlide = target
    target?.classList.add('targeted')
  }
  navigate: (action: Nav) => void
  constructor(navigate: (action: Nav) => void) {
    this.navigate = navigate
    this.joystick = document.querySelector('#stick')!
    this.thumb = this.joystick.querySelector('span')!
    this.attachTouch()
    document.addEventListener('keydown', (e) => this.fingers.add(e.code), true)
    document.addEventListener('keyup', (e) => {
      this.fingers.delete(e.code)
      this.release(e.code)
    })
  }
  /** Carry on with the directions and the guard that stayed down through a pause. */
  regrip() {
    const lasting = (cmd?: Command) => !!cmd && !isStrike(cmd) && cmd !== 'jump' && cmd !== 'dash'
    for (const code of this.fingers) {
      const map = binding(code, this.mode)
      if (map && lasting(map.cmd)) this.held.set(code, map)
    }
    for (const id of this.padLast)
      if (lasting(padMapping[Number(id.split('/')[1])])) this.padLast.delete(id)
  }
  clear() {
    this.held.clear()
    this.taps.clear()
    this.queue = [idle(), idle()]
    this.stick = null
    this.thumb.style.transform = ''
    this.joystick.removeAttribute?.('data-lift')
    for (const b of this.activeButtons.values()) b.classList.remove('pressed')
    this.activeButtons.clear()
    this.previewSlide(null)
    this.padAxes.forEach((a) => {
      a.x = 0
      a.z = 0
    })
  }
  down(code: string) {
    if (!this.live) return false
    const map = binding(code, this.mode)
    if (!map) return false
    this.padActivity = false
    this.press(code, map)
    return true
  }
  press(source: string, p: Press) {
    if (this.held.has(source)) return
    this.held.set(source, p)
    const q = this.queue[p.side]
    // Remember the direction at the press. A thumb can lift off the stick
    // between the input event and the next simulation tick.
    if (p.cmd === 'guard') {
      q.block = true
      return
    }
    if (p.cmd === 'jump' || p.cmd === 'dash' || isStrike(p.cmd)) this.axes(p.side, q)
    if (p.cmd === 'jump') {
      q.jump = true
      return
    }
    if (p.cmd === 'dash') {
      q.dash = true
      return
    }
    if (isStrike(p.cmd)) {
      if (q.buttons.length < 3) q.buttons.push(p.cmd)
      return
    }
    this.tapAxis(p.side, p.cmd)
  }
  tapAxis(side: Side, cmd: string) {
    const name = side + ':' + cmd
    // Switching guard height twice is not a roll. Explicit Guard + Dash still works.
    if (
      this.queue[side].block ||
      [...this.held.values()].some((p) => p.side === side && p.cmd === 'guard')
    ) {
      this.taps.delete(name)
      return
    }
    const now = performance.now()
    if (now - (this.taps.get(name) ?? -1000) < 253) {
      this.queue[side].dash = true
      this.taps.delete(name)
    } else this.taps.set(name, now)
  }
  release(source: string) {
    this.held.delete(source)
  }
  attachTouch() {
    const stick = this.joystick
    const drift = (e: PointerEvent) => {
      const s = this.stick
      if (!s || e.pointerId !== s.id) return
      const dx = (e.clientX - s.cx) / s.r,
        dz = (s.cy - e.clientY) / s.r
      const len = Math.max(1, Math.hypot(dx, dz))
      const vertical = dz / len
      s.x = drive(dx / len)
      // Reserve the entire upper arc for a single leap. A second jump requires
      // centering/lowering the stick, so thumb jitter cannot trigger auto-hop.
      if (vertical < 0.29) s.lifted = false
      s.z = Math.min(0, drive(vertical))
      if (!s.lifted && vertical >= 0.55) {
        s.lifted = true
        const q = this.queue[0]
        const defending = [...this.held.values()].some((p) => p.side === 0 && p.cmd === 'guard')
        if (!defending && !q.dash) {
          q.jump = true
          q.x = Math.abs(s.x) > 0.22 ? Math.sign(s.x) : 0
          q.z = 0
          this.joystick.dataset.lift = 'on'
        }
      }
      if (!s.lifted) this.joystick.dataset.lift = ''
      const dir = Math.abs(s.x) > Math.abs(s.z) ? (s.x > 0 ? 'forward' : 'back') : s.z > 0 ? 'up' : 'down'
      if (s.from === '' && !s.lifted && Math.max(Math.abs(s.x), Math.abs(s.z)) > 0.64) {
        s.from = dir
        this.tapAxis(0, dir)
      }
      this.thumb.style.transform = 'translate3d(' + (dx / len) * s.r + 'px,' + (-dz / len) * s.r + 'px,0)'
    }
    const release = (e: PointerEvent) => {
      if (e.pointerId !== this.stick?.id) return
      this.stick = null
      this.joystick.dataset.lift = ''
      this.thumb.style.transform = ''
    }
    stick.addEventListener('pointerdown', (e) => {
      if (!this.live || this.stick) return
      e.preventDefault()
      stick.setPointerCapture(e.pointerId)
      const r = stick.getBoundingClientRect()
      this.stick = {
        id: e.pointerId,
        x: 0,
        z: 0,
        cx: r.left + r.width / 2,
        cy: r.top + r.height / 2,
        r: r.width * 0.31,
        from: '',
        lifted: false,
      }
      drift(e)
    })
    stick.addEventListener('pointermove', drift)
    for (const evt of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
      stick.addEventListener(evt, release)
    for (const button of document.querySelectorAll<HTMLButtonElement>('[data-game]')) {
      button.addEventListener('pointerdown', (e) => {
        if (!this.live) return
        e.preventDefault()
        this.padActivity = false
        button.setPointerCapture(e.pointerId)
        button.classList.add('pressed')
        this.activeButtons.set(e.pointerId, button)
        const cmd = button.dataset.game as Command
        this.press('touch' + e.pointerId, { side: 0, cmd })
      })
      // Guard, Jab and Cross are all under the right thumb. Commit only on
      // release so passing across Jab on the way to Cross cannot throw.
      const overStrike = (e: PointerEvent) =>
        document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('#padA,#padB') ?? null
      if (button.dataset.game === 'guard')
        button.addEventListener('pointermove', (e) => {
          if (this.live && this.activeButtons.get(e.pointerId) === button) this.previewSlide(overStrike(e))
        })
      const off = (e: PointerEvent) => {
        if (button.dataset.game === 'guard') {
          if (this.live && this.activeButtons.get(e.pointerId) === button && e.type === 'pointerup') {
            const cmd = overStrike(e)?.dataset.game
            if (cmd === 'A' || cmd === 'B') {
              this.press('slide', { side: 0, cmd })
              this.release('slide')
            }
          }
          this.previewSlide(null)
        }
        this.activeButtons.get(e.pointerId)?.classList.remove('pressed')
        this.activeButtons.delete(e.pointerId)
        this.release('touch' + e.pointerId)
        button.classList.remove('pressed')
      }
      for (const evt of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
        button.addEventListener(evt, off)
      button.addEventListener('click', (e) => {
        if (e.detail !== 0 || !this.live) return
        this.press('access', { side: 0, cmd: button.dataset.game as Command })
        this.release('access')
      })
    }
  }
  poll() {
    let pads: Gamepad[] = []
    try {
      pads = Array.from(navigator.getGamepads?.() || []).filter(
        (p): p is Gamepad => !!p && p.connected && p.mapping === 'standard',
      )
    } catch {
      pads = []
    }
    if (!pads.length && !this.padCount) return
    // A disconnect can move the first pad from P1 to P2 in a duel. Release
    // only pad state, and wait for held buttons to go up before reassigning.
    pads = pads.slice(0, this.mode === 'duel' ? 2 : 1)
    const order = pads.map((p) => p.index).join(',')
    if (order !== this.padOrder) {
      for (const id of this.padLast) this.release(id)
      this.padOrder = order
    }
    if (!pads.length) this.padActivity = false
    this.padCount = pads.length
    this.pads = pads
    const now = new Set<string>()
    this.padAxes.forEach((a) => {
      a.x = 0
      a.z = 0
    })
    for (const [which, pad] of pads.entries()) {
      const s: Side = this.mode === 'duel' ? (pads.length === 1 ? 1 : which === 0 ? 0 : 1) : 0
      const x = drive(pad.axes[0] || 0),
        z = drive(-pad.axes[1] || 0)
      if (this.live && (this.mode === 'duel' || !which)) {
        this.padAxes[s].x = x
        this.padAxes[s].z = Math.min(0, z)
      }
      const pressed = (i: number) =>
        pad.buttons[i]?.pressed ||
        (i === 14 && x < -0.62) ||
        (i === 15 && x > 0.62) ||
        (i === 12 && z > (this.padLast.has('pad' + pad.index + '/12') ? 0.21 : 0.55)) ||
        (i === 13 && z < -0.62)
      for (let i = 0; i < 16; i++) {
        const id = 'pad' + pad.index + '/' + i
        if (!pressed(i)) continue
        now.add(id)
        if (this.padLast.has(id)) continue
        this.padActivity = true
        if (i === 9) {
          this.navigate('pause')
          continue
        }
        if (this.live) {
          if (i === 12 && pad.buttons[6]?.pressed) continue
          if (padMapping[i] && (this.mode === 'duel' || !which))
            this.press(id, { side: s, cmd: padMapping[i] })
        } else {
          const nav = (
            { 0: 'ok', 1: 'back', 12: 'up', 13: 'down', 14: 'left', 15: 'right' } as Record<number, Nav>
          )[i]
          if (nav) this.navigate(nav)
        }
      }
    }
    for (const id of this.padLast) if (!now.has(id)) this.release(id)
    this.padLast = now
  }
  /** Which of these sides a person here is playing, and with what in their hands. */
  hands(seats: readonly Side[], touch: boolean): Hand[] {
    return seats.map((side) => {
      // The same seats poll() gives out: one controller in a duel is the guest's.
      const pad =
        this.mode === 'duel'
          ? this.pads[this.pads.length === 1 ? side - 1 : side]
          : this.padActivity
            ? this.pads[0]
            : undefined
      return { side, pad: pad ?? null, screen: touch && !pad && (this.mode !== 'duel' || side === 0) }
    })
  }
  take(side: Side) {
    const input = this.queue[side]
    this.queue[side] = idle()
    const stick = side === 0 ? this.stick : null
    const takeoff = input.jump ? input.x : null
    this.axes(side, input)
    if (stick?.lifted && input.dash) {
      input.jump = false
      input.z = 1
    } else if (takeoff !== null && (stick || this.padCount)) {
      // Accept a moving diagonal and a tap released between two rendered frames.
      input.x = Math.abs(input.x) > 0.22 ? Math.sign(input.x) : takeoff
    }
    return input
  }
  axes(side: Side, input: Input) {
    let x = 0,
      z = 0
    for (const p of this.held.values()) {
      if (side !== p.side) continue
      if (p.cmd === 'guard') input.block = true
      if (p.cmd === 'forward') x++
      if (p.cmd === 'back') x--
      if (p.cmd === 'up') z++
      if (p.cmd === 'down') z--
    }
    const stick = side === 0 ? this.stick : null
    const pad = this.padAxes[side]
    if (stick || pad.x || pad.z || x || z) {
      input.x = stick?.x ?? (pad.x || Math.sign(x))
      input.z = stick?.z ?? (pad.z || Math.sign(z))
    }
  }
}
