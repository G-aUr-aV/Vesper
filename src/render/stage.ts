import * as T from 'three/webgpu'
import { district } from './district'
import type { District } from './district'
import { Animator, apart, drawn, standing, poseTick } from './pose'
import { loadRole } from './model'
import type { Actor, Who } from './model'
import { Scaler } from './quality'
import type { Quality } from './quality'
import { Flares, isTurn } from './flares'
import { light } from './light'
import { short } from './contact'
import { lensing } from './finish'
import { evening } from './evening'
import { expression, speaking, vow } from './face'
import type { Drama } from '../drama'
import type { Gesture } from '../story'
import { fighterFiles } from '../ui/fighters'
import { throwOf } from '../orbit'
import { shouted } from '../shout'
import type { Shot } from '../orbit'
import { breeze } from './weather'
import type { Cue, Combatant } from '../sim/fight'
import { Fight, HP, delta } from '../sim/fight'
import {
  SLAM,
  star,
  counterpart,
  finales,
  identities,
  isAttack,
  moves,
  reaction,
  roster,
} from '../sim/moves'
import type { Identity } from '../sim/moves'

const { sin, cos, PI, max, min, exp } = Math
/** How far the camera walks around each signature when it is shown off, in radians. */
const stroll: Record<Identity, number> = {
  kaia: 0.12,
  elara: 0.8,
  rumi: 0.3,
  zuri: 0.8,
  veyra: 0.55,
  tara: 0.34,
  vesper: 0.5,
}
const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
function ease(a: number, b: number, t: number) {
  const u = clamp((t - a) / (b - a))
  return u * u * (3 - 2 * u)
}
const blend = (dt: number, damping: number) => 1 - exp(-Math.min(0.13, dt) * damping)

