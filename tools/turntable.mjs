// Inspect mesh seams, cloth registration and the colors on a posed model at print size.
import { browserFor, serve } from './headless.mjs'
import { writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import sharp from 'sharp'
const { server, url } = await serve()
const browser = await browserFor()
try {
  writeFileSync('.temp/lib.ts', "export * from 'three/webgpu'")
  writeFileSync(
    '.temp/turn.html',
    '<!doctype html><link rel=icon href=data:,><canvas width=500 height=600></canvas>',
  )
  const page = await browser.newPage()
  page.on('pageerror', console.log)
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text())
  })
  const render = async (cmd) => {
    await page.goto(url + '.temp/turn.html')
    const shots = await page.evaluate(async (cmd) => {
      const T = await import('/.temp/lib.ts')
      const { Animator, standing } = await import('/src/render/pose.ts')
      const { loadRole } = await import('/src/render/model.ts')
      document.head.innerHTML = '<base href="/">'
      const gl = new T.WebGPURenderer({
        canvas: document.querySelector('canvas'),
        forceWebGL: true,
        antialias: true,
        alpha: false,
      })
      gl.outputColorSpace = T.LinearSRGBColorSpace
      await gl.init()
      gl.frameAutoUpdate = false
      gl.setSize(452, 562)
      gl.setClearColor(new T.Color().setHex(0x80688c, T.LinearSRGBColorSpace))
      const camera = new T.PerspectiveCamera(16, 452 / 562, 0.025, 15)
      const [type = 'head', action = 'show', t = 0] = cmd.split(' ')
      const [h, m] = type === 'head' ? [0.41, 1.542] : type === 'fit' ? [0.875, 1.29] : [2, 0.879]
      camera.position.set(0, m, h / 0.281)
      camera.lookAt(0, m, 0)
      const s = new T.Scene()
      const result = []
      for (const id of ['kaia', 'elara']) {
        const actor = await loadRole(id)
        const hero = actor.figure
        s.add(hero)
        const anim = new Animator(actor)
        if (action !== 'bind') anim.apply({ ...standing(0.2), action, turn: 0, tick: +t }, 0.01, true)
        for (const deg of type === 'body' ? [0, 74, 174] : [0, 85, 162]) {
          hero.rotation.y = (deg / 180) * Math.PI
          gl.updateFrame(1 / 60)
          gl.render(s, camera)
          result.push(gl.domElement.toDataURL('image/jpeg', 0.96))
        }
        s.remove(hero)
      }
      gl.dispose()
      return result
    }, cmd)
    await sharp({ create: { width: 452 * 3, height: 562 * 2, channels: 3, background: '#4c455a' } })
      .composite(
        shots.map((data, i) => ({
          input: Buffer.from(data.split(',')[1], 'base64'),
          left: (i % 3) * 452,
          top: Math.floor(i / 3) * 562,
        })),
      )
      .jpeg({ quality: 94 })
      .toFile('.temp/turn-' + cmd.split(' ')[0] + '.jpg')
    console.log('ready ' + cmd)
  }
  await render(process.argv[2] || 'head')
  if (process.argv.includes('watch'))
    for await (const cmd of createInterface({ input: process.stdin })) {
      if (cmd === 'q') break
      try {
        await render(cmd)
      } catch (e) {
        console.error(e)
      }
    }
} finally {
  await browser.close()
  await server.close()
}
