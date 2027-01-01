import * as T from 'three/webgpu'
import { district } from './district'
import type { District } from './district'
import { Animator, drawn, standing, poseTick } from './pose'
import { loadRole } from './model'
import type { Actor, Who } from './model'
import { Scaler } from './quality'
import type { Quality } from './quality'
import { Flares, isTurn } from './flares'
import { light } from './light'
import { lensing } from './finish'
import { evening } from './evening'
import { expression, speaking } from './face'
import type { Drama } from '../drama'
import { throwOf } from '../orbit'
import type { Shot } from '../orbit'
import { breeze } from './weather'
import type { Cue, Combatant } from '../sim/fight'
import { Fight, HP, delta } from '../sim/fight'
import { star, counterpart, isAttack, moves, roster } from '../sim/moves'

const { sin, cos, PI, max, min, exp } = Math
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

// How far the camera steps in for each turn of a bout.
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
  /** Somebody else's hand on the camera. It is shown the shot the game would take. */
  rig: ((shot: Readonly<Shot>, snap: boolean) => Shot | null) | null = null
  focus: Shot = { x: 0, z: 0, bearing: 0, height: 2.38, center: 0.945, elevation: 0.298 }
  target = new T.Vector3()
  lean = 0
  zoom = 0
  // How far the lights are down, and how close the camera is on a knockout.
  gloom = 0
  // How hard the glass is still shaking from the last blow.
  private shock = 0
  drop = 0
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
    this.outro = this.gloom = this.drop = this.shock = 0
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
    this.setDetail(!this.lastGame && !this.view)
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
    const targetY = (compact ? (narrow ? 1.291 : 1.205) : 1.318) + (actor.id === 'zuri' ? 0.066 : 0)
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
    const bearing = base + view.angle
    const height = tall
      ? max(3.96, 1.94 / this.aspect)
      : max(this.height < 540 ? 2.45 : 2.32, 2.84 / this.aspect)
    const offset = tall ? 0 : min(1.38, height * this.aspect * 0.225)
    const center = tall ? 0.94 - height * 0.21 : this.height < 540 ? 0.764 : 0.808
    const active = view.tick < moves[art].end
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
    this.active[0].anim.apply({ ...standing(this.time), action, tick, gap: 1.17 }, dt * (active ? 0.5 : 1))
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
      for (const key of Object.keys(frame) as (keyof Shot)[])
        this.focus[key] = lerp(this.focus[key], frame[key], k)
    }
    this.snapFrame = false
    this.lens(this.focus, 0)
    const faces = this.pair.map((who) => who.bones.Head.matrixWorld)
    this.env.frame(this.cam, 1, faces[0], faces[1])
    this.env.update(this.pair, this.scaler.tier, dt, this.reduced)
    this.fx.update(this.pair, this.cam, dt, this.scaler.tier > 0, null, this.reduced)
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
    anim.apply(
      {
        clock,
        action: p.action,
        tick: p.action === 'intro' && g.limit > 120 ? max(0, tick - (p.side ? 56 : 0)) : tick,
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
        reaction: p.reaction,
        impact: p.impact,
        walled: p.walled,
        felled: p.felled,
        gap: g.distance,
        defended: g.players[1 - p.side].guarding,
        guardLow: p.guardLow,
        turn: win ? -20 * ease(40, 100, g.elapsed) : 0,
        sight: this.sight(p.side),
      },
      dt,
    )
    const over = g.phase === 'finish' || g.phase === 'result'
    actor.wear(
      expression(actor.id, {
        action: p.action,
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
  // A falling fighter can extend well past her root. Track only the
  // outward displacement and lead the camera's damping by a few ticks.
  private clearance(i: 0 | 1, p: Combatant, bearing: number) {
    // An upright screen has no room for a shove to outrun the camera. Open up
    // for where the slide will end, as soon as it starts.
    if (p.action === 'hurt' && this.aspect < 0.93) return 4.6 * Math.hypot(p.pushX, p.pushZ)
    if (p.action !== 'down' && p.action !== 'tumble' && p.action !== 'fall' && p.action !== 'stagger')
      return 0
    const actor = this.pair[i]
    const root = actor.figure.position
    const head = actor.bones.Head.matrixWorld.elements
    const outward = (i ? -1 : 1) * ((root.x - head[12]) * cos(bearing) + (root.z - head[14]) * sin(bearing))
    return max(0, outward - 0.15) + 2.4 * Math.hypot(p.pushX, p.pushZ)
  }
  // Lean the camera with a blow, and step in for the ones that matter.
  private press(p: Combatant, push: number, close: number) {
    if (this.reduced) return
    this.lean = clamp(this.lean + p.facing * push, -1.3, 1.3)
    this.zoom = max(this.zoom, close)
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
        low = max(low, (game.players[seq.side].id === star ? 0.22 : 0.56) * ease(0, 7, seq.tick))
      if (game.phase === 'finish' && game.finishKO) low = max(low, 0.7 * (1 - ease(3, 24, game.elapsed)))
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
      ? max(3.29, (span + 1.16) / ratio)
      : thumbRoom
        ? max(2.325, (span + 1.035) / (ratio * clamp(0.665 + (ratio - 1.75) * 0.14, 0.641, 0.83)))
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
    const left = need && need * this.clearance(0, game.players[0], bearing)
    const right = need && need * this.clearance(1, game.players[1], bearing)
    height += (left + right) / ratio
    let center =
      0.968 +
      (portrait
        ? (this.touch ? -0.087 : -0.025) * height
        : thumbRoom
          ? -0.037 * height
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
    const x = (a.x + b.x) * 0.5,
      z = (a.z + b.z) * 0.5
    const v = game.result === 0 ? 1 : -1
    bearing -= victory * v * 1.18
    elevation = lerp(elevation, 0.075, victory)
    const winning = game.result != null ? game.players[game.result].id : null
    const raised = winning === 'rumi' || winning === 'zuri'
    center = lerp(center, portrait ? 1.05 : raised ? 1.31 : 1.23, victory)
    height = lerp(height, portrait ? 1.98 : raised ? 1.84 : winning === 'kaia' ? 1.67 : 1.32, victory)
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
        : 0.224 * height * ratio * victory + (thumbRoom ? 0.028 * space * ratio * (1 - victory) : 0))
    const target = {
      x: lerp(x, winner.x, victory) + lead * cos(bearing),
      z: lerp(z, winner.z, victory) + lead * sin(bearing),
      height,
      center,
      elevation,
      bearing,
    }
    // The knockout. Sink to the boards beside the body and go down with it.
    const finale =
      game.phase === 'finish' && game.finishKO && game.result !== null && !this.reduced
        ? 1 - ease(37, 62, game.elapsed)
        : 0
    this.drop = lerp(this.drop, finale, blend(dt, finale > this.drop ? 6.5 : 30))
    if (this.drop > 0.001 && game.result !== null) {
      const k = this.drop
      const bones = this.pair[1 - game.result].bones
      const body = bones.Hips.matrixWorld.elements
      const near = portrait ? 0.56 : 0.58
      const turn = bearing + v * 0.5 * k
      // Back off until the winner and the body both fit, however far she flew.
      const across = (m: ArrayLike<number>) =>
        (m[12] - winner.x) * cos(turn) + (m[14] - winner.z) * sin(turn)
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
      const low = portrait ? 3.2 : thumbRoom ? 2.28 : 2.14
      const tall = clamp(
        portrait ? (reach + 0.86) / ratio : (2 * near * span + 1.36) / ratio,
        low,
        portrait ? 6.4 : 3,
      )
      const shift = portrait ? side * ((reach - 0.16) * 0.5 - near * span) * k : 0
      target.x = lerp(target.x, lerp(winner.x, body[12], near), k) + shift * cos(turn)
      target.z = lerp(target.z, lerp(winner.z, body[14], near), k) + shift * sin(turn)
      target.height = lerp(target.height, tall, k)
      // A blow can find her in the air. Keep her head in the picture.
      const aloft = max(0, body[13] - 0.95) * (1 - ease(12, 26, game.elapsed))
      target.center = lerp(
        target.center,
        (portrait ? 0.93 : thumbRoom ? 0.9 : 0.85) + (tall - low) * (portrait ? 0.1 : 0.42) + aloft,
        k,
      )
      target.elevation = lerp(target.elevation, -0.42, k)
      target.bearing = turn
    }
    // Character entrances have two controlled camera cuts. The first and
    // last live frames always use the normal side view for input clarity.
    if (!this.reduced && game.phase === 'intro' && game.limit > 120 && game.elapsed < 126) {
      const t = game.elapsed + s,
        side = t < 56 ? 0 : 1,
        actor = side ? b : a
      const dolly = 1 - ease(97, 126, t)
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
      const actor = seq.side ? b : a
      const dir = seq.side ? -1 : 1
      if (seq.kind === 'ultimate') {
        const close = ease(0, 7, t) * (1 - ease(16, 31, t))
        const arc = ease(15, 68, t)
        const flare = ease(35, 55, t) * (1 - ease(57, 79, t))
        target.x = lerp(x, actor.x, close * 0.71)
        target.z = lerp(z, actor.z, close * 0.71)
        target.height = lerp(portrait ? 2.84 : 2.141, portrait ? 1.82 : 1.19, close) - 0.18 * flare
        target.center = lerp(1.06, 1.31, close)
        target.elevation = lerp(-0.28, 0.21, arc) - 0.28 * flare
        if (game.players[seq.side].id === 'zuri') {
          // During the handstand her face is near the floor. Track it on
          // the way up and hold a wider angle for the final inverted kick.
          const opening = 1 - ease(16, 32, t)
          const rising = ease(4, 19, t)
          const turn = ease(60, 81, t)
          target.center = lerp(target.center, 0.968 + 0.157 * rising, opening) - turn * 0.079
          target.height =
            lerp(target.height, (portrait ? 2.94 : 2.56) - 0.35 * rising, opening) + turn * 0.655
          target.elevation += 0.4 * opening
        }
        target.bearing = PI * 0.5 - game.bearing + dir * (-0.72 * close - 0.31 + 0.85 * arc)
        if (game.players[seq.side].id === star) {
          // Six borrowed blows and one of her own take three seconds. Circle
          // them the whole way, and look up when she calls the sky.
          const around = ease(12, 176, t)
          const look = ease(178, 196, t) * (1 - ease(203, 218, t))
          target.height = lerp(portrait ? 3.1 : 2.42, portrait ? 2.1 : 1.5, close) + 0.5 * look
          target.center = lerp(1.05, 1.12, close) + 0.27 * look
          target.elevation = lerp(-0.3, 0.3, around) - 0.3 * look
          target.bearing =
            PI * 0.5 - game.bearing + dir * (-0.42 * close - 0.24 + 0.72 * around - 0.3 * look)
        }
      } else {
        const tilt = ease(8, 24, t)
        target.height -= tilt * 0.188
        target.center -= tilt * 0.117
        target.bearing += dir * 0.34 * tilt
        target.elevation += tilt * 0.48
      }
    }
    const focus = this.focus
    if (snap) Object.assign(focus, target)
    else {
      const k = blend(dt, seq ? 24 : 17)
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
        blend(dt, seq ? 23 : target.height > focus.height ? 16 : 9),
      )
      focus.center = lerp(focus.center, target.center, k)
      focus.elevation = lerp(focus.elevation, target.elevation, k)
    }
    this.lean *= Math.exp(-15 * dt)
    this.zoom *= Math.exp(-5.2 * dt)
    if (snap) this.lean = this.zoom = 0
    const frame = { ...focus }
    frame.height *= 1 - 0.082 * this.zoom
    frame.x += 0.055 * this.lean * cos(focus.bearing)
    frame.z += 0.055 * this.lean * sin(focus.bearing)
    frame.bearing += 0.016 * this.lean
    const held = this.rig?.(frame, snap)
    this.lens(held ?? frame, held || this.reduced ? 0 : this.fx.intensity)
  }
  lens(frame: Shot, shake: number) {
    const { cam } = this
    const { x, z, height, center, elevation, bearing } = frame
    const radius = height * throwOf * (1 - 0.014 * shake)
    const dx = sin(this.time * 171.35) * 0.022 * shake
    const dy = cos(this.time * 139.97) * 0.018 * shake
    cam.position.set(x - radius * sin(bearing) + dx, center + elevation + dy, z + radius * cos(bearing))
    cam.lookAt(x + dx * 0.74, center + dy * 0.88, z)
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
    if (!this.play && this.cut) {
      this.cut = 0
      this.snapFrame = this.env.deck.visible = true
    }
    if (this.play) {
      if (this.lastGame || this.snapFrame) this.setDetail(true)
      this.act(this.play, dt)
      game = null
    } else if (!game) {
      if (this.lastGame || this.snapFrame) {
        this.setDetail(!this.view)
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
      if (game.phase === 'result' && game.result != null && !this.reduced && !this.rig)
        this.pair[1 - game.result].figure.visible = false
      for (const c of cues) {
        const p = game.players[c.side],
          q = game.players[1 - c.side]
        if (c.event === 'hit' || c.event === 'clash') {
          this.fx.hit(c, this.pair, this.reduced, q.impact)
          if (c.event === 'hit') {
            this.press(p, 0.24 + 0.5 * q.impact + (c.counter ? 0.3 : 0), c.counter ? 0.5 : 0)
            // The place they fight in feels the heavy ones too.
            const ended = game.phase === 'finish' && game.finishKO
            this.stir(c.side, ended ? 1.5 : q.impact + (c.counter ? 0.25 : 0) - 0.2)
          }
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
      this.env.frame(this.cam, won, this.pair[game?.result ?? 0].bones.Head.matrixWorld)
    }
    this.lastGame = game
    lensing.push.value = this.shock
    this.shock = this.shock < 0.01 ? 0 : this.shock * exp(-dt * 11)
    lensing.iris.value = min(1, this.gloom * 1.1)
    if (show) this.env.render(this.gl, this.cam)
  }
  /** The same moment again, at the size of a poster. The screen gets its own back. */
  poster(edge: number, take: (canvas: HTMLCanvasElement) => void) {
    const { canvas, gl } = this,
      { width, height } = canvas
    const k = min(edge, this.limit) / max(width, height)
    gl.setSize(Math.round(width * k), Math.round(height * k), false)
    for (const actor of this.pair) actor.detail(2)
    this.env.render(gl, this.cam)
    take(canvas)
    gl.setSize(width, height, false)
    this.setDetail(false)
    this.env.render(gl, this.cam)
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