type Loss = (reason: string) => void
type Portrait = { actor: Actor; anim: Animator }
function software(gl: T.WebGPURenderer) {
  const backend = gl.backend as any
  if (backend.isWebGPUBackend) {
    const n = backend.device?.adapterInfo ?? backend.adapter?.info
    return n?.isFallbackAdapter === true || /swiftshader|llvmpipe/i.test(n?.description)
  }
  const webgl = gl.getContext() as WebGL2RenderingContext
  const ext = webgl.getExtension('WEBGL_debug_renderer_info')
  return !!ext && /swiftshader|llvmpipe/i.test(webgl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
}
// How many samples make one pixel. A phone's pixels are too small to need more
// than one, and its chip has better things to do.
const edges = (webgl: boolean, quality: Quality) =>
  quality === 'ultra' || (!webgl && quality !== 'speed' && !matchMedia('(pointer: coarse)').matches) ? 4 : 0
async function createGPU(canvas: HTMLCanvasElement, webgl: boolean) {
  const gl = new T.WebGPURenderer({
    canvas,
    // Edges are smoothed in a buffer of our own, before the glass.
    antialias: false,
    alpha: false,
    powerPreference: 'high-performance',
    forceWebGL: webgl,
  })
  // Art is already painted in display RGB. Writing these values directly
  // avoids a half-float color buffer and a final full-screen conversion.
  // Set this before context creation so WebGL can request native antialiasing.
  gl.outputColorSpace = T.LinearSRGBColorSpace
  await gl.init()
  gl.frameAutoUpdate = false
  return gl
}

const white = new T.Color(1, 1, 1)
// How long a last blow stays a drawing in ink before its word lands, in seconds.
const INK = 0.085
// How each of them stands for a fight card.
const stances: Record<Who, Gesture> = {
  kaia: 'hips',
  elara: 'folded',
  rumi: 'point',
  zuri: 'open',
  veyra: 'touch',
  tara: 'hips',
  vesper: 'rest',
}
// How far the camera steps in for each turn of a bout.
// What each of them does with her hands as she calls her ultimate. Whoever isn't
// here strikes the pose she's introduced with.
const calls: Partial<Record<Identity, Gesture>> = {
  kaia: 'point',
  elara: 'point',
  rumi: 'point',
  vesper: 'open',
}
const weight = { crumple: 1, surge: 0.6, burst: 0.55, rim: 0.7, armor: 0.4, slam: 0, dusk: 1.1, echo: 0.34 }
export class Stage {
  gl!: T.WebGPURenderer
  scene = new T.Scene()
  cam = new T.PerspectiveCamera(25, 1, 0.035, 196)
  env!: District
  scaler = new Scaler()
  // Cache once per visited fighter. Only two skeletons stay in the scene.
  private cast = new Map<Who, Portrait>()
  private doubles = new Map<Who, Portrait>()
  private resident = new Set<T.Texture[]>()
  private pending = new Map<Who, Promise<void>>()
  private active!: [Portrait, Portrait]
  pair!: Actor[]
  fx!: Flares
  backend = 'WebGL 2'
  width = 1
  height = 1
  aspect = 1
  density = 1
  reduced = false
  touch = false
  snapFrame = true
  time = 0
  outro = 0
  // How much of an entrance the camera is still showing.
  entrance = 0
  // How far the last blow has carried her off while time still stands.
  adrift = 0
  // How far each of them leans after the blow she has landed, in metres.
  into: [number, number] = [0, 0]
  landed: [boolean, boolean] = [false, false]
  // How far the winner has looked round after the last blow.
  round = 0
  aimX = 0
  aimY = 0
  mood = 0
  lastGame: Fight | null = null
  roundToken: Combatant | null = null
  hero: Who = 'kaia'
  view: { angle: number; target: number; tick: number; sequence: number } | null = null
  // A conversation, while one is playing.
  play: Drama | null = null
  // How bright the star is that follows the Arcade from place to place.
  watched = 0
  private cut = 0
  // Whose word is up, and on which half of the picture.
  private speaker: 0 | 1 = 0
  private way = 1
  /** Seconds into the card that comes before a match, while it's up. */
  card: number | null = null
  /** Somebody else's hand on the camera. It is shown the shot the game would take. */
  rig: ((shot: Readonly<Shot>, snap: boolean) => Shot | null) | null = null
  focus: Shot = { x: 0, z: 0, bearing: 0, height: 2.38, center: 0.945, elevation: 0.298 }
  target = new T.Vector3()
  private spot = new T.Vector3()
  lean = 0
  zoom = 0
  heave = 0
  sunk = 0
  // How far each of them stands out past her own ground, on an upright screen.
  reach: [number, number] = [0, 0]
  guard = { more: 0, along: 0, grip: 0 }
  // How far the lights are down, and how close the camera is on a knockout.
  gloom = 0
  // How hard the glass is still shaking from the last blow.
  private shock = 0
  drop = 0
  // Whose name is still to go up, if anybody's.
  private owed = -1
  // Whose fall it is watching.
  private fallen: 0 | 1 = 0
  /** Which set-up of the film the camera is on. A new one is a hard cut. */
  private take = ''
  // Seconds her close-up has been held, the stop of the blow included.
  private held = 0
  /** Seconds since the blow that ended it, and who landed it. */
  private blow = -1
  private posed = ['', '']
  /** Whether this knockout has already been spelled out behind the two of them. */
  spelled = false
  /** Before anything else: how long ago somebody knocked. Below zero, nobody has. */
  doorstep: number | null = null
  private victor = 0
  /** True while one of them has the picture to herself. */
  alone = false
  canvas: HTMLCanvasElement
  lost: Loss
  constructor(canvas: HTMLCanvasElement, lost: Loss) {
    this.canvas = canvas
    this.lost = lost
  }
  private loadOne(id: Who) {
    if (this.cast.has(id)) return Promise.resolve()
    const earlier = this.pending.get(id)
    if (earlier) return earlier
    const work = loadRole(id)
      .then((actor) => {
        this.cast.set(id, { actor, anim: new Animator(actor) })
      })
      .finally(() => this.pending.delete(id))
    this.pending.set(id, work)
    return work
  }
  ready(hero: Who, rival: Who) {
    return this.cast.has(hero) && this.cast.has(rival)
  }
  async prepare(hero: Who, rival: Who) {
    await Promise.all([this.loadOne(hero), this.loadOne(rival)])
  }
  async load(
    forceGL: boolean,
    quality: Quality,
    progress: (n: number) => void,
    hero: Who = 'kaia',
    rival: Who = counterpart(hero),
  ) {
    let progressValue = 0
    const tick = (amount: number) => {
      progressValue += amount
      progress(progressValue)
    }
    const [gl, env] = await Promise.all([
      createGPU(this.canvas, forceGL).then((g) => {
        tick(0.17)
        return g
      }),
      district(this.scene).then((d) => {
        tick(0.24)
        return d
      }),
      this.loadOne(hero).then(() => tick(0.18)),
      this.loadOne(rival).then(() => tick(0.18)),
    ])
    this.gl = gl
    this.backend = (gl.backend as any).isWebGPUBackend ? 'WebGPU' : 'WebGL 2'
    gl.onDeviceLost = (info: any) => this.lost(info?.message || 'Graphics context interrupted')
    this.scaler.start(software(gl), matchMedia('(pointer: coarse)').matches)
    this.scaler.set(quality)
    this.env = env
    if (!this.scaler.software) env.equip(gl, edges(forceGL, quality), this.scaler.portable ? 4 : 5)
    this.fx = new Flares(this.scene)
    this.arrange(hero, rival)
    this.setDetail(false)
    progress(0.82)
    // Prime the second rig, deck and impact art before input becomes live.
    this.aspect = this.cam.aspect = 16 / 9
    gl.setSize(320, 180, false)
    const rehearsal = new Fight({ hero, rival, mode: 'lab', difficulty: 'rival', seed: 1 })
    const spark: Cue = { event: 'hit', move: 'jab', side: 0, beat: 0 }
    // Compile the shared trail and impact batch.
    rehearsal.players[0].enter(roster[hero].moves.X)
    rehearsal.players[0].tick = moves[roster[hero].moves.X].start
    this.draw(rehearsal, 1, 0, [spark])
    // And everything that's put up behind them, so that no big moment begins
    // with a wait. The type has to be here before it's painted.
    await document.fonts?.load('400 96px Anton', 'KO').catch(() => {})
    this.card = 0.5
    this.draw(null, 1, 0)
    this.card = null
    this.env.drawing.show('rush')
    this.env.drawing.rush('K.O.', fighterFiles[hero].color, 0, 0, 0)
    this.env.render(gl, this.cam)
    lensing.ink.value = 1
    this.env.render(gl, this.cam)
    lensing.ink.value = 0
    this.env.drawing.show(null)
    this.env.drawing.cry('K.O.')
    this.env.drawing.aim(this.cam, 0.1)
    this.env.render(gl, this.cam)
    await (gl.backend as any).device?.queue.onSubmittedWorkDone()
    this.lastGame = null
    this.reset()
    this.resize()
    progress(0.89)
  }
  get resolution() {
    return this.gl.domElement.width + ' × ' + this.gl.domElement.height
  }
  get info() {
    return this.backend + (this.scaler.software ? ' · Software' : '') + ' · ' + this.resolution
  }
  arrange(id: Who, rival: Who = counterpart(id)) {
    const lead = this.cast.get(id)!
    let other = this.cast.get(rival)!
    if (id === rival) {
      let twin = this.doubles.get(id)
      if (!twin) {
        const actor = lead.actor.mirror()
        twin = { actor, anim: new Animator(actor) }
        this.doubles.set(id, twin)
      }
      other = twin
    }
    for (const member of this.pair ?? [])
      for (const part of [member.figure, ...member.floor]) part.removeFromParent()
    this.hero = id
    this.mood = 0
    this.active = [lead, other]
    this.pair = [lead.actor, other.actor]
    for (const { figure, floor } of this.pair) this.scene.add(figure, ...floor)
    // Each 2048px atlas with its mip levels takes ~21 MiB on the GPU, and her
    // expressions another 5.
    // Keep this pair plus one recent pick. Reuse the decoded image on
    // return, so streaming textures never requires a second download.
    for (const member of this.active) {
      const { paints } = this.cast.get(member.actor.id)!.actor
      this.resident.delete(paints)
      this.resident.add(paints)
    }
    while (this.resident.size > 3) {
      const paints = this.resident.values().next().value!
      this.resident.delete(paints)
      for (const paint of paints) {
        paint.dispose()
        paint.needsUpdate = true
      }
    }
    this.reset()
  }
  reset() {
    for (const obj of this.active) obj.anim.reset()
    this.fx.reset()
    this.outro = this.entrance = this.gloom = this.drop = this.shock = this.adrift = 0
    this.owed = -1
    this.into = [0, 0]
    this.round = 0
    this.blow = -1
    this.take = ''
    this.spelled = false
    this.env.drawing.cry('')
    light.dim.value = 1
    evening.hour.value = light.night.value = 0
    this.snapFrame = true
    this.roundToken = null
  }
  setQuality(mode: Quality) {
    this.scaler.set(mode)
    this.resize()
  }
  setDetail(closeup: boolean) {
    const tier = this.scaler.tier
    // A title close-up has one fighter. Spend that
    // headroom on clean silhouettes before returning to the match budget.
    const level = closeup ? (tier >= 2 ? 2 : 1) : tier === 0 ? 0 : tier <= 2 ? 1 : 2
    for (const a of this.pair) a.detail(level)
  }
  resize() {
    this.width = this.canvas.clientWidth || innerWidth
    this.height = this.canvas.clientHeight || innerHeight
    if (Math.abs(this.aspect - this.width / this.height) > 0.001) this.snapFrame = true
    this.aspect = this.width / this.height
    this.cam.aspect = this.aspect
    const { width, height } = this.scaler.fit(this.width, this.height, window.devicePixelRatio || 1)
    this.density = width / this.width
    this.setDetail(!this.lastGame)
    if (this.canvas.width !== width || this.canvas.height !== height) this.gl.setSize(width, height, false)
    this.cam.updateProjectionMatrix()
  }
  // How loud a side is speaking right now. Set by the game.
  voice: (side: number) => number = () => 0
  // The angle from one pair of eyes to the other, in degrees. Positive looks
  // down. Both heads are where the last picture left them.
  private sight(i: 0 | 1) {
    const from = this.pair[i].bones.Head.matrixWorld.elements,
      to = this.pair[1 - i].bones.Head.matrixWorld.elements
    const across = Math.hypot(to[12] - from[12], to[14] - from[14])
    return (Math.atan2(from[13] - to[13], max(0.5, across)) * 180) / PI
  }
  // The middle of her head above the boards. Nothing until it has been drawn once.
  private brow(i: number) {
    const m = this.pair[i].bones.Head.matrixWorld.elements
    return m[13] > 0.3 ? m[13] + 0.1 * m[5] + 0.03 * m[9] : undefined
  }
  point(x: number, y: number) {
    this.aimX = x
    this.aimY = y
  }
  menu(dt: number) {
    const actor = this.pair[0],
      k = actor.id === 'kaia'
    this.pair[1].figure.visible = false
    this.env.deck.visible = false
    actor.figure.visible = true
    const compact = this.aspect < 0.93
    const narrow = this.aspect < 0.68
    const frame = compact ? (narrow ? 1.29 : 1.14) : 0.944
    this.mood += dt
    const t = this.time
    const drift = this.reduced ? 0 : sin(t * 0.45)
    const turn = this.reduced ? 0 : 1 - ease(0, 0.52, this.mood)
    const yaw =
      { kaia: -0.163, elara: 0.56, rumi: 0.36, zuri: -0.26, veyra: 0.43, tara: -0.21, vesper: 0.3 }[
        actor.id
      ] +
      (this.reduced ? 0 : 0.055 * drift + 0.054 * this.aimX) +
      turn * 0.41
    const actorX = compact ? (narrow ? 0.046 : 0.086) : min(0.42, 0.197 * this.aspect)
    // Room for a cloud of curls, and for a low hand over the cards.
    const lift = actor.id === 'zuri' ? 0.066 : actor.id === 'veyra' && !compact ? -0.05 : 0
    const targetY = (compact ? (narrow ? 1.291 : 1.205) : 1.318) + lift
    const bearing = k || actor.id === 'zuri' || actor.id === 'tara' ? -0.149 : 2.987
    const look = bearing + 0.038 * drift
    // Menu camera and fighter share a radial reference, leaving the
    // sunset in the composition as the camera takes a slow tracking shot.
    const side = (actorX + turn * 0.13) * frame
    actor.figure.rotation.set(0, yaw - look, 0)
    actor.figure.scale.setScalar(1)
    actor.figure.position.set(side * cos(look), 0, side * sin(look))
    // Rooftop wind, across the picture and toward the title. A tied tail needs
    // more of it than loose hair before it shows past a shoulder.
    const wind = k ? 34 : actor.id === 'tara' ? 11 : 15
    this.active[0].anim.wind.set(-cos(look), 0.12, -sin(look)).multiplyScalar(wind)
    this.active[0].anim.apply(
      { ...standing(t), action: 'show', turn: (k || yaw < 0 ? 5 : -14) + this.aimX * 3 },
      dt,
    )
    actor.wear(expression(actor.id, { action: 'show', tick: 0, clock: t }))
    this.lens(
      {
        x: 0,
        z: 0,
        bearing: look,
        height: frame + turn * 0.059,
        center: targetY,
        elevation: 0.03 + 0.015 * drift + this.aimY * 0.021,
      },
      0,
    )
    this.env.update(this.pair, this.scaler.tier, dt, this.reduced)
    this.fx.update(this.pair, this.cam, dt, this.scaler.tier > 0, null, this.reduced)
  }
  inspect(on: boolean) {
    this.view = on ? { angle: 0, target: 0, tick: Infinity, sequence: 0 } : null
    this.reset()
  }
  previewMove() {
    if (!this.view) return
    this.view.tick = 0
    this.view.sequence++
    this.fx.reset()
  }
  // Orbit about the real rig. The same authored pose, ribbons and shadows
  // as a match are sampled at half speed for the signature demonstration.
  profile(dt: number) {
    const view = this.view!,
      actor = this.pair[0]
    const k = actor.id === 'kaia'
    const art = roster[actor.id].moves.X
    const tall = this.aspect < 0.93
    const base = k ? -0.18 : 2.976
    view.angle = lerp(view.angle, view.target, this.reduced ? 1 : blend(dt, 22))
    const active = view.tick < moves[art].end
    // The camera walks around a signature, so the limb that lands is seen whole
    // and not end on.
    const walk = active && !this.reduced ? sin((PI * view.tick) / moves[art].end) : 0
    const bearing = base + view.angle + walk * stroll[actor.id]
    const height =
      (tall ? max(3.96, 1.94 / this.aspect) : max(this.height < 540 ? 2.45 : 2.32, 2.84 / this.aspect)) *
      (1 + walk * 0.1)
    const offset = tall ? 0 : min(1.38, height * this.aspect * 0.225) * (1 - walk * 0.34)
    const center = tall ? 0.94 - height * 0.21 : this.height < 540 ? 0.764 : 0.808
    // Rumi's working guard covers her face. Here she lowers it for company.
    const action = active ? art : actor.id === 'rumi' ? 'show' : 'ready'
    const tick = active ? view.tick : 0
    this.env.deck.visible = true
    this.pair[1].figure.visible = false
    actor.figure.visible = true
    actor.figure.position.set(0, 0, 0)
    actor.figure.scale.setScalar(1)
    actor.figure.rotation.set(0, (k ? 0.535 : 0.072) - base, 0)
    this.active[0].anim.wind.set(-cos(base), 0.12, -sin(base)).multiplyScalar(12)
    this.active[0].anim.apply(
      { ...standing(this.time), action, tick, gap: 1.17, faced: true },
      dt * (active ? 0.5 : 1),
    )
    actor.wear(expression(actor.id, { action, tick, clock: this.time }))
    this.lens(
      { x: -offset * cos(bearing), z: -offset * sin(bearing), height, center, elevation: 0.24, bearing },
      0,
    )
    this.env.update(this.pair, this.scaler.tier, dt, this.reduced)
    this.fx.update(
      this.pair,
      this.cam,
      dt * (active ? 0.5 : 1),
      this.scaler.tier > 0,
      [{ action, tick, count: view.sequence, flow: 0, surging: false }],
      this.reduced,
    )
    view.tick += dt * 30
  }
  // Two people a step apart, and a camera that cuts between them. Everything
  // they do comes from the same rig, lights and wind as a fight.
  act(play: Drama, dt: number) {
    const { shot, focus, held, cast } = play
    const sky = shot === 'sky'
    const moved = this.cut !== play.cuts
    this.cut = play.cuts
    this.env.deck.visible = !sky
    evening.omen.value = play.omen
    breeze(this.env.current, this.active[0].anim.wind)
    this.active[1].anim.wind.copy(this.active[0].anim.wind)
    // Close enough to touch gloves.
    const room = 0.685
    for (const i of [0, 1] as const) {
      const { actor, anim } = this.active[i]
      const { figure } = actor
      const she = cast[i],
        side = i ? -1 : 1,
        clock = this.time + i * 1.7,
        tick = she.since * 60
      figure.visible = !sky
      figure.position.set(-side * room, 0, 0)
      figure.rotation.set(0, (side * PI) / 2, 0)
      figure.scale.set(side, 1, 1)
      const talk = i === play.speaker ? min(1, she.loud * 2.4) : 0
      anim.apply(
        {
          ...standing(clock),
          gap: 2,
          ...(she.pose === 'arrive'
            ? // Down out of the sky, in her own time.
              { action: 'intro' as const, tick: min(72, tick * 0.42) }
            : she.pose === 'ready'
              ? { action: 'ready' as const, tick, gesture: she.pose }
              : { action: 'show' as const, tick, gesture: she.pose, talk: this.reduced ? 0 : talk }),
          sight: this.sight(i),
        },
        dt,
        sky,
      )
      actor.wear(speaking(actor.id, she.face, she.loud, clock))
    }
    const upright = this.aspect < 0.93
    const ratio = this.aspect
    const turn = focus ? 1 : -1
    // A slow push in over the length of a line, and never the same way twice.
    const push = this.reduced ? 0 : 1 - exp(-held * 0.3)
    const way = play.cuts % 2 ? 1 : -1
    const head = this.pair[focus].bones.Head.matrixWorld.elements
    const near = -turn * -room
    const frame: Shot = { x: 0, z: 0, bearing: 0, height: 2.3, center: 1, elevation: 0.05 }
    // The words sit across the foot of the picture, so nobody's chin does.
    const sink = upright ? 0.17 : 0.09
    switch (shot) {
      case 'sky':
        frame.bearing = 0.09 * way * push
        frame.height = 2
        break
      case 'near':
        frame.x = near + (upright ? 0 : 0.11 * -turn)
        frame.bearing = turn * (0.83 + 0.05 * push)
        frame.height = (upright ? 0.9 : 0.66) * (1 - 0.06 * push)
        frame.center = head[13] + 0.03 - sink * frame.height
        frame.elevation = -0.035
        break
      case 'over':
        // The evening star's shoulder is a great deal of shoulder.
        frame.x = near + (upright ? 0.03 : cast[1 - focus].id === star ? 0.02 : 0.17) * -turn
        frame.bearing = turn * (1.13 - 0.04 * push)
        frame.height = (upright ? 1.45 : 1.16) * (1 - 0.04 * push)
        frame.center = head[13] - 0.02 - sink * frame.height
        frame.elevation = 0.11
        break
      case 'low':
        frame.x = near + (upright ? 0 : 0.2 * -turn)
        frame.bearing = turn * (0.66 - 0.06 * push)
        frame.height = (upright ? 1.95 : 1.5) * (1 - 0.05 * push)
        frame.center = 1.31 - sink * frame.height
        frame.elevation = -0.62
        break
      case 'two':
        frame.bearing = upright ? 0.72 * way : 0.05 * way * (1 + push)
        frame.height = upright ? 1.66 / ratio / 1.02 : max(1.42, 1.9 / ratio) * (1 - 0.05 * push)
        frame.center = 1.37 - sink * frame.height
        frame.elevation = 0.02
        break
      default:
        frame.bearing = (upright ? 0.66 : 0.34) * way + 0.07 * push * way
        frame.height = (upright ? 1.86 / ratio : max(2.5, 2.3 / ratio)) * (1.03 - 0.06 * push)
        frame.center = 1.02 - sink * 0.6 * frame.height
        frame.elevation = 0.16
    }
    if (moved || this.snapFrame) Object.assign(this.focus, frame)
    else {
      const k = blend(dt, 9)
      for (const key of ['x', 'z', 'bearing', 'height', 'center', 'elevation'] as const)
        this.focus[key] = lerp(this.focus[key], frame[key], k)
    }
    this.snapFrame = false
    this.lens(this.focus, 0)
    const faces = this.pair.map((who) => who.bones.Head.matrixWorld)
    this.env.frame(this.cam, 1, faces[0], faces[1])
    this.env.update(this.pair, this.scaler.tier, dt, this.reduced)
    this.fx.update(this.pair, this.cam, dt, this.scaler.tier > 0, null, this.reduced)
  }
  /** A remark is up in the sky beside one of them. */
  get calling() {
    return this.env.drawing.calling
  }
  /** Whether the last blow is still hanging in the air, with nothing behind it but lines. */
  get burst() {
    return this.blow >= 0
  }
  // Her back, the whole evening in front of her, and then her eyes.
  private wait(dt: number) {
    const [{ actor, anim }] = this.active
    const { figure } = actor
    const { drawing } = this.env
    const upright = this.aspect < 0.93
    const t = (this.doorstep! += this.doorstep! < 0 ? 0 : dt)
    this.pair[1].figure.visible = false
    figure.visible = true
    figure.scale.setScalar(1)
    figure.position.set(0, 0, 0)
    this.env.deck.visible = true
    const roused = t >= 0
    const bearing = ['kaia', 'zuri', 'tara'].includes(actor.id) ? -0.149 : 2.987
    const look = bearing + (this.reduced ? 0 : 0.05 * sin(this.time * 0.16))
    figure.rotation.set(0, roused ? 0 : PI - look + 0.34, 0)
    // The wind comes off the water and past her, so everything loose streams.
    anim.wind.set(-cos(look), 0.1, -sin(look)).multiplyScalar(actor.id === 'kaia' ? 30 : 15)
    anim.apply(
      roused
        ? { ...standing(this.time), action: 'show' }
        : { ...standing(this.time), action: 'show', gesture: 'hips', tick: 60 },
      dt,
      roused && t <= dt,
    )
    actor.wear(expression(actor.id, { action: roused ? 'intro' : 'show', tick: 40, clock: this.time }))
    if (roused) {
      figure.updateMatrixWorld(true)
      const at = actor.bones.Head.matrixWorld.elements
      const k = clamp(t / 0.7)
      drawing.show('rush')
      drawing.rush(
        roster[actor.id].name.toUpperCase(),
        fighterFiles[actor.id].color,
        0,
        0,
        0.7 - t * 1.2,
        1.3,
      )
      this.lens(
        {
          x: at[12] + at[4] * 0.06,
          z: at[14] + at[6] * 0.06,
          center: at[13] + at[5] * 0.075,
          height: (upright ? 0.6 : 0.35) * (1 - 0.14 * (1 - (1 - k) ** 3)),
          elevation: -0.02,
          bearing: 0.36 - 0.09 * k,
          roll: 0.1,
        },
        0,
      )
    } else {
      drawing.show(null)
      const height = upright ? 3.5 : 2.95
      this.lens(
        {
          x: 0,
          z: 0,
          bearing: look,
          height,
          center: height * (upright ? 0.4 : 0.44),
          elevation: -0.5,
        },
        0,
      )
    }
    this.env.update(this.pair, this.scaler.tier, dt, this.reduced)
    this.fx.update(this.pair, this.cam, dt, this.scaler.tier > 0, null, this.reduced)
  }
  // The two of them, side by side and larger than life, on a card cut down the
  // middle. Held upright, one stands over the other.
  private present(dt: number) {
    const t = (this.card! += dt)
    const { drawing } = this.env
    const upright = this.aspect < 0.93
    const quick = (from: number, long: number) => 1 - (1 - clamp((t - from) / long)) ** 4
    const names = this.pair.map((she) => roster[she.id].name.toUpperCase()) as [string, string]
    const colors = this.pair.map((she) => fighterFiles[she.id].color) as [string, string]
    // Against herself, one of them fights under a paler flag.
    if (this.pair[0].id === this.pair[1].id) colors[1] = '#b9a9d6'
    drawing.show('card')
    drawing.card(names, colors)
    // The second half comes down like a gate, and the edges strike a light.
    const shut = quick(0.06, 0.34)
    const strike = exp(-max(0, t - 0.3) * 4.5) * (t > 0.3 ? 1 : 0)
    if (upright) drawing.open(0.3, -1, (1 - shut) * 1.1, strike)
    else drawing.open(1, -0.24, (1 - shut) * this.aspect, strike)
    light.dim.value = 1
    breeze(this.env.current, this.active[0].anim.wind)
    this.active[1].anim.wind.copy(this.active[0].anim.wind)
    const height = upright ? 2.5 : max(1.16, 1.8 / this.aspect)
    const level = upright ? 1.3 : 1.44 - height * 0.06
    const back = height * throwOf
    for (const i of [0, 1] as const) {
      const { actor, anim } = this.active[i]
      const { figure } = actor
      const side = i ? 1 : -1
      const clock = this.time + i * 1.7
      // She steps in fast and then never quite stops.
      const far = (1 - quick(0.02 + i * 0.1, 0.5)) * 1.9 - 0.03 * t
      // Nearer the lens she'd look larger, so she's made that much smaller.
      const depth = i ? (upright ? 0.9 : 0.36) : 0
      const near = (back - depth) / back
      figure.visible = true
      figure.scale.set(-side * near, near, near)
      figure.position.set(
        side * (upright ? 0.2 + far * 0.7 : 0.245 * height * this.aspect + far) * near,
        level * (1 - near) + (upright ? (i ? -0.72 : 0.56) * near : 0),
        depth,
      )
      figure.rotation.set(0, -side * 0.5, 0)
      const pose = stances[actor.id]
      anim.apply(
        pose === 'ready'
          ? { ...standing(clock), action: 'ready', tick: 30 }
          : { ...standing(clock), action: 'show', gesture: pose, tick: 30 + t * 60 },
        dt,
        t <= dt,
      )
      actor.wear(expression(actor.id, { action: 'intro', tick: 40, clock }))
    }
    this.lens({ x: 0, z: 0, bearing: 0, height, center: level, elevation: -0.1 }, 0)
    drawing.aim(this.cam, dt, back - (upright ? 0.5 : 0.2))
    this.env.update(this.pair, this.scaler.tier, dt, this.reduced)
    this.fx.update(this.pair, this.cam, dt, this.scaler.tier > 0, null, this.reduced)
  }
  // How far out and how high her head and hair reach, for a word that has to
  // find a place beside them.
  private spoken() {
    const at = this.spot
    const { bones, id } = this.pair[this.speaker]
    // Zuri's hair stands on top of her head, and is most of her hat size.
    const puff = id === 'zuri'
    let out = 0,
      head = 0,
      top = 0
    for (const name of ['Head', 'Tail0', 'Tail1', 'Tail2']) {
      if (!bones[name]) continue
      at.setFromMatrixPosition(bones[name].matrixWorld)
      if (name === 'Head') at.y += puff ? 0.2 : 0.12
      const wide = name === 'Head' ? (puff ? 0.18 : 0.13) : 0.06
      const scale = this.cam.projectionMatrix.elements[5] / 2 / at.distanceTo(this.cam.position)
      at.project(this.cam)
      out = max(out, (this.way * at.x * this.cam.aspect) / 2 + wide * scale)
      top = max(top, at.y / 2 + wide * scale)
      if (name === 'Head') head = out
    }
    return { out, head, top }
  }
  position(p: Combatant, alpha: number, g: Fight, dt: number) {
    const s = drawn(p, g.freeze, alpha)
    const { actor, anim } = this.active[p.side]
    const { figure } = actor
    const prev = p.prev
    const x = lerp(prev.x, p.x, s),
      z = lerp(prev.z, p.z, s)
    const yaw = prev.yaw + s * delta(prev.yaw, p.yaw)
    const tick = poseTick(p.action, p.tick, prev.action, prev.tick, s)
    const clock = (g.beat + s - 1) / 60 + p.clockOffset + this.outro
    const airborne = lerp(prev.height, p.height, s)
    figure.position.set(x, airborne, z)
    // Hit stop. The struck body rattles on the spot while the ring holds its
    // breath, and a guarded one only shudders.
    if (g.freeze > 0 && !this.reduced && p.tick === 0) {
      const held =
        p.action === 'block' ? 0.006 : p.beaten || p.action === 'stagger' ? 0.011 + 0.021 * p.impact : 0
      const sway = held * (g.freeze % 2 ? 1 : -1) * min(1, g.freeze / 5)
      figure.position.x += sway * sin(p.yaw)
      figure.position.z += sway * cos(p.yaw)
    }
    figure.visible = true
    figure.rotation.set(0, yaw, 0)
    figure.scale.set(p.facing, 1, 1)
    const win = g.result === p.side && g.phase !== 'fight' && !this.reduced
    breeze(this.env.current, anim.wind)
    // An ultimate opens on a follow-through, an arm or a whole cartwheel in front
    // of her face. Its two portraits are posed instead: her guard, then her call.
    const seq = g.sequence
    const call =
      this.reduced || seq?.kind !== 'ultimate' || seq.side !== p.side || seq.stage >= 0
        ? ''
        : seq.tick + s < 9.5 && p.id !== 'rumi'
          ? 'eyes'
          : 'call'
    const turned = call !== this.posed[p.side]
    this.posed[p.side] = call
    anim.apply(
      {
        // Her stance keeps its own time, and half of it is hands. The portrait
        // always opens on the same beat, the one that leaves her face clear.
        clock: call ? (seq!.tick + s) / 60 - 0.15 : clock,
        action: call === 'call' ? 'show' : call ? 'ready' : p.action,
        gesture: call === 'call' ? calls[p.id] : undefined,
        tick: call
          ? 60 + seq!.tick + s
          : p.action === 'intro' && g.limit > 120
            ? max(0, tick - (p.side ? 56 : 0))
            : tick,
        height: airborne,
        airTime: p.airTime >= prev.airTime ? lerp(prev.airTime, p.airTime, s) : p.airTime,
        jumpDrive: p.airForward,
        dashForward: p.dashX,
        dashSide: p.dashZ,
        walk: lerp(prev.walk, p.walk, s),
        forward: lerp(prev.forward, p.forward, s),
        lateral: lerp(prev.lateral, p.lateral, s),
        damage: p.damage,
        variation: p.variation,
        lowHit: p.lowHit,
        dazed: g.sequence?.kind === 'ultimate' && g.sequence.side !== p.side,
        reaction: p.reaction,
        impact: p.impact,
        // A heel that comes down on somebody goes on pressing through the stop.
        stopped: g.freeze > 0 && (p.tick === 0 || (p.action === 'axe' && g.players[1 - p.side].beaten)),
        walled: p.walled,
        felled: p.felled,
        juggle: p.juggle,
        strung: clamp((g.players[1 - p.side].hits - 1) / 4),
        gap: apart(g, alpha),
        defended: g.players[1 - p.side].guarding,
        guardLow: p.guardLow,
        turn: win ? -20 * ease(40, 100, g.elapsed) : 0,
        sight: this.sight(p.side),
        brow: this.brow(1 - p.side),
        into: this.follow(g, p.side, dt),
        glance: this.glance(g, p.side, dt),
      },
      dt,
      turned,
    )
    const over = g.phase === 'finish' || g.phase === 'result'
    actor.wear(
      call === 'eyes'
        ? vow(actor.id, this.held)
        : expression(actor.id, {
            action: call ? 'burst' : p.action,
            tick,
            clock,
            reaction: p.reaction,
            impact: p.impact,
            damage: p.damage,
            felled: p.felled,
            health: p.health / HP,
            since: g.elapsed,
            outcome: !over ? undefined : g.result === null ? 'drawn' : g.result === p.side ? 'won' : 'lost',
            voice: this.voice(p.side),
          }),
    )
  }
  // A head that has been hit is gone before the fist has finished. She leans into
  // the blow after it, so that while the ring is stopped the two of them touch.
  private follow(g: Fight, side: 0 | 1, dt: number) {
    const p = g.players[side],
      q = g.players[1 - side]
    const landed =
      isAttack(p.action) &&
      p.tick >= moves[p.action].start &&
      !p.airborne &&
      (q.beaten || q.action === 'fall') &&
      (q.tick === 0 || q.action === 'fall') &&
      (g.freeze > 0 || (this.blow >= 0 && this.blow < 2 * INK))
    const was = this.into[side]
    // The picture it lands in is drawn to touch already.
    const stay = this.landed[side]
    this.landed[side] = landed
    if (!landed || !isAttack(p.action)) {
      // A swing that started too close would go in one side of her and out the
      // other. Hold it back, so that it arrives where it's going to land.
      let back = 0
      const lands = isAttack(p.action) && !p.airborne ? reaction(p.action) : 'legs'
      if (isAttack(p.action) && lands !== 'legs' && !q.airborne && q.action !== 'fall') {
        const left = moves[p.action].start - p.tick
        if (left > -1 && left < 7)
          back = clamp(was + short(this.pair[side], this.pair[1 - side], p.action, lands) + 0.07, -0.16, 0)
      }
      return (this.into[side] = lerp(was, back, blend(dt, back < was ? 60 : 9)))
    }
    if (!stay) return was
    const gap = short(this.pair[side], this.pair[1 - side], p.action, q.reaction)
    const most = q.action === 'fall' || this.blow >= 0 ? 0.3 : 0.05 + 0.12 * q.impact
    return (this.into[side] = lerp(was, clamp(was + gap, -0.1, most), blend(dt, 42)))
  }
  // The blow that won it often leaves her face turned away. Once it has landed she
  // looks round, far enough to be seen winning.
  private glance(g: Fight, side: 0 | 1, dt: number) {
    if (g.result !== side) return 0
    const won = g.phase === 'finish' && g.finishKO && (this.blow < 0 || this.blow > INK)
    return (this.round = won ? lerp(this.round, 1, blend(dt, 11)) : 0)
  }
  // The blow that ends it stops the clock while they still touch, and two bodies
  // print as one. She leaves it a little before the match does, and the match
  // catches up with her.
  private part(g: Fight, dt: number) {
    const lost = g.phase !== 'fight' && g.finishKO && g.result !== null ? g.players[1 - g.result] : null
    if (!lost || lost.felled) {
      this.adrift = 0
      return
    }
    const { position: her } = this.pair[lost.side].figure,
      { position: by } = this.pair[1 - lost.side].figure
    const dx = her.x - by.x,
      dz = her.z - by.z
    const gap = Math.hypot(dx, dz) || 1
    const struck = this.blow < 0 || this.blow > INK
    if (!struck) this.adrift = 0
    else if (g.freeze) this.adrift = min(max(0, 1.12 - gap), this.adrift + dt * 2.6)
    her.x += (dx / gap) * this.adrift
    her.z += (dz / gap) * this.adrift
  }
  // A falling fighter can extend well past her root. Track only the
  // outward displacement and lead the camera's damping by a few ticks.
  private clearance(i: 0 | 1, p: Combatant, bearing: number) {
    // An upright screen has no room for a shove to outrun the camera. Open up
    // for where the slide will end, as soon as it starts.
    if (p.action === 'hurt' && this.aspect < 0.93) return 2.4 * Math.hypot(p.pushX, p.pushZ)
    if (p.action !== 'down' && p.action !== 'tumble' && p.action !== 'fall' && p.action !== 'stagger')
      return 0
    const actor = this.pair[i]
    const root = actor.figure.position
    const head = actor.bones.Head.matrixWorld.elements
    const outward = (i ? -1 : 1) * ((root.x - head[12]) * cos(bearing) + (root.z - head[14]) * sin(bearing))
    return max(0, outward - 0.15) + 2.4 * Math.hypot(p.pushX, p.pushZ)
  }
  // An upright screen is barely wider than the two of them. Whatever swings
  // out past her own ground, a crown in a handstand or a heel in a stagger,
  // opens the picture at once, and the picture takes its time closing again.
  private spread(i: 0 | 1, bearing: number, dt: number, snap: boolean) {
    const { figure, bones, id } = this.pair[i]
    const root = figure.position
    const turn = i ? 1 : -1
    // The evening star wears a crown a head wide, and a mantle behind it.
    const crown = id === star ? 0.42 : 0.19
    const out = (bone: 'Head' | 'LFoot' | 'RFoot') => {
      const m = bones[bone].matrixWorld.elements
      return turn * ((m[12] - root.x) * cos(bearing) + (m[14] - root.z) * sin(bearing))
    }
    const past = max(0, max(out('Head') + crown, out('LFoot') + 0.08, out('RFoot') + 0.08) - 0.56)
    const was = this.reach[i]
    return (this.reach[i] = snap ? 0 : lerp(was, past, blend(dt, past > was ? 15 : 2.1)))
  }
  // Lean the camera with a blow, and step in for the ones that matter.
  private press(p: Combatant, push: number, close: number) {
    if (this.reduced) return
    this.lean = clamp(this.lean + p.facing * push, -1.3, 1.3)
    this.zoom = max(this.zoom, close)
  }
  // The name of whoever won, across the sky.
  private sign(game: Fight, side: number) {
    const { id } = game.players[side]
    this.env.drawing.cry(roster[id].name.toUpperCase(), fighterFiles[id].color, true)
  }
  // Send a ring out through the painting behind a blow.
  private stir(side: number, power: number, low = false) {
    if (this.reduced || power <= 0.12) return
    const [a, b] = this.pair.map((actor) => actor.figure.position)
    const k = low ? side : 0.5
    this.env.stir(lerp(a.x, b.x, k), low ? 0.1 : 1.15, lerp(a.z, b.z, k), power, this.cam)
    if (!low) this.shock = max(this.shock, min(1.2, power * 0.9) - 0.2)
  }
  // Lower the lights on the sky and the boards, never on the fighters, while a
  // signature winds up and while the last blow of a round hangs in the air.
  private lights(game: Fight, dt: number) {
    let low = 0
    if (!this.reduced) {
      for (const p of game.players)
        if (isAttack(p.action) && moves[p.action].special) {
          const { start } = moves[p.action]
          low = max(low, 0.52 * ease(0, 7, p.tick) * (1 - ease(start + 3, start + 17, p.tick)))
        }
      const seq = game.sequence
      // Her own finale brings the night instead.
      if (seq?.kind === 'ultimate')
        low = max(low, (game.players[seq.side].id === star ? 0.22 : 0.4) * ease(0, 7, seq.tick))
      if (game.phase === 'finish' && game.finishKO) low = max(low, 0.6 * (1 - ease(2, 20, game.elapsed)))
    }
    // Once the evening star puts the sky out, it stays out until the round ends.
    const dark =
      game.phase === 'fight' &&
      game.players.some((p) => p.id === star && (p.flow || game.sequence?.side === p.side))
    if (dark) low = max(low, 0.12)
    evening.hour.value = lerp(evening.hour.value, dark ? 1 : 0, blend(dt, dark ? 4 : 1.6))
    light.night.value = evening.hour.value < 0.004 ? 0 : evening.hour.value
    this.gloom = lerp(this.gloom, low, blend(dt, low > this.gloom ? 27 : 6))
    light.dim.value = 1 - this.gloom
  }
  track(game: Fight, s: number, dt: number, snap: boolean) {
    const [a, b] = this.pair.map((actor, i) => {
      const p = game.players[i]
      return p.action === 'roll' ? p : actor.figure.position
    })
    // A roll away is quicker than the damping. Open up for where it will end.
    const back = max(
      ...game.players.map((p) => (p.action === 'roll' ? -0.6 * p.dashX * (1 - ease(0, 20, p.tick)) : 0)),
    )
    const span = Math.hypot(a.x - b.x, a.z - b.z) + back
    const ratio = this.aspect
    const portrait = ratio < 0.93
    const thumbRoom = this.touch && ratio > 1
    const space = portrait
      ? max(3.29, (span + 1.22) / ratio)
      : thumbRoom
        ? max(2.47, (span * 1.08 + 1.68) / (ratio * clamp(0.665 + (ratio - 1.75) * 0.14, 0.641, 0.83)))
        : max(game.lab ? 2.319 : 2.215, (0.1 + span) * 0.225 + 1.892, (span + 1.387) / ratio)
    const load = this.reduced || game.phase !== 'intro' ? 0 : 1 - ease(4, game.limit - 18, game.elapsed)
    const ending = game.phase === 'finish' || game.phase === 'result'
    const victory = ending && game.result !== null && !this.reduced ? ease(53, 140, game.elapsed) : 0
    const end = ending && !this.reduced ? 1 - ease(20, 77, game.elapsed) : 0
    const winner = game.result === 0 ? a : b
    let signature = 0,
      moonfall = 0,
      wheel = 0,
      call = 0,
      direction = 1
    if (!this.reduced)
      for (const p of game.players) {
        if (isAttack(p.action) && moves[p.action].special) {
          signature = ease(0, 17, p.tick) * (1 - ease(28, 48, p.tick))
          if (p.action === 'wheel') moonfall = signature
          if (p.action === 'nightfall') call = ease(0, 13, p.tick) * (1 - ease(21, 32, p.tick))
          if (p.action === 'sunwheel') wheel = ease(0, 13, p.tick) * (1 - ease(29, 47, p.tick))
          direction = p.facing
        }
      }
    let bearing =
      PI * 0.5 - lerp(game.previousBearing, game.bearing, s) + load * 0.442 + signature * 0.176 * direction
    // Lead the takeoff slightly and leave space above the highest head. Never
    // couple the horizontal framing to a fighter's height above the floor.
    const rise = max(...game.players.map((p) => p.height + max(0, p.velocity) * 2.1))
    const lift = max(0, rise - 0.031) * (1 - victory)
    let height =
      space +
      lift * (portrait ? 0.35 : 1.076) +
      load * 0.47 -
      signature * 0.194 +
      moonfall * 0.097 +
      call * 0.52 +
      wheel * (portrait ? 0 : 0.46) -
      end * 0.164
    // A wide frame has the room, until a signature throws a body to its edge.
    const thrown =
      game.phase === 'finish' ? game.finishKO : game.phase === 'fight' && game.players.some((p) => p.felled)
    const wide = thrown ? 0.8 * (1 - victory) : 0
    const need = portrait ? 1 : wide
    let left = need && need * this.clearance(0, game.players[0], bearing)
    let right = need && need * this.clearance(1, game.players[1], bearing)
    if (portrait && game.phase !== 'intro') {
      left = max(left, this.spread(0, bearing, dt, snap) * (1 - victory))
      right = max(right, this.spread(1, bearing, dt, snap) * (1 - victory))
    }
    height += (left + right) / ratio
    let center =
      0.968 +
      (portrait
        ? (this.touch ? -0.087 : -0.025) * height
        : thumbRoom
          ? -0.052 * height
          : game.lab
            ? -0.053
            : 0)
    // Allow for Moonfall's jump and Sunwheel's handstand in the rig,
    // independently of simulated height. Keep the foot out of the HUD.
    center +=
      lift * (portrait ? 0.36 : 0.508) +
      moonfall * 0.082 +
      call * 0.27 +
      wheel * (thumbRoom ? 0.134 : 0.058)
    let elevation = 0.227 + 1.375 * load - 0.446 * signature - 0.17 * end
    // Held upright, two people far apart take a lot of backing off, out past
    // the rim. Climb on the way, to keep boards below them and not its wall.
    if (portrait) elevation += 0.3 * max(0, height - 4.3)
    const x = (a.x + b.x) * 0.5,
      z = (a.z + b.z) * 0.5
    const v = game.result === 0 ? 1 : -1
    bearing -= victory * v * 1.18
    elevation = lerp(elevation, 0.075, victory)
    const winning = game.result != null ? game.players[game.result].id : null
    const raised = winning === 'rumi' || winning === 'zuri'
    const near = thumbRoom ? 1.5 : 1.42
    center = lerp(center, portrait ? 1.05 : raised ? 1.33 : 1.3, victory)
    height = lerp(height, portrait ? 1.98 : raised ? 1.9 : winning === 'kaia' ? 1.72 : near, victory)
    // Held upright, the result fills the screen from below. Lift her into what
    // is left above it, so that whoever won can still be seen winning.
    const perch = portrait && !this.rig ? victory * ease(0, 0.7, this.outro) : 0
    const arms = raised || winning === 'kaia' ? 1 : 0
    // A phone keeps a narrow strip for her, a tablet the better half.
    const [eye, tallness] = this.width <= 720 ? [0.38, 2.76] : [0.68, 2.34]
    // Vesper does not stand for it. She hangs in the air, arms wide.
    const afloat = winning === star ? 0.32 : 0
    center = lerp(center, eye + 0.12 * arms + afloat, perch)
    height = lerp(height, tallness + 0.34 * arms, perch)
    const lead =
      (right - left) * 0.5 * (1 - victory) +
      (portrait
        ? 0
        : 0.224 * height * ratio * victory + (thumbRoom ? 0.046 * space * ratio * (1 - victory) : 0))
    const target: Shot = {
      x: lerp(x, winner.x, victory) + lead * cos(bearing),
      z: lerp(z, winner.z, victory) + lead * sin(bearing),
      height,
      center,
      elevation,
      bearing,
    }
    // The knockout. Sink to the boards beside the body and go down with it. The
    // end of an ultimate she gets up from is seen from there too, and then the
    // camera is back on its feet before she is.
    const flung =
      game.phase === 'fight' ? game.players.findIndex((p) => p.action === 'fall' || p.felled) : -1
    if (game.phase === 'finish' && game.finishKO && game.result !== null)
      this.fallen = (1 - game.result) as 0 | 1
    else if (flung >= 0 && game.players[flung].action === 'fall') this.fallen = flung as 0 | 1
    const finale = this.reduced
      ? 0
      : flung >= 0
        ? game.players[flung].action === 'fall'
          ? 1
          : this.drop > 0.001
            ? 1 - ease(SLAM.down + 2, SLAM.down + 17, game.players[flung].tick + s)
            : 0
        : game.phase === 'finish' && game.finishKO && game.result !== null
          ? // Upright, there isn't the width to lay her out flat. Stay on the
            // slant until the round is over, unless the winner is owed a shot.
            portrait
            ? game.matchOver
              ? 1 - ease(66, 116, game.elapsed)
              : 1
            : 1 - ease(37, 62, game.elapsed)
          : 0
    this.drop = lerp(this.drop, finale, blend(dt, finale > this.drop ? 6.5 : 30))
    if (this.drop > 0.001) {
      const k = this.drop
      const bones = this.pair[this.fallen].bones
      const by = this.fallen ? a : b
      const since = game.phase === 'fight' ? 0 : game.elapsed
      const body = bones.Hips.matrixWorld.elements
      const near = portrait ? 0.56 : 0.58
      // The last of Moonfall leaves her back to the lens already.
      const turn =
        bearing +
        (this.fallen ? 1 : -1) *
          (portrait ? 0.92 : game.players[1 - this.fallen].id === 'elara' ? 0.16 : 0.5) *
          k
      const stood = portrait ? ease(40, 96, since) : 0
      // Back off until the winner and the body both fit, however far she flew.
      const across = (m: ArrayLike<number>) => (m[12] - by.x) * cos(turn) + (m[14] - by.z) * sin(turn)
      const span = Math.abs(across(body))
      // An upright screen has no width to spare. Measure her from crown to
      // heel, and stand between the two of them.
      const side = Math.sign(across(body)) || 1
      const reach = max(
        span,
        side * across(bones.Head.matrixWorld.elements) + 0.12,
        side * across(bones.LFoot.matrixWorld.elements),
        side * across(bones.RFoot.matrixWorld.elements),
      )
      const low = portrait ? 3.3 : thumbRoom ? 2.42 : 2.28
      // Some of them finish a blow on tiptoe. Her crown stays clear of the bars.
      const crown = this.pair[1 - this.fallen].bones.Head.matrixWorld.elements[13] + 0.26
      const tall = clamp(
        portrait ? (reach + 1.06) / ratio : max((2 * near * span + 1.78) / ratio, (crown + 0.1) / 0.82),
        low,
        portrait ? 6.4 : 3.3,
      )
      // Where the middle of the picture falls, out from whoever is standing. If there
      // isn't room for both of them, it's the loser's boots that go.
      const out = min(portrait ? (reach - 0.16) * 0.5 : near * span, (tall * ratio) / 2 - 0.62)
      target.x = lerp(target.x, by.x + side * out * cos(turn), k)
      target.z = lerp(target.z, by.z + side * out * sin(turn), k)
      target.height = lerp(target.height, tall, k)
      // A blow can find her in the air. Keep her head in the picture.
      const aloft =
        max(0, body[13] - 0.95) *
        (1 - ease(12, 26, game.phase === 'fight' ? game.players[this.fallen].tick : since))
      const level =
        (portrait ? (this.touch ? 0.68 : 0.93) : thumbRoom ? 0.9 : 0.85) +
        (tall - low) * (portrait ? 0.1 : 0.42) +
        aloft
      target.center = lerp(target.center, portrait ? level : max(level, crown - 0.32 * tall), k)
      target.elevation = lerp(target.elevation, -0.42 + 0.95 * stood, k)
      target.bearing = turn
    }
    // Character entrances have two controlled camera cuts. The first and
    // last live frames always use the normal side view for input clarity.
    this.entrance = 0
    if (!this.reduced && game.phase === 'intro' && game.limit > 120 && game.elapsed < 126) {
      const t = game.elapsed + s,
        side = t < 56 ? 0 : 1,
        actor = side ? b : a
      const dolly = (this.entrance = 1 - ease(97, 126, t))
      const local = t - (side ? 56 : 0)
      const turn = side ? 1 : -1
      const angle = PI * 0.5 - game.bearing + turn * (1.25 - 0.32 * ease(0, 58, local))
      const size = (portrait ? 1.72 : 1.32) + ease(0, 60, local) * 0.174
      const room = turn * size * ratio * 0.122
      target.x = lerp(target.x, actor.x + room * cos(angle), dolly)
      target.z = lerp(target.z, actor.z + room * sin(angle), dolly)
      target.height = lerp(height, size, dolly)
      target.center = lerp(center, 1.304, dolly)
      target.elevation = lerp(elevation, 0.056, dolly)
      target.bearing = lerp(bearing, angle, dolly)
      if (t < 2 || Math.abs(t - 56) < 1.1) snap = true
    }
    const seq = game.sequence
    if (seq && !this.reduced) {
      const t = seq.tick + s
      const dir = seq.side ? -1 : 1
      if (seq.kind === 'throw') {
        const tilt = ease(8, 24, t)
        target.height -= tilt * 0.188
        target.center -= tilt * 0.117
        target.bearing += dir * 0.34 * tilt
        target.elevation += tilt * 0.48
      }
    }
    if (this.film(game, s, dt, target, x, z)) snap = true
    const focus = this.focus
    if (snap) Object.assign(focus, target)
    else {
      const k = blend(dt, this.blow >= 0 ? 44 : seq ? 24 : 17)
      focus.x = lerp(focus.x, target.x, k)
      focus.z = lerp(focus.z, target.z, k)
      // A step around somebody at arm's length turns their line faster than an
      // eye likes to follow. The camera takes that turn a little late instead
      // of whipping after it, and hurries only if it falls far behind.
      const turn = delta(focus.bearing, target.bearing)
      const most = seq || game.phase !== 'fight' ? PI : dt * (2.4 + 8 * max(0, Math.abs(turn) - 0.42))
      focus.bearing += clamp(turn * blend(dt, 14), -most, most)
      focus.height = lerp(
        focus.height,
        target.height,
        blend(dt, this.blow >= 0 ? 44 : seq ? 23 : target.height > focus.height ? 16 : 9),
      )
      focus.center = lerp(focus.center, target.center, k)
      focus.elevation = lerp(focus.elevation, target.elevation, k)
      focus.roll = lerp(focus.roll ?? 0, target.roll ?? 0, k)
    }
    this.lean *= Math.exp(-15 * dt)
    this.zoom *= Math.exp(-5.2 * dt)
    // Full depth for as long as the ring holds its breath, and gone soon after.
    if (!game.freeze) this.heave *= Math.exp(-9 * dt)
    if (snap) this.lean = this.zoom = this.heave = 0
    const deep = Math.abs(this.heave)
    this.sunk = lerp(this.sunk, deep, blend(dt, deep > this.sunk ? 40 : 11))
    const frame = { ...focus }
    frame.height *= 1 - 0.082 * this.zoom
    frame.x += 0.055 * this.lean * cos(focus.bearing)
    frame.z += 0.055 * this.lean * sin(focus.bearing)
    frame.bearing += 0.016 * this.lean
    frame.roll = (focus.roll ?? 0) - 0.03 * this.sunk * Math.sign(this.heave || 1)
    frame.elevation -= 0.2 * this.sunk
    frame.center -= 0.03 * this.sunk
    frame.height *= 1 - (portrait ? 0.03 : 0.075) * this.sunk
    this.rail(game, frame, dt, snap)
    const held = this.rig?.(frame, snap)
    // Whoever has taken the camera gets to see the place, and both of them.
    if (held) {
      this.env.drawing.show(null)
      lensing.ink.value = 0
      this.pair.forEach((actor) => (actor.figure.visible = true))
    }
    this.lens(held ?? frame, held || this.reduced ? 0 : this.fx.intensity)
  }
  // The camera eases after them, and a shove or a dash can beat it to the edge
  // of an upright screen. This is the rail it runs into: crowns and heels stay
  // in the picture on the very frame they would leave it, and then it lets go.
  private rail(game: Fight, frame: Shot, dt: number, snap: boolean) {
    const guard = this.guard
    const k = snap ? 0 : Math.exp(-5 * dt)
    guard.more *= k
    guard.along *= k
    const on = this.aspect < 0.93 && game.phase === 'fight' && !game.sequence
    // After a throw it takes hold gently, or the picture would jump to it.
    guard.grip = on ? (snap ? 1 : min(1, guard.grip + dt * 3.5)) : 0
    if (on) {
      const c = cos(frame.bearing),
        n = sin(frame.bearing)
      let left = Infinity,
        right = -Infinity
      for (const { bones } of this.pair)
        for (const part of ['Head', 'LFoot', 'RFoot'] as const) {
          const e = bones[part].matrixWorld.elements
          const across = e[12] * c + e[14] * n
          left = min(left, across - 0.17)
          right = max(right, across + 0.17)
        }
      const more = max(guard.more, (right - left) / this.aspect - frame.height)
      guard.more = lerp(guard.more, more, guard.grip)
      const half = ((frame.height + guard.more) * this.aspect) / 2
      const at = frame.x * c + frame.z * n
      const room = max(0, half - (right - left) / 2)
      const middle = (left + right) / 2 - at
      guard.along = lerp(guard.along, clamp(guard.along, middle - room, middle + room), guard.grip)
    }
    frame.height += guard.more
    frame.x += guard.along * cos(frame.bearing)
    frame.z += guard.along * sin(frame.bearing)
  }
  // Keeps both of them between the sides of the picture, `margin` meters from them.
  private fit(target: Shot, margin: number) {
    const [c, n] = [cos(target.bearing), sin(target.bearing)]
    const across = this.pair.flatMap(({ bones }) =>
      (['Head', 'Hips'] as const).map((part) => {
        const e = bones[part].matrixWorld.elements
        return e[12] * c + e[14] * n
      }),
    )
    const [left, right] = [min(...across), max(...across)]
    target.height = max(target.height, (right - left + margin) / this.aspect)
    // Only as far as it has to go, unless there is nothing to spare.
    const half = (target.height * this.aspect - margin) / 2
    const at = target.x * c + target.z * n
    const shift = this.aspect < 0.93 ? (left + right) / 2 - at : clamp(at, right - half, left + half) - at
    target.x += shift * c
    target.z += shift * n
  }
  // Somebody means to end it, and the match turns into a film of itself: her
  // eyes, then all of her against her own colour, then a cut for every blow.
  // The one that lands last is a drawing for a few frames, then a burst of
  // lines, and then the evening comes back. Returns true on a hard cut.
  private film(game: Fight, s: number, dt: number, target: Shot, x: number, z: number) {
    const { drawing } = this.env
    const seq = game.sequence?.kind === 'ultimate' ? game.sequence : null
    lensing.ink.value = 0
    this.alone = false
    target.roll = 0
    if (this.reduced || (!seq && this.blow < 0)) {
      if (drawing.shown) drawing.show(null)
      const cut = this.take !== ''
      this.take = ''
      return cut && this.reduced
    }
    const side = seq ? seq.side : this.victor
    const she = this.pair[side]
    const p = game.players[side]
    const color = fighterFiles[p.id].color
    const dir = side ? -1 : 1
    const portrait = this.aspect < 0.93
    const emblem = p.id === star ? identities.length : identities.indexOf(p.id)
    const base = PI * 0.5 - game.bearing
    let take = this.take
    if (seq) {
      const t = seq.tick + s
      this.blow = -1
      this.victor = side
      if (seq.stage < 0) {
        const at = she.bones.Head.matrixWorld.elements
        const eyes = t < 9.5
        this.held = this.take === 'eyes' ? this.held + dt : 0
        take = eyes ? 'eyes' : 'call'
        this.alone = true
        this.pair[1 - side].figure.visible = false
        const k = eyes ? t / 9.5 : (t - 9.5) / 10.5
        if (eyes) {
          target.x = at[12] + at[4] * 0.06
          target.z = at[14] + at[6] * 0.06
          // The name of hers that is written across the foot of it is a long one.
          target.center = at[13] + at[5] * (p.id === star ? 0.045 : 0.075)
          // Closer in one step as her eyes open.
          const open = ease(0.3, 0.42, this.held)
          target.height =
            (portrait ? 0.56 : 0.34) * (1.18 - 0.16 * open - 0.05 * ease(0.42, 1, this.held) - 0.07 * k)
          target.elevation = -0.02
          target.bearing = base - dir * (1.22 - 0.08 * k)
          target.roll = dir * (0.02 + 0.09 * open)
        } else {
          const { position } = she.figure
          target.x = position.x
          target.z = position.z
          target.height = lerp(portrait ? 2.3 : 1.62, portrait ? 2.6 : 1.9, 1 - (1 - k) ** 3)
          target.center = portrait ? 0.98 : 1.06
          target.elevation = -0.34
          target.bearing = base - dir * (0.95 - 0.1 * k)
          target.roll = -dir * 0.07
        }
        drawing.show('rush')
        drawing.rush(
          roster[p.id].ultimate.toUpperCase(),
          color,
          eyes ? 0 : -0.02 * dir,
          eyes ? 0 : 0.16,
          0.9 - t * 0.085,
          eyes ? 1.2 : 0.4,
        )
        if (!eyes) drawing.mark(emblem, 1.1 + 0.5 * exp(-k * 9) + 0.1 * k)
      } else {
        const strike = isAttack(p.action) ? moves[p.action] : null
        const count = finales[p.id].length
        const last = seq.stage === count - 1
        const k = clamp((p.tick + s) / (strike?.start ?? 20))
        take = 's' + seq.stage
        // The blows before the last one land in a world of her own, a word of
        // its name to each. For the last she brings them back to the boards.
        if (last) drawing.show(null)
        else {
          const words = roster[p.id].ultimate.toUpperCase().split(' ')
          // The evening star fights with six borrowed arts, and signs each of them.
          const lender = p.id === star ? identities[seq.stage] : null
          const word = lender ? roster[lender].name.toUpperCase() : words[seq.stage % words.length]
          const age = p.tick + s
          drawing.show('rush')
          drawing.rush(
            word,
            lender ? fighterFiles[lender].color : color,
            0,
            0.08,
            portrait ? 0.036 : 0,
            0.5,
          )
          drawing.mark(lender ? seq.stage : emblem, 1.15 + 0.02 * age, seq.stage % 2 === 0)
          drawing.still(
            portrait ? 0.27 : 0.03,
            min(portrait ? 0.34 : 0.86, (this.aspect * 0.94) / drawing.length) *
              (1 + 0.5 * exp(-age * 0.55) + 0.004 * age),
          )
        }
        // Inverted kicks, leaps and a sky called down all need headroom.
        const tall =
          p.action === 'sunwheel' ? 0.42 : p.action === 'wheel' ? 0.3 : p.action === 'nightfall' ? 0.55 : 0
        target.x = x
        target.z = z
        // A tall screen looks across a short blow, which brings two heads together,
        // and along a long one, which throws them out past its edges.
        const long = portrait ? ease(0.95, 1.2, isAttack(p.action) ? moves[p.action].range : 1.2) : 0
        // However good the angle, nobody's back may hide the blow. The closer
        // the two of them are, the nearer to side on they have to be seen.
        const between = min(
          ...(['Head', 'Hips'] as const).map((part) => {
            const [a, b] = this.pair.map((actor) => actor.bones[part].matrixWorld.elements)
            return Math.hypot(a[12] - b[12], a[14] - b[14])
          }),
        )
        const room = Math.acos(clamp(0.85 / max(0.01, between), 0, 0.985))
        const aside = (angle: number) => min(angle, room)
        // Chest to chest there is no such angle. Come round until whoever
        // throws the blow is the nearer of the two.
        const past = (angle: number) => min(angle, room - 0.45 * clamp((0.86 - between) / 0.2))
        if (last) {
          // From the boards, drawing closer as she winds up.
          target.height = (portrait ? 3.1 : 2.36) + tall - 0.42 * k
          target.center = 0.94 + tall * 0.42
          target.elevation = -0.5
          target.bearing = base - dir * past(0.62 - 0.34 * k)
          target.roll = dir * (0.1 - 0.05 * k)
        } else if (seq.stage % 2 || p.id === 'zuri') {
          // Over her shoulder, at what's about to be hit.
          // A turning coat hides whoever is behind it, and so does a leg held straight up.
          // Those kicks are seen from nearer the side. Zuri spends most of hers below the
          // rival's shoulder, so nobody's back is allowed in front of her.
          const open = p.action === 'iris' ? 0.34 : p.action === 'axe' ? (portrait ? 0.76 : 0.46) : 0
          target.height = (portrait ? 2.74 + open : 1.86) + tall - 0.12 * k
          target.center = 1.1 + tall * 0.34
          target.elevation = 0.26
          target.bearing = base + dir * aside((portrait ? 0.88 + 0.12 * long : 0.68) - open + 0.12 * k)
          target.roll = -dir * 0.09
        } else {
          // Her face, past the one she's coming for.
          target.height = (portrait ? 2.76 : 1.9) + tall - 0.14 * k
          target.center = 1.04 + tall * 0.38
          target.elevation = -0.36
          target.bearing = base - dir * past((portrait ? 0.68 + 0.3 * long : 0.76) - 0.16 * k)
          target.roll = dir * 0.08
        }
        // Upright, both of them still have to fit between the edges, however far
        // a blow has thrown one of them back.
        if (portrait) this.fit(target, 0.62 + 0.1 * tall)
      }
    } else {
      this.blow += dt
      const t = this.blow
      const ko = game.phase === 'finish'
      const long = ko ? 0.56 : 0.4
      if (t >= long) {
        drawing.show(null)
        this.blow = -1
        this.take = ''
        return false
      }
      // Hold the shot the blow was thrown from.
      if (take) Object.assign(target, this.focus)
      target.height *= 1 - dt * 0.2
      // She's flying out of it, and lands a body's length further on than her
      // feet. Be looking there by the time she is.
      const from = this.pair[side].figure.position
      const to = this.pair[1 - side].figure.position
      const span = Math.hypot(to.x - from.x, to.z - from.z) || 1
      const far = max(span, 0.9 + 0.85 * ease(0.03, 0.2, t)) + 0.8 * ease(0.03, 0.18, t) + 0.2
      const mid = (far - 0.45) / 2 / span
      const after = 1 - exp(-dt * 40)
      target.x = lerp(target.x, from.x + (to.x - from.x) * mid, after)
      target.z = lerp(target.z, from.z + (to.z - from.z) * mid, after)
      target.height = lerp(
        target.height,
        // Held sideways, the letters of K.O. stand on either side of the two of
        // them, and need a column each.
        clamp((far + (ko && !portrait ? 1.5 : 0.5)) / this.aspect, target.height, portrait ? 6.6 : 3.2),
        after,
      )
      this.fit(target, 0.8)
      drawing.show('rush')
      const spot = this.target.set(x, 1.12, z).project(this.cam)
      // An upright screen has no room for the whole name to run past, so there
      // its last word stands over them.
      const name = roster[p.id].ultimate.toUpperCase()
      drawing.rush(
        // Held sideways, the two letters stand on either side of them.
        !ko ? (portrait ? name.split(' ').pop()! : name) : portrait ? 'K.O.' : 'K.         O.',
        color,
        spot.x * 0.5 * this.aspect,
        spot.y * 0.5,
        portrait ? 0.036 : ko ? 0 : 0.9 - t * 0.9,
        1.4 - t,
      )
      drawing.mark(emblem, 1 + 0.5 * ease(0, 0.5, t))
      if (ko || portrait) {
        const swell = 1 + 0.06 * (t / long) + 0.5 * exp(-max(0, t - INK) * 26)
        const size = min(portrait ? 0.34 : 0.84, (this.aspect * (portrait ? 0.9 : 0.97)) / drawing.length)
        drawing.still(portrait ? 0.27 : 0.02, size * swell)
        if (ko) this.spelled = true
      }
      // For a few frames it isn't a picture at all, only ink.
      if (t < INK) {
        drawing.print()
        lensing.ink.value = 1
        lensing.pale.value.setStyle(color, T.LinearSRGBColorSpace).lerp(white, 0.35)
      }
    }
    const cut = take !== this.take
    this.take = take
    return cut
  }
  lens(frame: Shot, shake: number) {
    const { cam } = this
    const { x, z, height, center, elevation, bearing } = frame
    const radius = height * throwOf * (1 - 0.014 * shake)
    const dx = sin(this.time * 171.35) * 0.022 * shake
    const dy = cos(this.time * 139.97) * 0.018 * shake
    cam.position.set(x - radius * sin(bearing) + dx, center + elevation + dy, z + radius * cos(bearing))
    cam.lookAt(x + dx * 0.74, center + dy * 0.88, z)
    if (frame.roll) cam.rotateZ(frame.roll)
    cam.near = 0.044
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld(true)
  }
  // Without `show` everything moves and nothing is drawn, to catch up with a
  // moment somebody has jumped to.
  draw(game: Fight | null, s: number, dt: number, cues: Cue[] = [], show = true) {
    // Advance the skinning cache once per presented pose.
    this.gl.updateFrame(dt)
    this.time += dt
    evening.clock.value = this.time
    evening.aspect.value = this.aspect
    // Beside her own page, the name on the floor is out of the way.
    const page = this.view && !game && !this.play && this.card === null
    this.env.deck.rotation.y = page ? ((this.pair[0].id === 'kaia' ? 1 : -1) * PI) / 2 : 0
    if (!this.play && this.cut) {
      this.cut = 0
      this.snapFrame = this.env.deck.visible = true
    }
    if (this.card === null && !game) this.env.drawing.show(null)
    if (this.doorstep !== null) {
      this.wait(dt)
      game = null
    } else if (this.card !== null) {
      if (this.lastGame || this.snapFrame) this.setDetail(true)
      this.snapFrame = false
      this.present(dt)
      game = null
    } else if (this.play) {
      if (this.lastGame || this.snapFrame) this.setDetail(true)
      this.act(this.play, dt)
      game = null
    } else if (!game) {
      if (this.lastGame || this.snapFrame) {
        this.setDetail(true)
        this.snapFrame = false
      }
      evening.omen.value = 0
      if (this.view) this.profile(dt)
      else this.menu(dt)
    } else {
      const changed = this.lastGame !== game || game.players[0] !== this.roundToken
      if (changed) {
        this.setDetail(false)
        this.reset()
        this.roundToken = game.players[0]
        evening.omen.value = this.watched * 0.6
      }
      this.env.deck.visible = true
      if (game.phase === 'result') this.outro += dt
      const frozen = game.freeze > 0
      for (const p of game.players) this.position(p, s, game, dt * game.rate)
      this.part(game, dt)
      // The last picture is the winner's. Upright it closes in on her sooner,
      // and a stray boot in the corner would be all there was of the other.
      const hers = game.phase === 'finish' && game.matchOver && this.aspect < 0.93 && game.elapsed > 108
      if ((game.phase === 'result' || hers) && game.result != null && !this.reduced && !this.rig)
        this.pair[1 - game.result].figure.visible = false
      if (this.owed >= 0 && (hers || game.phase !== 'finish')) {
        if (game.phase !== 'fight') this.sign(game, this.owed)
        this.owed = -1
      }
      for (const c of cues) {
        const p = game.players[c.side],
          q = game.players[1 - c.side]
        const said = this.reduced ? '' : shouted(c, game)
        if (c.event === 'salute' && game.matchOver && !this.reduced && !this.rig) {
          // Upright she is still a long way off. Her name waits for the camera.
          if (this.aspect < 0.93) this.owed = c.side
          else this.sign(game, c.side)
        }
        // The one who was thrown into the ropes didn't land anything.
        if (said) {
          const her = (this.speaker = c.event === 'rim' ? ((1 - c.side) as 0 | 1) : c.side)
          const over = this.pair[her].figure.position.clone().project(this.cam).x
          this.env.drawing.cry(
            said.toUpperCase(),
            fighterFiles[game.players[her].id].color,
            false,
            (this.way = over < 0 ? -1 : 1),
          )
        }
        if (c.event === 'hit' || c.event === 'clash') {
          this.fx.hit(c, this.pair, this.reduced, q.impact)
          if (c.event === 'hit') {
            this.press(p, 0.24 + 0.5 * q.impact + (c.counter ? 0.3 : 0), c.counter ? 0.5 : 0)
            // Only a blow that is worth it gets the floor: the camera drops to
            // it, tips, and has climbed back before anybody can move again.
            if (!this.reduced && !game.sequence && (q.impact > 0.68 || c.counter))
              this.heave = p.facing * clamp(q.impact + (c.counter ? 0.2 : 0), 0.6, 1)
            // The place they fight in feels the heavy ones too.
            const ended = game.phase === 'finish' && game.finishKO
            if (ended || (this.take && !game.sequence)) {
              this.blow = 0
              this.victor = c.side
            }
            this.stir(c.side, ended ? 1.5 : q.impact + (c.counter ? 0.25 : 0) - 0.2)
          } else if (c.move) this.press(p, 0.06 + 0.3 * clamp((moves[c.move].power - 46) / 100), 0)
        } else if (isTurn(c.event)) {
          // A body folds where it was struck. Every other turn starts at home.
          const who = c.event === 'crumple' || c.event === 'echo' ? 1 - c.side : c.side
          this.fx.turn(c.event, this.pair[who], game.players[who].yaw, this.reduced)
          if (c.event !== 'trait') {
            this.press(p, 0, weight[c.event])
            this.stir(c.side, weight[c.event])
          }
        } else if (
          !this.reduced &&
          (c.event === 'jump' || c.event === 'land' || c.event === 'dash' || c.event === 'fall')
        )
          this.fx.contact(this.pair[c.side], game.players[c.side], c.event)
        // All of their weight arrives at once, boots and coat and pride.
        if (c.event === 'fall') {
          this.press(p, 0, 0.6)
          this.stir(c.side, 0.55, true)
        }
      }
      this.lights(game, dt)
      this.track(game, s, dt, changed || this.snapFrame || cues.some((c) => c.event === 'fight'))
      this.snapFrame = false
      this.env.update(this.pair, this.scaler.tier, dt * (frozen ? 0.1 : game.rate), this.reduced)
      this.fx.update(
        this.pair,
        this.cam,
        dt * (frozen ? 0.295 : game.rate),
        this.scaler.tier > 0,
        game.players,
        this.reduced,
      )
    }
    if (!this.play) {
      const won = game?.phase === 'result' && !this.rig ? ease(0, 0.6, this.outro) : 0
      const star = won || !game ? (game?.result ?? 0) : game.elapsed < 56 ? 0 : 1
      this.env.frame(this.cam, won || this.entrance, this.pair[star].bones.Head.matrixWorld)
    }
    this.lastGame = game
    // The glass can wait: a print that runs at the edges is only a bad print.
    lensing.push.value = lensing.ink.value ? 0 : this.shock
    this.shock = this.shock < 0.01 ? 0 : this.shock * exp(-dt * 11)
    lensing.iris.value = min(1, this.gloom * 1.1)
    if (this.card === null) {
      const { x, z, height } = this.focus
      this.env.drawing.lift(ease(0, 0.7, this.outro))
      // Behind the farther of them, and in front of everything else.
      const near = Math.hypot(this.cam.position.x - x, this.cam.position.z - z)
      this.env.drawing.aim(this.cam, dt, game ? near + 0.9 : height, this.spoken())
    }
    // The sparks of the blow before belong to the evening, and she has left it.
    if (lensing.ink.value || this.alone) this.fx.hide()
    if (show) this.develop()
  }
  /** One picture. In ink a body takes no light at all but what runs along its edges. */
  private develop() {
    const { day, shade } = light
    if (!lensing.ink.value) return this.env.render(this.gl, this.cam)
    const held = [day.value.toArray(), shade.value.toArray()]
    day.value.setScalar(0)
    shade.value.setScalar(0)
    this.env.render(this.gl, this.cam)
    day.value.fromArray(held[0])
    shade.value.fromArray(held[1])
  }
  /** The same moment again, at the size of a poster. The screen gets its own back. */
  poster(edge: number, take: (canvas: HTMLCanvasElement) => void) {
    const { canvas, gl } = this,
      { width, height } = canvas
    const k = min(edge, this.limit) / max(width, height)
    gl.setSize(Math.round(width * k), Math.round(height * k), false)
    for (const actor of this.pair) actor.detail(2)
    this.develop()
    take(canvas)
    gl.setSize(width, height, false)
    this.setDetail(false)
    this.develop()
  }
  private get limit() {
    const backend = this.gl.backend as any
    if (backend.isWebGPUBackend) return backend.device.limits.maxTextureDimension2D as number
    const webgl = this.gl.getContext() as WebGL2RenderingContext
    return min(
      ...(webgl.getParameter(webgl.MAX_VIEWPORT_DIMS) as Int32Array),
      webgl.getParameter(webgl.MAX_RENDERBUFFER_SIZE),
    )
  }
}
