import type { Identity } from './sim/moves.ts'
import type { Look } from './render/face.ts'
import type { Beat, Gesture, Shot } from './story.ts'

// Plays a conversation: who is talking, how far the line has got, what both of
// them are doing about it, and which way the camera is looking. It knows nothing
// of the screen or the sound, so a whole scene can be read through in a test.
export type Player = {
  id: Identity
  pose: Gesture
  /** Seconds since she took it up. */
  since: number
  face: Look
  /** 0 to 1. How far her voice has her mouth open. */
  loud: number
}
// What she keeps doing while somebody else talks. The rest was for the line.
const kept: readonly Gesture[] = ['ready', 'folded', 'hips', 'tired', 'touch', 'arrive', 'belly']
const calm: Look = ['own', 'own']
/** Letters a second. */
export const pace = 42
const breath: Record<string, number> = { '.': 0.3, '?': 0.3, '!': 0.26, ',': 0.14, ':': 0.2 }

export class Drama {
  beats: readonly Beat[]
  cast: [Player, Player]
  at = -1
  /** Letters of this line that have been said. */
  said = 0
  /** Seconds since the camera last moved somewhere new. */
  held = 0
  shot: Shot = 'wide'
  /** Whose shot it is. */
  focus: 0 | 1 = 0
  cuts = 0
  omen = 0
  over = false
  private rest = 0
  constructor(hero: Identity, rival: Identity, beats: readonly Beat[], spent?: 0 | 1) {
    this.beats = beats
    this.cast = [hero, rival].map((id, i) => ({
      id,
      pose: i === spent ? 'tired' : 'rest',
      since: 1,
      face: i === spent ? (['half', 'breath'] as const) : calm,
      loud: 0,
    })) as unknown as [Player, Player]
    this.next()
  }
  get beat() {
    return this.beats[this.at]
  }
  get speaker() {
    const { who } = this.beat
    return who === null ? null : this.cast[0].id === who ? 0 : 1
  }
  get finished() {
    return this.over || this.said >= this.beat.text.length
  }
  private take(i: 0 | 1, face?: Look, pose?: Gesture) {
    const she = this.cast[i]
    if (face) she.face = face
    if (pose && pose !== she.pose) {
      she.pose = pose
      she.since = 0
    }
  }
  next() {
    if (this.at + 1 >= this.beats.length) {
      this.over = true
      for (const she of this.cast) she.loud = 0
      return
    }
    this.at++
    this.said = this.rest = 0
    const { beat, speaker } = this
    for (const she of this.cast) she.loud = 0
    const listener = speaker === null ? 1 : ((1 - speaker) as 0 | 1)
    const waiting = this.cast[listener]
    // She hears it out. Whatever her last line had her doing is done with.
    if (this.at) this.take(listener, calm, kept.includes(waiting.pose) ? undefined : 'rest')
    this.take(listener, beat.reply?.face, beat.reply?.pose)
    if (speaker !== null) this.take(speaker, beat.face ?? calm, beat.pose)
    this.omen = beat.omen ?? this.omen
    const shot = beat.shot ?? this.choose()
    const focus = speaker ?? 1
    if (shot !== this.shot || focus !== this.focus || !this.cuts) {
      this.held = 0
      this.cuts++
    }
    this.shot = shot
    this.focus = focus
  }
  // Left alone, the camera meets both of them first, then goes back and forth:
  // over one shoulder for a line, and close for the one after.
  private choose(): Shot {
    const spoken = this.beats.slice(0, this.at).filter((b) => b.who !== null).length
    if (this.beat.who === null) return 'wide'
    return spoken === 0 ? 'two' : spoken % 2 ? 'over' : 'near'
  }
  /** Finishes the line, or goes on to the next one if it has been said. */
  press() {
    if (this.finished) this.next()
    else {
      this.said = this.beat.text.length
      for (const she of this.cast) she.loud = 0
    }
  }
  /** Returns the letter that was reached, if one was, for a sound to follow. */
  step(dt: number): string {
    if (this.over) return ''
    this.held += dt
    for (const she of this.cast) she.since += dt
    const { text } = this.beat
    const she = this.speaker === null ? null : this.cast[this.speaker]
    if (this.said >= text.length) {
      if (she) she.loud = 0
      return ''
    }
    if (this.rest > 0) {
      this.rest -= dt
      if (she) she.loud *= Math.exp(-22 * dt)
      return ''
    }
    const before = Math.floor(this.said)
    this.said = Math.min(text.length, this.said + dt * pace)
    const now = Math.floor(this.said)
    let heard = ''
    for (let i = before; i < now; i++) {
      const letter = text[i]
      if (/[a-z0-9]/i.test(letter)) heard = letter
      // A full stop inside a closing quote still ends the sentence.
      if (breath[letter] && /^[”’]?(\s|$)/.test(text.slice(i + 1))) {
        this.rest = breath[letter]
        this.said = i + 1
        break
      }
    }
    if (she) {
      const open = /[aeiouy]/i.test(heard) ? 0.5 : heard ? 0.24 : 0
      she.loud += (open - she.loud) * (1 - Math.exp(-26 * dt))
    }
    return heard
  }
}
