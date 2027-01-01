import { letters } from './ui/art'

// Taking the picture out of the game. A frame is copied onto a sheet of its
// own, signed in the corner, and handed over as an image or as one more frame
// of a film. Everything happens on the player's own machine.

/** What to write across the foot of a frame. */
export type Plate = { who: string; word: string; color: string; shown: number }

export class Sheet {
  readonly canvas = document.createElement('canvas')
  private ink: CanvasRenderingContext2D
  private mark = letters.map((d) => new Path2D(d))
  constructor(width: number, height: number) {
    this.canvas.width = width
    this.canvas.height = height
    this.ink = this.canvas.getContext('2d', { alpha: false })!
    this.ink.imageSmoothingQuality = 'high'
  }
  print(source: HTMLCanvasElement, plate?: Plate | null) {
    const { ink, canvas } = this,
      { width: w, height: h } = canvas
    ink.setTransform(1, 0, 0, 1, 0, 0)
    ink.drawImage(source, 0, 0, w, h)
    const margin = Math.min(w, h) * 0.045
    this.sign(w - margin, h - margin, Math.max(w * 0.1, Math.min(w, h) * 0.19))
    if (plate && plate.shown > 0) this.title(plate, margin, h - margin, Math.min(w, h) * 0.058)
  }
  private sign(right: number, bottom: number, width: number) {
    const { ink } = this,
      k = width / 636
    ink.save()
    ink.translate(right - width, bottom - 110 * k)
    ink.scale(k, k)
    ink.translate(23, 4)
    ink.transform(1, 0, Math.tan((-12 * Math.PI) / 180), 1, 0, 0)
    ink.shadowColor = '#0a0913b0'
    ink.shadowBlur = 20 * k
    ink.fillStyle = '#fdf7ec'
    ink.globalAlpha = 0.88
    for (const path of this.mark) ink.fill(path, 'evenodd')
    ink.restore()
  }
  // The same plate that the game puts up, drawn by hand.
  private title({ who, word, color, shown }: Plate, left: number, bottom: number, size: number) {
    const { ink } = this
    ink.save()
    ink.globalAlpha = shown
    ink.translate(left + size * 0.5 - (1 - shown) * size, bottom)
    ink.transform(1, 0, -0.16, 1, 0, 0)
    ink.textBaseline = 'alphabetic'
    ink.font = `400 ${size}px Anton, Impact, sans-serif`
    const wide = ink.measureText(word).width
    ink.fillStyle = '#0b0a19d9'
    ink.fillRect(-size * 0.34, -size * 1.34, wide + size * 0.78, size * 1.5)
    ink.fillStyle = color
    ink.fillRect(-size * 0.34, -size * 1.34, size * 0.1, size * 1.5)
    ink.fillStyle = '#fdf7ec'
    ink.fillText(word, 0, -size * 0.2)
    if (who) {
      ink.font = `800 ${size * 0.52}px "Barlow Condensed", Impact, sans-serif`
      const name = ink.measureText(who).width
      ink.fillStyle = color
      ink.fillRect(0, -size * 1.84, name + size * 0.44, size * 0.66)
      ink.fillStyle = '#0d0a17'
      ink.fillText(who, size * 0.22, -size * 1.33)
    }
    ink.restore()
  }
  save(type = 'image/jpeg', quality = 0.94) {
    return new Promise<Blob>((done, fail) =>
      this.canvas.toBlob((blob) => (blob ? done(blob) : fail(Error('No picture'))), type, quality),
    )
  }
}

// Phones and chat apps would all rather have an MP4. Where a browser can't make
// one, it makes a WebM. Level 4.2 is as far as 1080p at 60 frames needs.
const kinds = [
  'video/mp4;codecs=avc1.64002a,mp4a.40.2',
  'video/mp4;codecs=avc1.42e02a,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
]
const format = () =>
  typeof MediaRecorder === 'function' && 'captureStream' in HTMLCanvasElement.prototype
    ? kinds.find((kind) => MediaRecorder.isTypeSupported(kind))
    : undefined
export const canFilm = () => !!format()

/** As large as fits in so many pixels, in the same shape, and even both ways. */
export function gauge(width: number, height: number, pixels: number) {
  const k = Math.min(1, Math.sqrt(pixels / (width * height)))
  const even = (n: number) => Math.max(2, 2 * Math.floor((n * k) / 2 + 1e-6))
  return [even(width), even(height)] as const
}

/** Records the picture as it's drawn, with the sound as it's heard. */
export class Camera {
  seconds = 0
  private sheet: Sheet
  private recorder: MediaRecorder
  private parts: Blob[] = []
  constructor(source: HTMLCanvasElement, phone: boolean, sound?: MediaStream) {
    // The game may change its own resolution while it runs. The film may not.
    const [width, height] = gauge(4 * source.width, 4 * source.height, phone ? 1280 * 720 : 1920 * 1080)
    this.sheet = new Sheet(width, height)
    this.sheet.print(source)
    const stream = this.sheet.canvas.captureStream(60)
    for (const track of sound?.getAudioTracks() ?? []) stream.addTrack(track)
    this.recorder = new MediaRecorder(stream, {
      mimeType: format(),
      videoBitsPerSecond: phone ? 9e6 : 18e6,
      audioBitsPerSecond: 192e3,
    })
    this.recorder.ondataavailable = (e) => e.data.size && this.parts.push(e.data)
    this.recorder.start(1000)
  }
  // Call it straight after the picture is drawn, before the browser takes it.
  frame(source: HTMLCanvasElement, dt: number, plate?: Plate | null) {
    this.seconds += dt
    this.sheet.print(source, plate)
  }
  stop() {
    return new Promise<Blob>((done) => {
      const { recorder } = this
      const wrap = () => {
        for (const track of recorder.stream.getVideoTracks()) track.stop()
        done(new Blob(this.parts, { type: recorder.mimeType.split(';')[0] }))
      }
      if (recorder.state === 'inactive') return wrap()
      recorder.onstop = wrap
      recorder.stop()
    })
  }
}
