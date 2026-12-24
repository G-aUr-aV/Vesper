import { browserFor, serve } from './headless.mjs'
import { writeFileSync } from 'node:fs'
import { identities } from '../src/sim/moves.ts'
const cast = process.argv.length > 2 ? process.argv.slice(2) : identities
const { server, url } = await serve()
const browser = await browserFor()
try {
  writeFileSync('.temp/lib.ts', "export * from 'three/webgpu'")
  writeFileSync(
    '.temp/mug.html',
    '<!doctype html><link rel=icon href=data:,><canvas width=640 height=640></canvas>',
  )
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.log(e.message.slice(0, 180)))
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 178))
  })
  await page.goto(url + '.temp/mug.html')
  const shots = await page.evaluate(async (cast) => {
    const T = await import('/.temp/lib.ts')
    const { Animator, standing } = await import('/src/render/pose.ts')
    const { loadRole } = await import('/src/render/model.ts')
    document.head.innerHTML = '<base href="/">'
    const gl = new T.WebGPURenderer({
      canvas: document.querySelector('canvas'),
      forceWebGL: true,
      antialias: true,
      alpha: true,
    })
    gl.outputColorSpace = T.LinearSRGBColorSpace
    await gl.init()
    gl.setClearColor(0x000000, 0)
    gl.setSize(512, 512)
    const camera = new T.PerspectiveCamera(18, 1, 0.025, 12)
    camera.position.set(0, 1.48, 1.52)
    camera.lookAt(0, 1.492, 0)
    const s = new T.Scene()
    const out = []
    for (const id of cast) {
      const actor = await loadRole(id)
      // The stills ship at full mesh detail, independent of the gameplay preset.
      actor.detail(2)
      const hero = actor.figure
      s.add(hero)
      hero.rotation.y = { kaia: 0.56, elara: 0.25, rumi: 0.33, zuri: -0.32, veyra: 0.38, tara: -0.28 }[id]
      hero.position.x = { kaia: -0.027, elara: 0.032, rumi: 0.005, zuri: 0.011, veyra: 0.002, tara: 0.015 }[
        id
      ]
      if (id === 'zuri') {
        camera.position.z = 1.76
        camera.lookAt(0, 1.534, 0)
      } else if (id === 'rumi') {
        camera.position.z = 1.68
        camera.lookAt(0, 1.51, 0)
      } else {
        camera.position.z = 1.52
        camera.lookAt(0, 1.492, 0)
      }
      new Animator(actor).apply(
        { ...standing(0.21), action: id === 'kaia' ? 'intro' : 'show', turn: -2 },
        0.01,
        true,
      )
      gl.render(s, camera)
      gl.render(s, camera)
      out.push(gl.domElement.toDataURL())
      s.remove(hero)
    }
    return out
  }, cast)
  for (const [i, shot] of shots.entries()) {
    writeFileSync('public/art/' + cast[i] + '.png', Buffer.from(shot.split(',')[1], 'base64'))
  }
} finally {
  await browser.close()
  await server.close()
}
