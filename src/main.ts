import './ui/base.css'
import './ui/aftershock.css'
import './ui/roster.css'
import './ui/school.css'
import './ui/drama.css'
import './ui/bill.css'
import './ui/cinema.css'
import { Stage } from './render/stage'
import { Game } from './game'
import { mount, el, loadSettings } from './ui/screen'
const loader = el('boot'),
  retry = el('retry')
const progress = loader.querySelector('progress')!
const flag = new URLSearchParams(location.search)
let app: Game | undefined
let fail = false
const forceGL = flag.has('gl') || location.hash === '#webgl'
const preferGPU = flag.has('gpu') || location.hash === '#webgpu'
// A software-only WebGPU adapter can be considerably slower than the
// browser's WebGL implementation. A hardware adapter always gets first try.
async function webglFirst() {
  if (forceGL || !navigator.gpu) return true
  if (preferGPU) return false
  try {
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })
    return (
      !adapter ||
      adapter.info?.isFallbackAdapter === true ||
      /swiftshader|llvmpipe/i.test(adapter.info?.description ?? '')
    )
  } catch {
    return true
  }
}
function stopped(message: string) {
  if (fail) return
  fail = true
  if (app) {
    app.disabled = true
    void app.sound.suspend()
  }
  loader.hidden = false
  loader.classList.remove('gone')
  el('bootLabel').textContent = 'Graphics interrupted'
  const help = el('failure')
  help.textContent =
    message +
    ' Open Vesper in a recent browser with hardware acceleration enabled. Both WebGPU and WebGL 2 are supported.'
  help.hidden = false
  progress.hidden = true
  retry.hidden = false
  retry.textContent = forceGL ? 'Reload' : 'Retry in WebGL 2'
  retry.onclick = () => {
    location.hash = 'webgl'
    location.reload()
  }
}
async function boot() {
  const prefs = loadSettings()
  // Opened from a file there is nobody to meet, so the menu doesn't offer it.
  if (location.protocol === 'file:') document.documentElement.setAttribute('data-solo', '')
  mount()
  const firstGL = await webglFirst()
  let stage = new Stage(el<HTMLCanvasElement>('scene'), stopped)
  try {
    await stage.load(
      firstGL,
      prefs.quality,
      (n) => (progress.value = Math.floor(n * 100)),
      prefs.hero,
      prefs.rival,
    )
  } catch (e) {
    if (forceGL || !navigator.gpu) throw e
    const other = document.createElement('canvas')
    other.id = 'scene'
    other.setAttribute('aria-label', '3D fighting arena')
    stage.canvas.replaceWith(other)
    stage = new Stage(other, stopped)
    await stage.load(
      !firstGL,
      prefs.quality,
      (n) => (progress.value = Math.floor(n * 100)),
      prefs.hero,
      prefs.rival,
    )
  }
  if (fail) return
  app = new Game(stage, prefs)
  const rehearsed = import.meta.env.DEV && flag.has('rehearse')
  // Browsers that are driven by a script are here to measure a fight, not to
  // be led up to one.
  app.pomp = !rehearsed && !navigator.webdriver
  app.greet()
  progress.value = 91
  el('bootLabel').textContent = 'Taking the stage'
  app.tick(1 / 60)
  await Promise.all([document.fonts.ready, (stage.gl.backend as any).device?.queue.onSubmittedWorkDone()])
  if (fail) return
  progress.value = 100
  if (rehearsed) {
    app.manual = true
    Object.assign(window, { vesper: app })
  }
  loader.classList.add('gone')
  if (app.manual || !prefs.motion) loader.hidden = true
  else
    window.setTimeout(() => {
      if (!fail) loader.hidden = true
    }, 450)
  if (!app.manual) await stage.gl.setAnimationLoop(app.frame)
}
boot().catch((reason) => {
  console.error(reason)
  stopped('The arena could not start.')
})
